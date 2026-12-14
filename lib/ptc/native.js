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
import { runSidecarJson } from '../sidecar.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SCROLL_SCRIPT = join(HERE, '..', '..', 'tools', 'uia-scroll.ps1')

function errorResult(code, error) {
  return { ok: false, code, error: String(error || code), delivered: false }
}

async function runUia({ spawnFn, scriptPath, args, timeoutMs, kind }) {
  const res = await runSidecarJson({
    scriptPath, args, timeoutMs, spawnFn,
    checkAvailable: false, parseJsonOnNonZero: true,
    minTimeoutMs: 1,
    label: kind === 'scroll' ? 'UIA scroll' : 'UIA text',
  })
  if (res.status === 'ok') return res.value
  if (res.status === 'timeout') {
    return errorResult('timeout', kind === 'scroll'
      ? `UIA scroll timeout after ${timeoutMs}ms`
      : `UIA text timeout after ${timeoutMs}ms`)
  }
  if (res.status === 'unavailable') return errorResult('unavailable', res.error)
  if (res.code === 'non-object') {
    return errorResult(kind === 'scroll' ? 'scroll_failed' : 'text_failed', 'non-object response')
  }
  const detail = String(res.stderr || '').trim().slice(0, 300)
  const prefix = kind === 'scroll' ? 'scroll' : 'text'
  return errorResult(kind === 'scroll' ? 'scroll_failed' : 'text_failed',
    `${prefix} helper exit ${res.exitCode ?? 'unknown'}${detail ? `: ${detail}` : ''}`)
}

/**
 * 建立 scroll 执行器。默认参数与旧实现一致；测试可注入 fake spawn。
 * minTimeoutMs 只用于测试缩短等待，生产默认 1000。
 */
export function createScrollRunner({
  spawnFn = undefined,
  scriptPath = SCROLL_SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 1000,
} = {}) {
  const available = platform === 'win32' && Boolean(scriptPath) && exists(scriptPath)
  const unavailable = platform !== 'win32' ? 'scroll 仅支持 Windows' : `缺少 ${scriptPath}`

  return async function scrollAt(args, opts = {}) {
    if (!available) return errorResult('unavailable', unavailable)
    const floor = Math.max(1, Number(minTimeoutMs) || 1000)
    const timeoutMs = Math.max(floor, Number(opts.timeoutMs) || 8000)
    const argv = [
      '-Hwnd', String(args.hwnd),
      '-TargetPid', String(args.pid),
      '-ScreenX', String(args.screenX),
      '-ScreenY', String(args.screenY),
      '-DeltaX', String(args.deltaX),
      '-DeltaY', String(args.deltaY),
    ]
    return runUia({ spawnFn, scriptPath, args: argv, timeoutMs, kind: 'scroll' })
  }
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

/** 建立 selectText 执行器；测试可注入 fake spawn。 */
export function createTextRunner({
  spawnFn = undefined,
  scriptPath = TEXT_SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 1000,
} = {}) {
  const available = platform === 'win32' && Boolean(scriptPath) && exists(scriptPath)
  const unavailable = platform !== 'win32' ? 'selectText 仅支持 Windows' : `缺少 ${scriptPath}`
  return async function selectTextAt(args, opts = {}) {
    if (!available) return errorResult('unavailable', unavailable)
    const floor = Math.max(1, Number(minTimeoutMs) || 1000)
    const timeoutMs = Math.max(floor, Number(opts.timeoutMs) || 8000)
    const argv = [
      '-Hwnd', String(args.hwnd),
      '-TargetPid', String(args.pid),
      '-ScreenX', String(args.screenX),
      '-ScreenY', String(args.screenY),
      '-TextB64', b64(args.text),
      '-SelectionType', String(args.selectionType || 'text'),
    ]
    if (args.prefix) argv.push('-PrefixB64', b64(args.prefix))
    if (args.suffix) argv.push('-SuffixB64', b64(args.suffix))
    return runUia({ spawnFn, scriptPath, args: argv, timeoutMs, kind: 'text' })
  }
}

export const selectTextAt = createTextRunner()
