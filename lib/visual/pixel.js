/**
 * visual/pixel.js —— 可选区域像素验证/标注（visualEnhance=auto 才启用）。
 * 持久 image-probe sidecar；默认零 spawn；失败返回 unavailable，不改变动作成功语义。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPersistentSidecar, IS_WINDOWS } from '../sidecar.js'
import { evaluatePixelStats, PIXEL_DEFAULTS } from '../pixelEffect.js'
import { getSnapshot } from '../snapshot.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'image-probe.ps1')
let sidecar = null
let testImpl = null

export function __setPixelProbeForTests(fn) {
  testImpl = typeof fn === 'function' ? fn : null
}

export function __resetPixelProbeForTests() {
  testImpl = null
  stopPixelProbe()
}

function getSidecar() {
  if (!sidecar) {
    sidecar = createPersistentSidecar({
      scriptPath: SCRIPT,
      platform: process.platform,
      requireWindows: true,
      label: 'image probe',
      readyRequired: true,
      readyTimeoutMs: 15000,
      idleMs: 120000,
      codes: {
        unavailable: 'pixel_probe_unavailable',
        timeout: 'pixel_probe_timeout',
        exited: 'pixel_probe_exited',
        badResponse: 'pixel_probe_bad_response',
        failed: 'pixel_probe_failed',
      },
    })
  }
  return sidecar
}

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

export function visualDisabledError(feature = 'visual') {
  const err = new Error(`[visual_enhance_disabled] ${feature} 需要配置 visualEnhance: "auto"；当前为 off，未启动任何 helper。`)
  err.code = 'VISUAL_ENHANCE_DISABLED'
  return err
}

export function parseRegionSpec(value) {
  let parts
  if (typeof value === 'string') {
    const tokens = value.trim().split(/[,\s]+/)
    if (tokens.some((t) => !t)) throw invalidArg('[invalid_argument] region 必须是 "x,y,w,h"。')
    parts = tokens.map(Number)
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    parts = [value.x, value.y, value.w ?? value.width, value.h ?? value.height].map(Number)
  } else {
    throw invalidArg('[invalid_argument] region 必须是 "x,y,w,h" 或 {x,y,w,h}。')
  }
  if (parts.length !== 4 || !parts.every((n) => Number.isInteger(n))) {
    throw invalidArg('[invalid_argument] region 必须是 4 个整数 x,y,w,h。')
  }
  const [x, y, w, h] = parts
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || w * h > 16_777_216) {
    throw invalidArg('[invalid_argument] region 必须非负且 w/h>0（面积 ≤ 16M 像素）。')
  }
  return { x, y, w, h }
}

/** 纯校验：解析 region，并在快照匹配目标窗口时检查不超出截图范围（batch dry-run 可复用）。 */
export function validateRegionForSnapshot(snap, regionSpec, { pid, windowId } = {}) {
  const region = parseRegionSpec(regionSpec)
  if (snap && Number(snap.pid) === Number(pid) && Number(snap.windowId) === Number(windowId)
    && Number(snap.screenshotWidth) > 0 && Number(snap.screenshotHeight) > 0) {
    if (region.x + region.w > Number(snap.screenshotWidth) || region.y + region.h > Number(snap.screenshotHeight)) {
      throw invalidArg(`[invalid_argument] verify_region 超出快照截图范围 ${snap.screenshotWidth}×${snap.screenshotHeight}。`)
    }
  }
  return region
}

async function probeCall(request, timeoutMs = 8000) {
  if (testImpl) {
    return testImpl(request)
  }
  if (!IS_WINDOWS) return { ok: false, code: 'pixel_probe_unavailable', error: 'Windows only' }
  try {
    return await getSidecar().request(request, timeoutMs)
  } catch (err) {
    return { ok: false, code: String(err?.code || 'pixel_probe_unavailable'), error: String(err?.message || err).slice(0, 200) }
  }
}

export async function pixelCaptureBaseline({ hwnd, region, token, timeoutMs = 8000 } = {}) {
  const res = await probeCall({ op: 'capture_before', token, hwnd: Number(hwnd), region }, timeoutMs)
  if (!res || res.ok !== true) {
    return { ok: false, code: String(res?.code || 'pixel_probe_unavailable'), error: String(res?.error || 'capture failed').slice(0, 200) }
  }
  return { ok: true, token, width: Number(res.width) || 0, height: Number(res.height) || 0 }
}

