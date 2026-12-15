/**
 * observe/target.js —— 观察目标窗口选择、排序、别名与插件覆盖层/shell 表面过滤。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { cuaCall } from '../cua.js'
import { rememberWindows } from '../windowMap.js'
import { getSnapshot } from '../snapshot.js'
import { safeStr } from './format.js'

/**
 * 阶段 1：窗口列表 + 目标窗口选择。
 * window 参数支持 pid 数字 / 标题子串 / 应用名子串；window_id 精确匹配；
 * 同一 pid 有多个窗口时优先 on-screen、z 序更前、标题更具体的窗口（t01 实测：
 * 首个 pid 匹配可能是 223×32 的辅助/离屏窗口）。
 * 指定了目标但没有匹配 → notFound（fail closed，绝不静默回退到最前窗口）。
 */
export function rankWindows(a, b) {
  const onScreen = (w) => (w.is_on_screen === false ? 0 : 1)
  const specific = (w) => (w.title && w.title !== w.app_name ? 1 : 0)
  return (onScreen(b) - onScreen(a))
    || ((Number(b.z_index) || 0) - (Number(a.z_index) || 0))
    || (specific(b) - specific(a))
}

/**
 * z 序不是 OS 前台，但“目标明显落后于另一个在屏窗口”足以提示模型先 activate。
 * z_index 为 null 时驱动明确要求不得推断顺序，因此不发提示。
 */
export function foregroundHint(target, frontWindow, { short = false } = {}) {
  if (!target || !frontWindow) return ''
  if (Number(target.window_id) === Number(frontWindow.window_id)) return ''
  if (target.is_on_screen === false || frontWindow.is_on_screen === false) return ''
  const tz = target.z_index === null || target.z_index === undefined ? NaN : Number(target.z_index)
  const fz = frontWindow.z_index === null || frontWindow.z_index === undefined ? NaN : Number(frontWindow.z_index)
  if (!Number.isFinite(tz) || !Number.isFinite(fz) || fz <= tz) return ''
  if (!String(frontWindow.title || '').trim()) return ''
  const act = `computer_activate(pid=${target.pid}, window_id=${target.window_id})`
  return short
    ? `前台提示：目标通常不在前台；键盘/画布/foreground 动作前先 ${act}，不要 Alt+Tab/任务栏。`
    : `前台提示：目标不在 z 序最前（前窗 pid=${frontWindow.pid} window_id=${frontWindow.window_id}），通常不是前台窗口；`
      + `需要键盘/画布/foreground 动作时先 ${act}（dispatcher 下经 computer_do），不要用 Alt+Tab 或点任务栏。后台 element 点击不需要。`
}

/** 窗口标题/应用名归一：去掉 .exe、大小写、全角空格。 */
export function normalizeWindowText(s) {
  let t = String(s ?? '').toLowerCase()
  try { t = t.normalize('NFKC') } catch { /* 老 Node 无 NFKC 时保持原样 */ }
  return t.replace(/\.exe\b/g, '').replace(/\s+/g, ' ').trim()
}

/** 常见应用的中英别名（只用于“找不到”时扩大匹配，不覆盖 title 优先级）。 */
const WINDOW_ALIASES = new Map([
  ['记事本', 'notepad'], ['notepad', 'notepad'],
  ['计算器', 'calculator'], ['calculator', 'calculator'],
  ['画图', 'paint'], ['paint', 'paint'],
  ['文件资源管理器', 'explorer'], ['资源管理器', 'explorer'], ['explorer', 'explorer'],
])
const windowAlias = (s) => WINDOW_ALIASES.get(normalizeWindowText(s)) || normalizeWindowText(s)

export function windowTextMatches(w, want) {
  const wantN = normalizeWindowText(want)
  const wantA = windowAlias(want)
  const title = normalizeWindowText(w.title)
  const app = normalizeWindowText(w.app_name)
  return title.includes(wantN) || app.includes(wantN)
    || windowAlias(title).includes(wantA) || windowAlias(app).includes(wantA)
}

/**
 * 插件自己的 agent 光标覆盖层（cua-driver 宿主窗口）。
 * 它不是用户应用：观察它会拿到桌面级降级，还会挤掉当前有效的应用快照。
 * 2026-11-15 t01 r3 实证：notFound 候选列表里出现它之后，模型连续 4 次去观察它。
 */
export function isAgentOverlayWindow(w) {
  const title = normalizeWindowText(w?.title)
  const app = normalizeWindowText(w?.app_name)
  return title.startsWith('cua.agentcursoroverlay')
    || title.includes('agentcursoroverlay')
    || title.includes('cursor overlay')
    || title.includes('computer use cursor overlay')
    || app === 'cua-driver'
    || app === 'codex-computer-use'
    || app === 'cua-cursor-theme'
}

/**
 * Windows shell 表面：不是用户应用窗口，AX 树常为空/不可操作。
 * 2026-11-20 t19/t01/p03 实证：无目标 observe 会按 z 序选中 CmdPal/TextInputHost，
 * 模型随后在空 AX 上耗步骤。无目标自动选窗时跳过；显式 window/window_id 仍允许观察。
 * 只按 app_name 判断，避免误伤标题里含 “Search” 的用户文档。
 */
const SHELL_SURFACE_APPS = new Set([
  'microsoft.cmdpal.ui',
  'textinputhost',
  'powertoys.quickaccess',
  'startmenuexperiencehost',
  'searchhost',
  'shellexperiencehost',
])

export function isShellSurfaceWindow(w) {
  return SHELL_SURFACE_APPS.has(normalizeWindowText(w?.app_name))
}

