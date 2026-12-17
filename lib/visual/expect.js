/**
 * visual/expect.js —— 可选视觉验证谓词（visualEnhance=auto 才启用）。
 *
 * 支持：
 *   - text_contains / text_absent：对当前窗口截图做 WinRT OCR 后做文本匹配（默认忽略大小写）；
 *     先按密码/Document 矩形脱敏；OCR 被截断/脱敏或敏感区域无法确定时 fail-closed（unknown/unavailable）。
 *   - region_changed：首次调用抓基线返回 unknown（baseline_captured），后续比较三态；
 *     基线带 generation/TTL/窗口标识，sidecar 丢失（no_baseline/region_mismatch）时重抓。
 * 全部 fail-closed：disabled/unavailable/unknown 都不算 satisfied。
 */
import { cuaCall } from '../cua.js'
import { recognizePngBase64 } from './ocr.js'
import {
  parseRegionSpec, visualDisabledError, pixelCaptureBaseline, pixelCompareAfter,
} from './pixel.js'
import { PIXEL_DEFAULTS } from '../pixelEffect.js'
import {
  safeRectsFor, redactOcrLines, isSensitiveElement, screenOriginOf,
} from '../observe/format.js'
import { scanPasswords, markElementsFromScan } from '../passwordScan.js'
import { currentGeneration } from '../runtimeState.js'

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

