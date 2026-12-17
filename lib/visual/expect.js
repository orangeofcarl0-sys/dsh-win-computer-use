/**
 * visual/expect.js —— 可选视觉验证谓词（visualEnhance=auto 才启用）。
 *
 * 支持：
 *   - text_contains / text_absent：对当前窗口截图做 WinRT OCR 后做文本匹配（默认忽略大小写）；
 *   - region_changed：首次调用抓基线返回 unknown（baseline_captured），后续比较三态。
 * 全部 fail-closed：disabled/unavailable/unknown 都不算 satisfied。
 */
import { cuaCall } from '../cua.js'
import { recognizePngBase64 } from './ocr.js'
import {
  parseRegionSpec, visualDisabledError, pixelCaptureBaseline, pixelCompareAfter,
} from './pixel.js'

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

const ALLOWED_TYPES = new Set(['text_contains', 'text_absent', 'region_changed'])

export function parseVisualExpect(value) {
  let list = value
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list)
    } catch (err) {
      throw invalidArg(`visual_expect 不是合法 JSON：${String(err?.message || err)}`)
    }
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw invalidArg('visual_expect 至少需要 1 条谓词。')
  }
  if (list.length > 8) throw invalidArg('visual_expect 最多 8 条谓词。')
  const out = []
  for (let i = 0; i < list.length; i++) {
    const raw = list[i]
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw invalidArg(`visual_expect[${i}] 必须是对象。`)
    }
    const type = String(raw.type || '')
    if (!ALLOWED_TYPES.has(type)) {
      throw invalidArg(`visual_expect[${i}] 不支持 type "${type}"（仅 text_contains/text_absent/region_changed）。`)
    }
    if (type === 'region_changed') {
      const region = parseRegionSpec(raw.region)
      const opts = { region }
      for (const [k, lo, hi] of [['changed_at', 0, 1], ['noise_at', 0, 1], ['channel_tolerance', 0, 255]]) {
        if (raw[k] === undefined) continue
        const n = Number(raw[k])
        if (!Number.isFinite(n) || n < lo || n > hi) {
          throw invalidArg(`visual_expect[${i}].${k} 必须在 ${lo}-${hi} 之间。`)
        }
        opts[k] = n
      }
      if (raw.min_pixels !== undefined) {
        const n = Number(raw.min_pixels)
        if (!Number.isInteger(n) || n < 1 || n > 1000000) throw invalidArg(`visual_expect[${i}].min_pixels 必须是正整数。`)
        opts.min_pixels = n
      }
      out.push({ type, region: opts.region, opts })
    } else {
      const text = String(raw.text ?? '')
      if (!text) throw invalidArg(`visual_expect[${i}] ${type} 需要非空 text。`)
      out.push({
        type,
        text,
        caseSensitive: raw.case_sensitive === true || raw.caseSensitive === true,
      })
    }
  }
  return out
}

function normText(s, caseSensitive) {
  const collapsed = String(s ?? '').replace(/\s+/g, ' ').trim()
  return caseSensitive ? collapsed : collapsed.toLowerCase()
}

async function ocrForVisual({ pid, windowId, timeoutMs = 10000 }) {
  let shot
  try {
    shot = await cuaCall('get_window_state', {
      pid,
      window_id: windowId,
      include_screenshot: true,
      include_accessibility_tree: false,
    })
  } catch (err) {
    return { ok: false, code: String(err?.code || 'screenshot_unavailable'), error: String(err?.message || err).slice(0, 200) }
  }
  const b64 = shot?.screenshot_png_b64
  if (!b64) return { ok: false, code: 'screenshot_unavailable', error: 'driver returned no screenshot' }
  const ocr = await recognizePngBase64({ pngBase64: b64, timeoutMs })
  if (!ocr?.ok) return { ok: false, code: String(ocr?.code || 'ocr_unavailable'), error: String(ocr?.error || 'OCR unavailable').slice(0, 200) }
  return { ok: true, lines: ocr.lines || [], text: (ocr.lines || []).map((l) => l.text).join('\n') }
}

