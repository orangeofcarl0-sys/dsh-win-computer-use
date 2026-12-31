/**
 * native.js —— PTC 的原生桥：show 复用 background-input helper，
 * scroll 调只读/可访问性 UIA ScrollPattern 脚本。
 *
 * 测试会用桩覆盖这个模块，或用 createScrollRunner / createShowWindow
 * 注入 fake spawn / fake native；默认导出保持原有行为。
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { showWindowNative } from '../backgroundInput.js'
import { createPersistentSidecar } from '../sidecar.js'
import { currentGeneration } from '../runtimeState.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SCROLL_SCRIPT = join(HERE, '..', '..', 'tools', 'uia-scroll.ps1')

function errorResult(code, error) {
  return { ok: false, code, error: String(error || code), delivered: false }
}

function mapSidecarError(err, kind, timeoutMs) {
  const prefix = kind === 'scroll' ? 'scroll' : 'text'
  const code = String(err?.code || '')
  if (code === 'uia_timeout') {
    return errorResult('timeout', `UIA ${kind} timeout after ${timeoutMs}ms`)
  }
  if (code === 'uia_unavailable') return errorResult('unavailable', err.message)
  return errorResult(`${prefix}_failed`, err?.message || `${prefix} helper failed`)
}

function createUiaRunner({ kind, spawnFn, scriptPath, exists, platform, minTimeoutMs, idleMs, readyTimeoutMs }) {
  const available = platform === 'win32' && Boolean(scriptPath) && exists(scriptPath)
  const unavailable = platform !== 'win32'
    ? `${kind === 'scroll' ? 'scroll' : 'selectText'} 仅支持 Windows`
    : `缺少 ${scriptPath}`
  const label = kind === 'scroll' ? 'UIA scroll' : 'UIA text'
  const sidecar = createPersistentSidecar({
    scriptPath,
    spawnFn,
    platform,
    exists,
    requireWindows: true,
    label,
    readyRequired: true,
    readyTimeoutMs,
    idleMs,
    codes: {
      unavailable: 'uia_unavailable',
      timeout: 'uia_timeout',
      exited: 'uia_exited',
      badResponse: 'uia_bad_response',
      failed: 'uia_failed',
    },
  })
  const runner = async function run(args, opts = {}) {
    if (!available) return errorResult('unavailable', unavailable)
    const floor = Math.max(1, Number(minTimeoutMs) || 1000)
    const timeoutMs = Math.max(floor, Number(opts.timeoutMs) || 8000)
    const req = kind === 'scroll'
      ? {
        hwnd: args.hwnd,
        pid: args.pid,
        screenX: args.screenX,
        screenY: args.screenY,
        deltaX: args.deltaX,
        deltaY: args.deltaY,
      }
      : {
        hwnd: args.hwnd,
        pid: args.pid,
        screenX: args.screenX,
        screenY: args.screenY,
        textB64: b64(args.text),
        prefixB64: args.prefix ? b64(args.prefix) : '',
        suffixB64: args.suffix ? b64(args.suffix) : '',
        selectionType: String(args.selectionType || 'text'),
      }
    let res
    try {
      res = await sidecar.request(req, timeoutMs)
    } catch (err) {
      return mapSidecarError(err, kind, timeoutMs)
    }
    if (!res || typeof res !== 'object' || Array.isArray(res)) {
      return errorResult(kind === 'scroll' ? 'scroll_failed' : 'text_failed', 'non-object response')
    }
    return res
  }
  runner.stop = (reason = `${label} stopped`) => sidecar.stop(reason, 'uia_unavailable')
  runner.isRunning = () => sidecar.isRunning()
  // 预热：启动并等待 ready 后发送只读 warm 命令，提前承担 PowerShell/.NET/COM 首次调用成本。
  // 失败静默（返回 false）；业务请求路径不变，首次业务到达时若 warm 未完成会按队列顺序等待。
  // Runtime 管理：ensureReady 前后校验会话代次，stop/resume/apply/dispose 后不再向 sidecar 发请求。
  runner.warm = async () => {
    const gen = currentGeneration()
    const ready = await sidecar.ensureReady()
    if (!ready || gen !== currentGeneration()) return false
    try {
      const res = await sidecar.request({ cmd: 'warm' }, 4000)
      return Boolean(res && res.ok === true)
    } catch {
      return false
    }
  }
  return runner
}

/**
 * 建立 scroll 执行器（持久 UIA sidecar，进程内复用 Add-Type）。
 * 测试可注入 fake spawn；minTimeoutMs 只用于测试缩短等待，生产默认 1000。
 */
export function createScrollRunner({
  spawnFn = undefined,
  scriptPath = SCROLL_SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 1000,
  idleMs = 120000,
  readyTimeoutMs = 10000,
} = {}) {
  return createUiaRunner({ kind: 'scroll', spawnFn, scriptPath, exists, platform, minTimeoutMs, idleMs, readyTimeoutMs })
}

/**
 * 在屏幕点按 UIA ScrollPattern 滚动。
 * @param {{pid:number,hwnd:number,screenX:number,screenY:number,deltaX:number,deltaY:number}} args
 * @returns {Promise<{ok:boolean,code?:string,error?:string,role?:string,name?:string,scrolled?:number}>}
 */
export const scrollAt = createScrollRunner()

/** 建立 show 执行器；默认走 background-input helper。 */
export function createShowWindow({ platform = process.platform, native = showWindowNative } = {}) {
  return async function showWindow(payload, opts = {}) {
    if (platform !== 'win32') return errorResult('unavailable', 'show 仅支持 Windows')
    return native(payload, opts)
  }
}

/** 非激活恢复窗口。 */
export const showWindow = createShowWindow()

export const TEXT_SCRIPT = join(HERE, '..', '..', 'tools', 'uia-text.ps1')

function b64(value) {
  return Buffer.from(String(value), 'utf8').toString('base64')
}

/** 建立 selectText 执行器（持久 UIA sidecar）；测试可注入 fake spawn。 */
export function createTextRunner({
  spawnFn = undefined,
  scriptPath = TEXT_SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 1000,
  idleMs = 120000,
  readyTimeoutMs = 10000,
} = {}) {
  return createUiaRunner({ kind: 'text', spawnFn, scriptPath, exists, platform, minTimeoutMs, idleMs, readyTimeoutMs })
}

export const selectTextAt = createTextRunner()

/** 预热默认 UIA sidecar（scroll/selectText）；失败静默，由实际请求走正常重建路径。
 *  仅在 sidecar 未运行时触发（已就绪/启动中跳过），避免每次观察重复发送 warm 命令。 */
export function warmNativeUia() {
  try { if (!scrollAt.isRunning?.()) scrollAt.warm?.() } catch { /* ignore */ }
  try { if (!selectTextAt.isRunning?.()) selectTextAt.warm?.() } catch { /* ignore */ }
}

/** 停止默认 UIA sidecar（computer_stop / 插件重载时清理，避免残留 PowerShell）。 */
export function stopNativeUia() {
  try { scrollAt.stop?.() } catch { /* ignore */ }
  try { selectTextAt.stop?.() } catch { /* ignore */ }
}
