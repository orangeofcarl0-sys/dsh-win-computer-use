/**
 * visual/ocr.js —— 可选 WinRT OCR 持久 sidecar（visualEnhance=auto 才由调用方启用）。
 * 默认零 spawn；失败/无引擎/超时返回结构化 unavailable，绝不伪装识别成功。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPersistentSidecar, IS_WINDOWS } from '../sidecar.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'ocr-scan.ps1')
let sidecar = null
let testImpl = null

export function __setOcrImplForTests(fn) {
  testImpl = typeof fn === 'function' ? fn : null
}

export function __resetOcrForTests() {
  testImpl = null
  stopOcr()
}

function getSidecar() {
  if (!sidecar) {
    sidecar = createPersistentSidecar({
      scriptPath: SCRIPT,
      platform: process.platform,
      requireWindows: true,
      label: 'ocr scan',
      readyRequired: true,
      readyTimeoutMs: 12000,
      idleMs: 120000,
      codes: {
        unavailable: 'ocr_unavailable',
        timeout: 'ocr_timeout',
        exited: 'ocr_exited',
        badResponse: 'ocr_bad_response',
        failed: 'ocr_failed',
      },
    })
  }
  return sidecar
}

function normalizeOcr(raw) {
  if (!raw || typeof raw !== 'object' || raw.ok !== true) {
    return {
      ok: false, code: String(raw?.code || 'ocr_unavailable'),
      error: String(raw?.error || 'OCR unavailable').slice(0, 200),
      lines: [], truncated: false,
    }
  }
  const list = Array.isArray(raw.lines) ? raw.lines : []
  const lines = []
  let chars = 0
  let truncated = raw.truncated === true
  for (const l of list) {
    const text = String(l?.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (lines.length >= 80 || chars + text.length > 4000) { truncated = true; break }
    if (text.length > 240) truncated = true
    lines.push({
      text: text.slice(0, 240),
      x: Math.round(Number(l?.x) || 0),
      y: Math.round(Number(l?.y) || 0),
      w: Math.round(Number(l?.w) || 0),
      h: Math.round(Number(l?.h) || 0),
    })
    chars += text.length
  }
  return {
    ok: true,
    lines,
    truncated,
    width: Number(raw.width) || null,
    height: Number(raw.height) || null,
    source: 'winrt-ocr',
  }
}

export async function recognizePngBase64({ pngBase64, timeoutMs = 10000 } = {}) {
  if (!pngBase64) return { ok: false, code: 'ocr_bad_input', error: 'missing pngBase64', lines: [] }
  if (testImpl) {
    try { return normalizeOcr(await testImpl({ pngBase64, timeoutMs })) } catch (err) {
      return { ok: false, code: 'ocr_failed', error: String(err?.message || err).slice(0, 200), lines: [] }
    }
  }
  if (!IS_WINDOWS) return { ok: false, code: 'ocr_unavailable', error: 'WinRT OCR is Windows-only', lines: [] }
  try {
    const res = await getSidecar().request({ pngBase64 }, timeoutMs)
    return normalizeOcr(res)
  } catch (err) {
    return { ok: false, code: String(err?.code || 'ocr_unavailable'), error: String(err?.message || err).slice(0, 200), lines: [] }
  }
}

export function stopOcr() {
  try { sidecar?.stop('visual stop', 'ocr_stopped') } catch { /* ignore */ }
  sidecar = null
}