export async function pixelCompareAfter({
  hwnd, region, token, keep = false, channelTolerance = PIXEL_DEFAULTS.channelTolerance, timeoutMs = 8000,
  changedAt, noiseAt, minPixels,
} = {}) {
  const res = await probeCall({
    op: 'compare_after', token, hwnd: Number(hwnd), region, keep: keep === true, channelTolerance,
  }, timeoutMs)
  if (!res || res.ok !== true) {
    return {
      status: 'unavailable', code: String(res?.code || 'pixel_probe_unavailable'),
      error: String(res?.error || 'compare failed').slice(0, 200),
      changedPixels: 0, totalPixels: 0, ratio: 0, bounds: null, maxDelta: 0,
    }
  }
  return evaluatePixelStats({
    totalPixels: Number(res.totalPixels) || 0,
    changedPixels: Number(res.changedPixels) || 0,
    bounds: res.bounds || null,
    maxDelta: Number(res.maxDelta) || 0,
  }, { channelTolerance, ...(changedAt !== undefined ? { changedAt } : {}), ...(noiseAt !== undefined ? { noiseAt } : {}), ...(minPixels !== undefined ? { minPixels } : {}) })
}

export async function pixelAnnotate({ pngBase64, boxes = [], timeoutMs = 10000 } = {}) {
  const res = await probeCall({ op: 'annotate', pngBase64, boxes }, timeoutMs)
  if (!res || res.ok !== true) {
    return { ok: false, code: String(res?.code || 'pixel_probe_unavailable'), error: String(res?.error || 'annotate failed').slice(0, 200) }
  }
  return {
    ok: true, pngBase64: String(res.pngBase64 || ''),
    width: Number(res.width) || null, height: Number(res.height) || null,
  }
}

function newProbeToken() {
  return `rp-${Date.now()}-${Math.floor(Math.random() * 1e9).toString(36)}`
}

/**
 * 动作派发前建立区域基线（verify_region）。
 * @returns {Promise<{token:string,hwnd:number,pid:number,region:object}>}
 * @throws [visual_enhance_disabled] / [pixel_probe_unavailable] 等（调用方在派发前失败关闭）
 */
export async function startRegionProbe(cfg, regionSpec, { pid, windowId } = {}) {
  if (cfg?.visualEnhance !== 'auto') throw visualDisabledError('verify_region')
  const hwnd = Number(windowId)
  const snap = getSnapshot()
  const region = validateRegionForSnapshot(snap, regionSpec, { pid, windowId })
  const token = newProbeToken()
  const base = await pixelCaptureBaseline({ hwnd, region, token })
  if (!base.ok) {
    const err = new Error(`[pixel_probe_unavailable] 无法抓取区域基线（${base.code}: ${base.error}）；本次动作未发送。`)
    err.code = 'PIXEL_PROBE_UNAVAILABLE'
    throw err
  }
  return { token, hwnd, pid: Number(pid), region, finished: false }
}

export async function finishRegionProbe(probe) {
  if (!probe || probe.finished) return null
  probe.finished = true
  const result = await pixelCompareAfter({
    hwnd: probe.hwnd, region: probe.region, token: probe.token, keep: false,
  })
  const note = result.status === 'unavailable'
    ? `（区域像素验证不可用：${result.code || result.error || 'unknown'}；动作回执不代表区域已验证。）`
    : `（区域像素验证：${result.status}，变化 ${(result.ratio * 100).toFixed(2)}%（${result.changedPixels}/${result.totalPixels} 像素）${result.bounds ? `，边界 x=${result.bounds.x} y=${result.bounds.y} w=${result.bounds.w} h=${result.bounds.h}` : ''}）`
  return { note, pixel_verification: result }
}

/** 丢弃未完成比较的基线（best-effort，绝不抛错；已完成/已比较的 probe 不重复请求）。 */
export async function discardRegionProbe(probe) {
  if (!probe || probe.finished) return { ok: true, skipped: true }
  probe.finished = true
  try {
    const res = await probeCall({ op: 'discard_baseline', token: probe.token }, 3000)
    return res && typeof res === 'object' ? res : { ok: false }
  } catch {
    return { ok: false }
  }
}

export function stopPixelProbe() {
  try { sidecar?.stop('visual stop', 'pixel_probe_stopped') } catch { /* ignore */ }
  sidecar = null
}