async function evalRegionChanged(cond, { pid, windowId, state, keyBase }) {
  const { region, opts } = cond
  const key = `${keyBase}:${region.x},${region.y},${region.w},${region.h}:${JSON.stringify(opts)}`
  let entry = state[key]
  if (!entry) {
    const token = `ve-${Date.now()}-${Math.floor(Math.random() * 1e9).toString(36)}`
    const base = await pixelCaptureBaseline({ hwnd: windowId, region, token })
    if (!base.ok) {
      return {
        status: 'unavailable', code: base.code || 'pixel_probe_unavailable',
        detail: `无法抓取区域基线：${base.error || base.code || 'unavailable'}`,
      }
    }
    entry = { token, region }
    state[key] = entry
    return { status: 'unknown', code: 'baseline_captured', detail: '已记录区域基线，等待下一次验证比较变化' }
  }
  const cmp = await pixelCompareAfter({
    hwnd: windowId,
    region: entry.region,
    token: entry.token,
    keep: true,
    changedAt: opts.changed_at,
    noiseAt: opts.noise_at,
    minPixels: opts.min_pixels,
    ...(opts.channel_tolerance !== undefined ? { channelTolerance: opts.channel_tolerance } : {}),
  })
  const detail = `比值 ${(Number(cmp.ratio || 0) * 100).toFixed(2)}%（${cmp.changedPixels || 0}/${cmp.totalPixels || 0}）${cmp.bounds ? ` 边界 x=${cmp.bounds.x} y=${cmp.bounds.y} w=${cmp.bounds.w} h=${cmp.bounds.h}` : ''}`
  if (cmp.status === 'changed') return { status: 'satisfied', detail, stats: cmp }
  if (cmp.status === 'unchanged') return { status: 'unsatisfied', detail, stats: cmp }
  if (cmp.status === 'undecidable') return { status: 'unknown', code: 'undecidable', detail, stats: cmp }
  return { status: 'unavailable', code: cmp.code || 'pixel_probe_unavailable', detail, stats: cmp }
}

/**
 * 执行 visual_expect 验证。
 * @param {object} ctx
 * @param {object} cfg
 * @param {{pid:number, windowId:number, visualExpect:array, state?:object}} input
 */
export async function runVisualExpect(ctx, cfg, { pid, windowId, visualExpect, state = null } = {}) {
  const conditions = Array.isArray(visualExpect) ? visualExpect : []
  const stateStore = state && typeof state === 'object' ? state : {}
  if (cfg?.visualEnhance !== 'auto') {
    const err = visualDisabledError('visual_expect')
    return {
      status: 'unavailable',
      code: 'visual_enhance_disabled',
      results: conditions.map((c, index) => ({ index, type: c.type, status: 'unavailable', code: 'visual_enhance_disabled', detail: err.message })),
    }
  }
  const results = []
  let ocr = null
  let ocrTried = false
  const keyBase = `${Number(pid)}:${Number(windowId)}`
  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i]
    if (cond.type === 'text_contains' || cond.type === 'text_absent') {
      if (!ocrTried) {
        ocrTried = true
        ocr = await ocrForVisual({ pid: Number(pid), windowId: Number(windowId) })
      }
      if (!ocr.ok) {
        results.push({ index: i, type: cond.type, status: 'unavailable', code: ocr.code, detail: ocr.error || 'OCR unavailable' })
        continue
      }
      const hay = normText(ocr.text, cond.caseSensitive)
      const needle = normText(cond.text, cond.caseSensitive)
      const found = hay.includes(needle)
      const status = cond.type === 'text_contains'
        ? (found ? 'satisfied' : 'unsatisfied')
        : (found ? 'unsatisfied' : 'satisfied')
      results.push({
        index: i, type: cond.type, status,
        detail: `OCR ${ocr.lines.length} 行；${found ? '包含' : '未包含'} "${String(cond.text).slice(0, 80)}"`,
      })
    } else if (cond.type === 'region_changed') {
      try {
        const r = await evalRegionChanged(cond, { pid: Number(pid), windowId: Number(windowId), state: stateStore, keyBase })
        results.push({ index: i, type: cond.type, ...r })
      } catch (err) {
        results.push({
          index: i, type: cond.type, status: 'unavailable',
          code: String(err?.code || 'pixel_probe_unavailable'),
          detail: String(err?.message || err).slice(0, 240),
        })
      }
    }
  }
  const anyUnsatisfied = results.some((r) => r.status === 'unsatisfied')
  const anyUnavailable = results.some((r) => r.status === 'unavailable')
  const anyUnknown = results.some((r) => r.status === 'unknown')
  const status = results.length > 0 && results.every((r) => r.status === 'satisfied')
    ? 'satisfied'
    : anyUnsatisfied
      ? 'unsatisfied'
      : anyUnavailable
        ? 'unavailable'
        : anyUnknown
          ? 'unknown'
          : 'unavailable'
  const firstFailure = results.find((r) => r.status !== 'satisfied')
  return {
    status,
    results,
    ...(status !== 'satisfied' && firstFailure?.code ? { code: firstFailure.code } : {}),
  }
}
