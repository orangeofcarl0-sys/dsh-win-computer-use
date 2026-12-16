/**
 * nativeDialogs.js —— Windows 标准 Win32 对话框的原生后端（无 UIA）。
 *
 * 背景：WinForms MessageBox 打开时，目标进程的 UIA provider 不服务跨进程请求；
 * 驱动 click/press_key/bring_to_front 会阻塞到模态关闭。原生 Win32 子控件枚举
 * 与 BM_CLICK 仍可用（evals/probe-modal-* 实测）。本模块只做标准 #32770
 * 模态对话框的“读按钮 + 点按钮”，不做输入、不自动选择、不碰普通窗口。
 *
 * 语义：任何失败/超时/非 Windows/脚本缺失 → null 或 ok:false，调用方回退 UIA。
 * 安全：脚本内再次校验 pid/class/modal/button enabled+visible；只发 BM_CLICK。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IS_WINDOWS, runSidecarJson } from './sidecar.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'native-dialog.ps1')

export { IS_WINDOWS }

function decodeB64Text(value) {
  if (!value) return ''
  try { return Buffer.from(String(value), 'base64').toString('utf8') } catch { return '' }
}

function decodeText(b64, plain) {
  return decodeB64Text(b64) || String(plain ?? '')
}

function normalizeRect(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    x: Number(r.x) || 0,
    y: Number(r.y) || 0,
    w: Number(r.w) || 0,
    h: Number(r.h) || 0,
  }
}

function normalizeButton(raw) {
  const b = raw && typeof raw === 'object' ? raw : {}
  return {
    hwnd: Number(b.hwnd) || 0,
    id: Number(b.id) || 0,
    className: String(b.className || ''),
    label: decodeText(b.labelB64, b.label),
    rect: normalizeRect(b.rect),
    enabled: b.enabled !== false,
    visible: b.visible !== false,
    default: b.default === true,
  }
}

/**
 * 执行一次 sidecar。返回 { known, value } 或 { known:false, status, error }。
 * 超时/非零退出可能已经产生 BM_CLICK 副作用，必须与“确定未发送/不可用”区分。
 */
async function runNative(args, timeoutMs, spawnFn) {
  const res = await runSidecarJson({
    scriptPath: SCRIPT, args, timeoutMs, spawnFn: spawnFn || undefined,
    minTimeoutMs: 500, label: 'native dialog',
  })
  if (res.status === 'ok') {
    return { known: true, value: res.value && typeof res.value === 'object' ? res.value : null }
  }
  if (res.status === 'timeout' || (res.status === 'error' && res.code === 'exit')) {
    return { known: false, status: res.status === 'timeout' ? 'timeout' : 'exit', error: String(res.error || res.status) }
  }
  return { known: true, value: null }
}

/**
 * 扫描标准 Win32 模态对话框。
 * @param {{pid:number, hwnd:number, timeoutMs?:number}} opts
 * @param {Function} [spawnFn]
 * @returns {Promise<null|{ok:true,isDialog:true,modal:boolean,title:string,className:string,ownerHwnd:number,ownerPid:number,ownerEnabled:boolean,foreground:number,buttons:Array,staticText:string,hasEdit:boolean}>}
 */
export async function scanNativeDialog({ pid, hwnd, timeoutMs = 2500 } = {}, spawnFn = undefined) {
  if (!Number.isFinite(Number(pid)) || !Number.isFinite(Number(hwnd))) return null
  const run = await runNative(['-Action', 'scan', '-Pid', String(pid), '-Hwnd', String(hwnd)], timeoutMs, spawnFn)
  const raw = run.known ? run.value : null
  if (!raw || raw.ok !== true || raw.isDialog !== true) return null
  const buttons = (Array.isArray(raw.buttons) ? raw.buttons : raw.buttons ? [raw.buttons] : [])
    .map(normalizeButton)
    .filter((b) => b.id !== 0 || b.label)
  return {
    ok: true,
    isDialog: true,
    modal: raw.modal === true,
    modalProof: String(raw.modalProof || ''),
    className: String(raw.className || ''),
    title: String(raw.title || ''),
    rect: normalizeRect(raw.rect),
    ownerHwnd: Number(raw.ownerHwnd) || 0,
    ownerPid: Number(raw.ownerPid) || 0,
    ownerEnabled: Boolean(raw.ownerEnabled),
    foreground: Number(raw.foreground) || 0,
    buttons,
    staticText: decodeText(raw.staticTextB64, raw.staticText),
    hasEdit: Boolean(raw.hasEdit),
  }
}

/**
 * 点击标准 Win32 对话框中的标准 Button（BM_CLICK）。
 * @param {{pid:number, hwnd:number, controlId:number, className?:string, label?:string, timeoutMs?:number}} opts
 * @param {Function} [spawnFn]
 * @returns {Promise<{ok:boolean,method:string,dialogAlive:boolean,error:string,unknown?:boolean}>}
 */
export async function clickNativeDialog({
  pid, hwnd, controlId, className = '', label = '', timeoutMs = 4000,
} = {}, spawnFn = undefined) {
  if (!Number.isFinite(Number(pid)) || !Number.isFinite(Number(hwnd)) || !Number.isFinite(Number(controlId))) {
    return { ok: false, method: '', dialogAlive: false, error: 'invalid_arguments' }
  }
  const labelB64 = Buffer.from(String(label || ''), 'utf8').toString('base64')
  const run = await runNative([
    '-Action', 'click',
    '-Pid', String(pid),
    '-Hwnd', String(hwnd),
    '-ControlId', String(controlId),
    '-ClassName', String(className || ''),
    '-LabelB64', labelB64,
  ], timeoutMs, spawnFn)
  if (!run.known) {
    return {
      ok: false, method: '', dialogAlive: false, unknown: true,
      error: run.status === 'timeout' ? 'native_dialog_timeout' : 'native_dialog_exit_unknown',
    }
  }
  const raw = run.value
  if (!raw) return { ok: false, method: '', dialogAlive: false, error: 'native_dialog_helper_unavailable' }
  return {
    ok: raw.ok === true,
    method: String(raw.method || ''),
    dialogAlive: raw.dialogAlive === true,
    error: String(raw.error || ''),
  }
}
