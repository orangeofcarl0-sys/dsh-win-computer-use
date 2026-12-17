/**
 * visual/popup.js —— 可选只读弹窗观察（visualEnhance=auto 才启用，computer_popup 隐藏工具）。
 *
 * 只读：枚举目标 pid 的可见顶层自有弹窗（排除主窗/覆盖层）与可选截图/OCR；
 * 不点击、不输入、不创建快照。若弹窗可被驱动列出（actionable=true），提示模型
 * 走 screen_observe(window_id=...) 后按正常快照管线操作（保持单窗口快照不变式）。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IS_WINDOWS, runSidecarJson } from '../sidecar.js'
import { cuaCall } from '../cua.js'
import { saveImageAttachment } from '../attach.js'
import { getSnapshot } from '../snapshot.js'
import { recognizePngBase64 } from './ocr.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'popup-scan.ps1')
let testImpl = null
let scanImpl = null
let driverIdsImpl = null

export function __setPopupImplForTests(fn) {
  testImpl = typeof fn === 'function' ? fn : null
}

export function __setPopupHooksForTests({ scan = null, driverIds = null } = {}) {
  scanImpl = typeof scan === 'function' ? scan : null
  driverIdsImpl = typeof driverIds === 'function' ? driverIds : null
}

export function __resetPopupForTests() {
  testImpl = null
  scanImpl = null
  driverIdsImpl = null
}

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

async function runScan(args, timeoutMs = 3500) {
  if (scanImpl) return scanImpl(args, timeoutMs)
  if (!IS_WINDOWS) return { status: 'unavailable', code: 'unsupported_platform', error: 'popup scan is Windows-only' }
  return runSidecarJson({
    scriptPath: SCRIPT,
    args,
    timeoutMs,
    minTimeoutMs: 500,
    label: 'popup scan',
  })
}

async function driverWindowIds() {
  if (driverIdsImpl) {
    const list = await driverIdsImpl().catch(() => [])
    return new Set((Array.isArray(list) ? list : []).map(Number).filter((n) => Number.isFinite(n) && n > 0))
  }
  try {
    const list = await cuaCall('list_windows', {})
    return new Set((Array.isArray(list?.windows) ? list.windows : [])
      .map((w) => Number(w?.window_id))
      .filter((n) => Number.isFinite(n) && n > 0))
  } catch {
    return new Set()
  }
}

function normalizeWindow(w, driverIds) {
  const hwnd = Number(w?.hwnd)
  const actionable = Number.isFinite(hwnd) && driverIds.has(hwnd)
  const rect = w?.rect && typeof w.rect === 'object' ? w.rect : {}
  return {
    hwnd: Number.isFinite(hwnd) ? hwnd : 0,
    pid: Number(w?.pid) || 0,
    title: String(w?.title || '').replace(/\s+/g, ' ').slice(0, 120),
    className: String(w?.className || '').slice(0, 120),
    owner: Number(w?.owner) || 0,
    rect: {
      x: Number(rect.x) || 0,
      y: Number(rect.y) || 0,
      width: Number(rect.width) || 0,
      height: Number(rect.height) || 0,
    },
    actionable,
    window_id: actionable ? hwnd : null,
  }
}

function noVisualEnhance() {
  return {
    ok: false,
    result: '[visual_enhance_disabled] computer_popup 需要配置 visualEnhance: "auto"；当前为 off，未启动任何 helper。',
    popup: { status: 'disabled' },
  }
}

async function listPopups(args, cfg) {
  const snap = getSnapshot()
  const pid = Number(args.pid ?? snap?.pid)
  if (!Number.isInteger(pid) || pid <= 0) {
    throw invalidArg('computer_popup action="list" 需要 pid（或先有同 pid 快照）。')
  }
  const excludeHwnd = Number(args.exclude_window_id ?? args.window_id ?? (Number(snap?.pid) === pid ? snap?.windowId : 0)) || 0
  const scan = await runScan(['-TargetPid', String(pid), '-ExcludeHwnd', String(excludeHwnd)])
  const value = scan.status === 'ok' ? scan.value : null
  if (!value || value.ok !== true) {
    const code = String(scan.code || value?.code || 'popup_scan_unavailable')
    const error = String(scan.error || value?.error || 'popup scan unavailable').slice(0, 200)
    return {
      ok: false,
      result: `[popup_scan_unavailable] 弹窗枚举不可用（${code}: ${error}）。`,
      popup: { status: 'unavailable', code, error, pid, windows: [] },
    }
  }
  const driverIds = await driverWindowIds()
  const windows = (Array.isArray(value.windows) ? value.windows : []).slice(0, 32).map((w) => normalizeWindow(w, driverIds))
  const lines = windows.map((w, i) => {
    const state = w.actionable
      ? `actionable=true window_id=${w.window_id}（先 screen_observe(window_id=${w.window_id}) 再动作）`
      : 'actionable=false（仅只读观察；本工具不点击/输入）'
    return `#${i} hwnd=${w.hwnd} pid=${w.pid} "${w.title}" class=${w.className} rect=(${w.rect.x},${w.rect.y},${w.rect.width}x${w.rect.height}) ${state}`
  })
  const result = windows.length === 0
    ? `未检测到 pid=${pid} 的可见自有弹窗（已排除 hwnd=${excludeHwnd}）。`
    : `检测到 pid=${pid} 的 ${windows.length} 个可见自有弹窗：\n${lines.join('\n')}\n（只读列表。可寻址的弹窗请用 screen_observe(window_id=...) 按正常快照管线观察/操作；不可寻址的弹窗不直接操作。）`
  return {
    ok: true,
    result,
    popup: { status: 'ok', pid, count: windows.length, windows },
  }
}

async function capturePopup(args, cfg, ctx) {
  const hwnd = Number(args.hwnd ?? args.window_id ?? 0)
  if (!Number.isInteger(hwnd) || hwnd <= 0) {
    throw invalidArg('computer_popup action="capture" 需要 hwnd（或 window_id）。')
  }
  const snap = getSnapshot()
  const pid = Number(args.pid ?? snap?.pid)
  if (!Number.isInteger(pid) || pid <= 0) {
    throw invalidArg('computer_popup action="capture" 需要 pid（或先有当前快照 pid）以校验弹窗归属。')
  }
  const scan = await runScan(['-TargetPid', String(pid), '-Hwnd', String(hwnd), '-Capture'], 5000)
  const value = scan.status === 'ok' ? scan.value : null
  const b64 = value?.ok === true ? String(value.pngBase64 || '') : ''
  if (!b64) {
    const code = String(value?.code || scan.code || 'popup_capture_unavailable')
    const error = String(value?.error || scan.error || 'popup capture unavailable').slice(0, 200)
    return {
      ok: false,
      result: `[popup_capture_unavailable] 弹窗截图不可用（${code}: ${error}）。`,
      popup: { status: 'unavailable', code, error, hwnd, pid },
    }
  }
  const attachments = ctx?.get?.('attachments')
  if (!attachments) {
    return { ok: false, result: '[attachments_unavailable] 当前环境未挂载 attachments 服务，无法持久化弹窗截图。', popup: { status: 'unavailable', code: 'attachments_unavailable', hwnd, pid } }
  }
  const data = Buffer.from(b64, 'base64')
  const width = Number(value.width) || 0
  const height = Number(value.height) || 0
  let image
  try {
    image = await saveImageAttachment(attachments, {
      data,
      mediaType: 'image/png',
      name: `popup-${hwnd}.png`,
    }, { width, height })
  } catch (err) {
    return {
      ok: false,
      result: `[attachments_unavailable] 弹窗截图保存失败：${String(err?.message || err).slice(0, 200)}`,
      popup: { status: 'unavailable', code: 'attachments_unavailable', hwnd, pid },
    }
  }
  const driverIds = await driverWindowIds()
  const actionable = driverIds.has(hwnd)
  let ocr = null
  if (args.ocr === true) {
    const r = await recognizePngBase64({ pngBase64: b64, timeoutMs: 10000 })
    ocr = r.ok
      ? {
        status: 'ok', source: r.source || 'winrt-ocr',
        lineCount: (r.lines || []).length,
        truncated: Boolean(r.truncated),
      }
      : {
        status: 'unavailable', code: r.code || 'ocr_unavailable',
        error: r.error || 'OCR unavailable', lineCount: 0, truncated: false,
      }
  }
  const ocrNote = ocr
    ? (ocr.status === 'ok'
      ? `\nOCR 摘要：${ocr.lineCount} 行${ocr.truncated ? '（已截断）' : ''}（不返回原始 OCR 文本；`
        + (actionable
          ? `如需文本请先用 screen_observe(window_id=${hwnd}) 取快照，再用 ocr:true 观察脱敏后的文本。）`
          : '该弹窗不可寻址，仅提供摘要；不返回原始 OCR 文本。）')
      : `\nOCR 不可用：${ocr.code}（${ocr.error || ''}）`)
    : ''
  const actionNote = actionable
    ? `该弹窗可被驱动列出（window_id=${hwnd}）：先 screen_observe(window_id=${hwnd}) 取快照再按正常工具操作。`
    : '该弹窗不在驱动窗口列表中：actionable=false，仅只读观察；本工具不点击/输入。'
  return {
    ok: true,
    result: `弹窗截图 hwnd=${hwnd} pid=${pid}（${width}×${height}px PNG）。${actionNote}${ocrNote}`,
    popup: { status: 'ok', hwnd, pid, actionable, width, height },
    image,
    ...(ocr ? { ocr } : {}),
  }
}

/**
 * 执行 computer_popup。默认只读；visualEnhance=off 时明确拒绝且零 spawn。
 */
export async function runPopup(args = {}, cfg = {}, ctx = null) {
  if (cfg?.visualEnhance !== 'auto') return noVisualEnhance()
  if (testImpl) return testImpl(args, cfg, ctx)
  const action = args.action === undefined ? 'list' : String(args.action)
  if (action === 'list') return listPopups(args, cfg)
  if (action === 'capture') return capturePopup(args, cfg, ctx)
  throw invalidArg('computer_popup action 只接受 list/capture。')
}
