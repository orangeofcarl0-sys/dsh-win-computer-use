/**
 * hostWindow.js —— 宿主自身窗口保护（确定性窗口身份，默认 auto；观察仍允许）。
 *
 * 身份来源：宿主显式信息 / 测试注入 / 当前进程 (Electron 或显式 DSH_HOST_WINDOW_SCAN=1 时
 * 用 tools/host-window-scan.ps1 枚举同族进程窗口)。不使用标题/应用名“DSH”等模糊匹配；
 * 默认 Node/测试环境不 spawn PowerShell。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { currentRuntime } from './runtimeState.js'
import { IS_WINDOWS, runSidecarJson } from './sidecar.js'
import { INPUT_MUTATION_TOOLS } from './toolCatalog.js'

/** 真正以窗口/快照为目标的工具（app_launch/clipboard/task/batch 由内层各自判定，不按当前快照误拦）。 */
const WINDOW_TARGET_TOOLS = new Set([
  'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_set_value', 'computer_key', 'computer_scroll', 'computer_drag',
  'computer_menu', 'computer_hover', 'computer_activate',
])

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'host-window-scan.ps1')
let testResolver = null

/** 测试注入：返回 {windowIds?, pids?, status?, source?}；传 null 清除。 */
export function __setHostWindowResolverForTests(fn) {
  testResolver = typeof fn === 'function' ? fn : null
  currentRuntime().hostWindowInfo = null
}

export function resetHostWindowInfo() {
  currentRuntime().hostWindowInfo = null
}

function normalizeInfo(raw, source) {
  const o = raw && typeof raw === 'object' ? raw : {}
  const winList = Array.isArray(o.windows) ? o.windows : []
  const windowIds = new Set()
  const pids = new Set()
  for (const x of (Array.isArray(o.windowIds) ? o.windowIds : [])) {
    const n = Number(x)
    if (Number.isFinite(n) && n > 0) windowIds.add(n)
  }
  for (const w of winList) {
    const id = Number(w?.hwnd ?? w?.window_id ?? w?.windowId)
    const pid = Number(w?.pid)
    if (Number.isFinite(id) && id > 0 && Number.isFinite(pid) && pid > 0) {
      windowIds.add(id)
      pids.add(pid)
    }
  }
  for (const x of (Array.isArray(o.pids) ? o.pids : [])) {
    const n = Number(x)
    if (Number.isFinite(n) && n > 0) pids.add(n)
  }
  const status = o.status || (windowIds.size || pids.size ? 'resolved' : 'unknown')
  return { status, windowIds, pids, source: String(o.source || source || 'resolved') }
}

export async function ensureHostWindowInfo(ctx, cfg) {
  const rt = currentRuntime()
  if (rt.hostWindowInfo) return rt.hostWindowInfo
  if (cfg?.hostWindowGuard === 'off') {
    rt.hostWindowInfo = { status: 'off', windowIds: new Set(), pids: new Set(), source: 'config' }
    return rt.hostWindowInfo
  }
  if (testResolver) {
    const raw = await testResolver(ctx)
    rt.hostWindowInfo = normalizeInfo(raw, 'test')
    return rt.hostWindowInfo
  }
  // 宿主显式提供的身份（若宿主组合挂载 hostWindowInfo 服务）
  const hint = ctx?.get?.('hostWindowInfo')
  if (hint && (Array.isArray(hint.windowIds) || Array.isArray(hint.pids) || Array.isArray(hint.windows))) {
    rt.hostWindowInfo = normalizeInfo(hint, 'host')
    return rt.hostWindowInfo
  }
  const pids = new Set([Number(process.pid)])
  const windowIds = new Set()
  let status = 'process-only'
  let source = 'process'
  const allowScan = IS_WINDOWS && (Boolean(process.versions?.electron) || process.env.DSH_HOST_WINDOW_SCAN === '1')
  if (allowScan) {
    const res = await runSidecarJson({
      scriptPath: SCRIPT, args: ['-TargetPid', String(process.pid)], timeoutMs: 3000,
      minTimeoutMs: 500, label: 'host window scan',
    }).catch(() => null)
    if (res?.status === 'ok' && res.value?.ok === true) {
      const norm = normalizeInfo(res.value, 'sidecar')
      for (const id of norm.pids) pids.add(id)
      for (const id of norm.windowIds) windowIds.add(id)
      status = norm.status
      source = 'sidecar'
    } else {
      status = 'unknown'
      source = 'sidecar-unavailable'
    }
  }
  rt.hostWindowInfo = { status, windowIds, pids, source }
  return rt.hostWindowInfo
}

/** 授权入口前置：若动作目标可确定为宿主自身窗口/进程，返回拒绝。 */
export async function checkHostWindowTarget(cfg, ctx, { tool, args = {}, snapshot = null } = {}) {
  if (!INPUT_MUTATION_TOOLS.has(tool) || !WINDOW_TARGET_TOOLS.has(tool)) return { blocked: false }
  if (cfg?.hostWindowGuard === 'off') return { blocked: false }
  const info = await ensureHostWindowInfo(ctx, cfg)
  if (!info || info.status === 'off' || info.status === 'unknown') return { blocked: false }
  const candidates = []
  if (snapshot && snapshot.windowId !== undefined && snapshot.windowId !== null) {
    candidates.push({ windowId: Number(snapshot.windowId), pid: Number(snapshot.pid), title: snapshot.title || '' })
  }
  const argWin = args?.window_id ?? args?.windowId
  if (argWin !== undefined && argWin !== null) {
    candidates.push({ windowId: Number(argWin), pid: args?.pid !== undefined ? Number(args.pid) : null, title: '' })
  }
  if (args?.pid !== undefined && args?.pid !== null && argWin === undefined) {
    candidates.push({ windowId: null, pid: Number(args.pid), title: '' })
  }
  for (const c of candidates) {
    const byWin = c.windowId !== null && Number.isFinite(c.windowId) && info.windowIds.has(c.windowId)
    const byPid = c.pid !== null && Number.isFinite(c.pid) && info.pids.has(c.pid)
    if (byWin || byPid) {
      const target = c.windowId !== null ? `window_id=${c.windowId} pid=${c.pid}` : `pid=${c.pid}`
      return {
        blocked: true,
        reason: `[host_window_protected] 目标是承载当前 DSH 会话的宿主窗口/进程（${target}）；拒绝对其执行桌面动作（观察/验证仍可）。请切换到其它目标窗口。`,
      }
    }
  }
  return { blocked: false }
}

export function hostWindowStatus(cfg, rt = currentRuntime()) {
  if (cfg?.hostWindowGuard === 'off') return 'off'
  const info = rt?.hostWindowInfo
  if (!info) return 'auto（未解析）'
  return `${info.status} (${info.source}; windows=${info.windowIds?.size ?? 0}, pids=${info.pids?.size ?? 0})`
}