const ALLOWED_TYPES = new Set(['text_contains', 'text_absent', 'region_changed'])
const REGION_TTL_MS = 5 * 60 * 1000
const MAX_REGION_STATE = 32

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
      let region
      try {
        region = parseRegionSpec(raw.region)
      } catch (err) {
        throw invalidArg(`visual_expect[${i}].region 无效：${String(err?.message || err)}`)
      }
      const opts = { region }
      for (const [k, lo, hi] of [['changed_at', 0, 1], ['noise_at', 0, 1], ['channel_tolerance', 0, 255]]) {
        if (raw[k] === undefined) continue
        const v = raw[k]
        if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) {
          throw invalidArg(`visual_expect[${i}].${k} 必须是 ${lo}-${hi} 的数字。`)
        }
        opts[k] = v
      }
      const changedAt = opts.changed_at ?? PIXEL_DEFAULTS.changedAt
      const noiseAt = opts.noise_at ?? PIXEL_DEFAULTS.noiseAt
      if (noiseAt > changedAt) {
        throw invalidArg(`visual_expect[${i}] 阈值无效：noise_at（${noiseAt}）不能大于 changed_at（${changedAt}）。`)
      }
      if (raw.min_pixels !== undefined) {
        if (typeof raw.min_pixels !== 'number' || !Number.isInteger(raw.min_pixels) || raw.min_pixels < 1 || raw.min_pixels > 1000000) {
          throw invalidArg(`visual_expect[${i}].min_pixels 必须是正整数。`)
        }
        opts.min_pixels = raw.min_pixels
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

/**
 * 取窗口截图 + 可访问性树（同一 get_window_state 响应），先脱敏再 OCR。
 * 任何脱敏前提不可满足（无树/无窗口原点但存在敏感元素/密码结构位扫描失败）→ unavailable。
 */
async function ocrForVisual({ cfg, pid, windowId, timeoutMs = 10000 }) {
  let shot
  try {
    shot = await cuaCall('get_window_state', {
      pid,
      window_id: windowId,
      include_screenshot: true,
      include_accessibility_tree: true,
    })
  } catch (err) {
    return { ok: false, code: String(err?.code || 'screenshot_unavailable'), error: String(err?.message || err).slice(0, 200) }
  }
  const b64 = shot?.screenshot_png_b64
  if (!b64) return { ok: false, code: 'screenshot_unavailable', error: 'driver returned no screenshot' }
  if (!Array.isArray(shot?.elements)) {
    return { ok: false, code: 'redaction_unavailable', error: 'accessibility tree unavailable for OCR redaction' }
  }
  const elements = shot.elements
  if (cfg?.passwordScan !== 'off') {
    const scan = await scanPasswords({ hwnd: Number(windowId), timeoutMs: Math.min(timeoutMs, 5000) }).catch(() => null)
    if (!scan) {
      return { ok: false, code: 'redaction_unavailable', error: 'password structural scan unavailable for OCR redaction' }
    }
    try { markElementsFromScan(elements, scan) } catch { /* 标记失败由下方矩形数检查兜底 */ }
  }
  const origin = screenOriginOf({ bounds: shot?.window?.bounds || shot?.bounds })
  const sensitiveCount = elements.filter(isSensitiveElement).length
  const rects = safeRectsFor(elements, origin)
  if (rects.length < sensitiveCount) {
    return { ok: false, code: 'redaction_unavailable', error: 'sensitive element rectangle unavailable for OCR redaction' }
  }
  const ocr = await recognizePngBase64({ pngBase64: b64, timeoutMs })
  if (!ocr?.ok) return { ok: false, code: String(ocr?.code || 'ocr_unavailable'), error: String(ocr?.error || 'OCR unavailable').slice(0, 200), lines: [] }
  const redacted = redactOcrLines(ocr.lines || [], elements, origin)
  return {
    ok: true,
    lines: redacted.lines,
    text: redacted.lines.map((l) => l.text).join('\n'),
    truncated: Boolean(ocr.truncated),
    redacted: redacted.redacted,
  }
}

function pruneRegionState(state) {
  if (!state || typeof state !== 'object') return
  const now = Date.now()
  const entries = Object.entries(state)
  for (const [k, v] of entries) {
    if (!v || typeof v !== 'object' || !Number.isFinite(Number(v.at)) || now - Number(v.at) > REGION_TTL_MS) {
      delete state[k]
    }
  }
  const left = Object.entries(state)
  if (left.length <= MAX_REGION_STATE) return
  left.sort((a, b) => Number(a[1]?.at || 0) - Number(b[1]?.at || 0))
  for (const [k] of left.slice(0, left.length - MAX_REGION_STATE)) delete state[k]
}

async function captureRegionBaseline({ pid, windowId, region, state, key, startedGen }) {
  const token = `ve-${Date.now()}-${Math.floor(Math.random() * 1e9).toString(36)}`
  const base = await pixelCaptureBaseline({ hwnd: Number(windowId), region, token })
  if (startedGen !== currentGeneration()) {
    return {
      status: 'unavailable', code: 'generation_stale', detail: '抓取区域基线期间会话代次已变化；请重新验证。',
    }
  }
  if (!base.ok) {
    return {
      status: 'unavailable', code: base.code || 'pixel_probe_unavailable',
      detail: `无法抓取区域基线：${base.error || base.code || 'unavailable'}`,
    }
  }
  pruneRegionState(state)
  state[key] = {
    token, region, generation: startedGen, pid: Number(pid), windowId: Number(windowId), at: Date.now(),
  }
  return { status: 'unknown', code: 'baseline_captured', detail: '已记录区域基线，等待下一次验证比较变化' }
}

async function evalRegionChanged(cond, { pid, windowId, state, keyBase, startedGen }) {
  const { region, opts } = cond
  const key = `${keyBase}:${region.x},${region.y},${region.w},${region.h}:${JSON.stringify(opts)}`
  const now = Date.now()
  const entry = state[key]
  const valid = entry && typeof entry === 'object'
    && entry.generation === startedGen
    && Number(entry.pid) === Number(pid)
    && Number(entry.windowId) === Number(windowId)
    && entry.region && entry.region.x === region.x && entry.region.y === region.y
    && entry.region.w === region.w && entry.region.h === region.h
    && Number.isFinite(Number(entry.at)) && now - Number(entry.at) <= REGION_TTL_MS
  if (!valid) {
    if (entry !== undefined) delete state[key]
    return captureRegionBaseline({ pid, windowId, region, state, key, startedGen })
  }
  const cmp = await pixelCompareAfter({
    hwnd: Number(windowId),
    region: entry.region,
    token: entry.token,
    keep: true,
    changedAt: opts.changed_at,
    noiseAt: opts.noise_at,
    minPixels: opts.min_pixels,
    ...(opts.channel_tolerance !== undefined ? { channelTolerance: opts.channel_tolerance } : {}),
  })
  if (startedGen !== currentGeneration()) {
    delete state[key]
    return { status: 'unavailable', code: 'generation_stale', detail: '比较期间会话代次已变化；请重新验证。' }
  }
  if (cmp.status === 'unavailable') {
    delete state[key]
    if (cmp.code === 'no_baseline' || cmp.code === 'region_mismatch') {
      const recaptured = await captureRegionBaseline({ pid, windowId, region, state, key, startedGen })
      if (recaptured.status === 'unknown') {
        return { ...recaptured, detail: `原基线失效（${cmp.code}），已重新抓取基线，等待下一次比较。` }
      }
      return recaptured
    }
    return {
      status: 'unavailable', code: cmp.code || 'pixel_probe_unavailable',
      detail: `比较不可用（${cmp.code || cmp.error || 'unknown'}）；旧基线已清除，下次调用会重新抓取。`,
    }
  }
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
  const startedGen = currentGeneration()
  const results = []
  let ocr = null
  let ocrTried = false
  const keyBase = `${Number(pid)}:${Number(windowId)}`
  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i]
    if (cond.type === 'text_contains' || cond.type === 'text_absent') {
      if (!ocrTried) {
        ocrTried = true
        ocr = await ocrForVisual({ cfg, pid: Number(pid), windowId: Number(windowId) })
        if (startedGen !== currentGeneration()) {
          ocr = { ok: false, code: 'generation_stale', error: 'OCR 期间会话代次已变化；请重新验证。' }
        }
      }
      if (!ocr.ok) {
        results.push({ index: i, type: cond.type, status: 'unavailable', code: ocr.code, detail: ocr.error || 'OCR unavailable' })
        continue
      }
      const hay = normText(ocr.text, cond.caseSensitive)
      const needle = normText(cond.text, cond.caseSensitive)
      const found = hay.includes(needle)
      const uncertain = ocr.truncated || ocr.redacted > 0
      let status
      let code = null
      if (cond.type === 'text_contains') {
        if (found) status = 'satisfied'
        else if (uncertain) { status = 'unknown'; code = ocr.truncated ? 'ocr_truncated' : 'ocr_redacted' }
        else status = 'unsatisfied'
      } else {
        if (found) status = 'unsatisfied'
        else if (uncertain) { status = 'unknown'; code = ocr.truncated ? 'ocr_truncated' : 'ocr_redacted' }
        else status = 'satisfied'
      }
      const uncertainNote = uncertain
        ? `（OCR ${ocr.truncated ? '已截断' : ''}${ocr.truncated && ocr.redacted > 0 ? '、' : ''}${ocr.redacted > 0 ? `已隐藏 ${ocr.redacted} 行敏感文本` : ''}，无法断言未命中）`
        : ''
      results.push({
        index: i, type: cond.type, status,
        ...(code ? { code } : {}),
        truncated: Boolean(ocr.truncated),
        ...(ocr.redacted > 0 ? { redacted: ocr.redacted } : {}),
        detail: `OCR ${ocr.lines.length} 行；${found ? '包含' : '未包含'} "${String(cond.text).slice(0, 80)}"${uncertainNote}`,
      })
    } else if (cond.type === 'region_changed') {
      try {
        const r = await evalRegionChanged(cond, { pid: Number(pid), windowId: Number(windowId), state: stateStore, keyBase, startedGen })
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