/** 无目标观察跳过 shell 表面时的回执注记。 */
export function shellSkipNote(skippedShell, onlyShell) {
  if (onlyShell) {
    return '注意：当前只有 shell 表面窗口（CmdPal/TextInputHost/PowerToys 等）；请显式指定目标或先打开应用窗口。'
  }
  if (skippedShell > 0) {
    return `注意：已跳过 ${skippedShell} 个 shell 表面窗口（CmdPal/TextInputHost/PowerToys 等）；若目标就是它们，请显式传 window 或 window_id。`
  }
  return ''
}

/** 失败观察的目标是否就是当前快照窗口（决定要不要清快照）。 */
export function sameSnapshotWindow(snap, target) {
  return Boolean(snap && target
    && Number(snap.pid) === Number(target.pid)
    && Number(snap.windowId) === Number(target.window_id))
}

/** 旧快照仍有效时的提示（notFound / 不同窗口降级共用）。 */
export function keptSnapshotNote() {
  const snap = getSnapshot()
  if (!snap) return ''
  return `\n旧快照仍有效：snapshot=${snap.snapshotId ?? '?'} pid=${snap.pid} window_id=${snap.windowId}；`
    + '若目标就是它，可继续使用原编号；若目标已变，请重新观察目标窗口。'
}

/** 供 PTC 单次调用内复用已取得的窗口列表；普通工具调用不设置该上下文。 */
const prefetchedWindowsStore = new AsyncLocalStorage()

export function withPrefetchedWindows(windows, fn) {
  if (!Array.isArray(windows)) return fn()
  return prefetchedWindowsStore.run(windows, fn)
}

export async function pickObserveTarget(args) {
  const prefetched = prefetchedWindowsStore.getStore()
  let allWindows
  if (Array.isArray(prefetched)) {
    allWindows = prefetched
    rememberWindows(allWindows)
  } else {
    const winList = await cuaCall('list_windows', { on_screen_only: true })
    allWindows = winList.windows || []
    rememberWindows(allWindows)
  }
  const rawWindows = allWindows
    .filter((w) => w.window_id && (w.title || w.app_name)
      && (!Array.isArray(prefetched) || w.is_on_screen !== false))
  const overlayWindows = rawWindows.filter(isAgentOverlayWindow)
  const windows = rawWindows.filter((w) => !isAgentOverlayWindow(w))
  const shellWindows = windows.filter(isShellSurfaceWindow)
  const autoWindows = windows.filter((w) => !isShellSurfaceWindow(w))
  const preferredWindows = autoWindows.length ? autoWindows : windows
  const frontWindow = preferredWindows.length ? [...preferredWindows].sort(rankWindows)[0] : null
  const wantId = args.window_id
  const want = args.window
  const hasWant = want !== undefined && want !== null && want !== ''

  // 显式指定 overlay 时给专门错误：这不是“没找到”，而是永远不该作为操作目标。
  const wantedOverlay = overlayWindows.find((w) => {
    if (wantId !== undefined && wantId !== null && wantId !== '') {
      return Number(w.window_id) === Number(wantId)
    }
    if (!hasWant) return false
    return String(w.pid) === String(want) || windowTextMatches(w, want)
  })
  if (wantedOverlay) {
    return {
      overlay: true,
      want: String(wantId ?? want),
      title: safeStr(wantedOverlay.title || '', 80),
    }
  }

  if (windows.length === 0) {
    return { none: true, onlyOverlay: overlayWindows.length > 0 }
  }

  const candidates = windows.slice(0, 8)
    .map((w) => `${isShellSurfaceWindow(w) ? '[shell] ' : ''}${safeStr(w.app_name || '?', 40)} · ${safeStr(w.title || '?', 60)} · pid=${w.pid} window_id=${w.window_id}`)
  const notFound = (raw, source) => ({ notFound: true, want: String(raw), source, candidates })

  if (wantId !== undefined && wantId !== null && wantId !== '') {
    const target = windows.find((w) => Number(w.window_id) === Number(wantId))
    return target ? { target, frontWindow, pickedFrontmost: false, matchCount: 1 } : notFound(wantId, 'window_id')
  }

  let target = null
  if (hasWant) {
    const wantStr = String(want)
    const byPid = windows.filter((w) => String(w.pid) === wantStr).sort(rankWindows)
    if (byPid.length) return { target: byPid[0], frontWindow, pickedFrontmost: false, matchCount: byPid.length }
    // title 精确/子串优先；应用名与中英别名作为 fallback，但 matchCount 用并集，
    // 这样“Notepad”同时命中标题和 app 时也会给出多窗口警告。
    const titleMatches = windows
      .filter((w) => normalizeWindowText(w.title).includes(normalizeWindowText(wantStr)))
      .sort(rankWindows)
    const aliasMatches = windows
      .filter((w) => !titleMatches.includes(w) && windowTextMatches(w, wantStr))
      .sort(rankWindows)
    const matches = [...titleMatches, ...aliasMatches]
    target = matches[0]
    if (!target) return notFound(wantStr, 'window')
    // 同标题/同应用多窗口（多个“另存为”对话框）不能静默只取最前。
    return { target, frontWindow, pickedFrontmost: false, matchCount: matches.length }
  }
  target = [...preferredWindows].sort(rankWindows)[0]
  return {
    target,
    frontWindow,
    pickedFrontmost: true,
    matchCount: 1,
    skippedShell: autoWindows.length ? shellWindows.length : 0,
    onlyShell: autoWindows.length === 0 && shellWindows.length > 0,
  }
}

