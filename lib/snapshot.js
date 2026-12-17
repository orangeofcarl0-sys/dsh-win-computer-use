/**
 * snapshot.js —— 观察快照缓存（per-Agent RuntimeState）。
 *
 * screen_observe 的结果有 TTL：过期后任何依赖编号/坐标的动作都会被拒绝，
 * 要求重新观察（对应项目书安全设计第 5 条"过期状态拒绝"）。
 * element_token 自带引擎侧 snapshot 校验，双重保险。
 * 快照同时记录 appName（区域限制）与元素 role/label（危险/敏感检测）。
 */
import { currentRuntime, currentGeneration } from './runtimeState.js'

function staleError(code, message, staleKind, extra = {}) {
  const err = new Error(message)
  err.code = code
  err.staleKind = staleKind
  Object.assign(err, extra)
  return err
}

/** 读取当前快照（可能为 null）。 */
export function getSnapshot() {
  return currentRuntime().snapshot
}

/**
 * 统一代次检查：快照必须属于当前会话代次；跨代（apply/stop/resume 后残留）清空并拒绝。
 */
export function assertSnapshotGeneration(snapshot = getSnapshot()) {
  if (!snapshot) return
  const gen = Number(snapshot.generation)
  if (Number.isFinite(gen) && gen !== currentGeneration()) {
    clearSnapshot()
    throw staleError('GENERATION_STALE',
      `[generation_stale] 观察快照属于旧会话代次（快照 ${gen}，当前 ${currentGeneration()}）：请重新 screen_observe 后再操作。`,
      'generation_stale', { requestGeneration: gen, currentGeneration: currentGeneration() })
  }
}

/**
 * 保存一次 screen_observe 的快照。
 * @param {object} s
 * @param {Map<number,{token:string,role?:string,label?:string}>} s.entries - 编号 → 元素信息
 */
export function setSnapshot(s) {
  currentRuntime().snapshot = s
}

/** 快照是否新鲜（在 TTL 内）。 */
export function isFresh(ttlMs) {
  const snapshot = getSnapshot()
  return Boolean(snapshot) && Date.now() - snapshot.at <= ttlMs
}

/** 清除快照（例如发生明显环境变化后）。 */
export function clearSnapshot() {
  currentRuntime().snapshot = null
}

/** 当前快照的窗口截图尺寸（relative 坐标的换算基准）。 */
export function relativeFrame(snap) {
  const width = Number(snap?.screenshotWidth) || Number(snap?.screenOrigin?.width)
  const height = Number(snap?.screenshotHeight) || Number(snap?.screenOrigin?.height)
  if (!(width > 0) || !(height > 0)) {
    throw new Error('[relative_coordinate_unavailable] 当前快照缺少窗口截图尺寸，无法换算 relative 坐标；请重新 screen_observe（不要用 query 只读视图）或改用像素坐标。')
  }
  return { width, height }
}

/** 0–999 千分比 → 窗口截图像素（clamp 到窗口内）。 */
export function relativeToPixels(value, total, label = 'relative') {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0 || n > 999) {
    throw new Error(`[relative_coordinate_invalid] ${label} 必须是 0–999 的整数。`)
  }
  const t = Number(total)
  if (!(t > 0)) {
    throw new Error('[relative_coordinate_unavailable] 当前快照缺少窗口截图尺寸，无法换算 relative 坐标；请重新 screen_observe 或改用像素坐标。')
  }
  return Math.min(t - 1, Math.max(0, Math.round((n / 1000) * t)))
}

/**
 * 校验并取回编号对应的元素信息。
 * @param {number} index - screen_observe 输出的编号（= element_index）
 * @param {number} ttlMs - 快照 TTL
 * @returns {{pid:number, token:string, windowId:number, role?:string, label?:string}}
 * @throws 快照缺失 / 过期 / 编号不存在时抛出带指引的错误（[snapshot_missing]/[snapshot_expired]/[index_out_of_range]）
 */
export function resolveToken(index, ttlMs) {
  const snapshot = getSnapshot()
  if (!snapshot) {
    throw staleError('SNAPSHOT_MISSING', '[snapshot_missing] 没有可用的观察快照：请先调用 screen_observe 再执行动作。', 'snapshot_missing')
  }
  assertSnapshotGeneration(snapshot)
  if (!isFresh(ttlMs)) {
    const expired = snapshot
    clearSnapshot()
    throw staleError('SNAPSHOT_EXPIRED', `[snapshot_expired] 观察快照已过期（超过 ${Math.round(ttlMs / 1000)} 秒，快照 ${expired.snapshotId ?? '未知'}）：界面可能已变化，请重新调用 screen_observe。`, 'snapshot_expired')
  }
  if (snapshot.backend === 'native-dialog') {
    throw new Error('[native_dialog_unsupported] 当前快照是原生 Win32 对话框：只支持 computer_click(element=编号) 点击标准按钮；键盘/输入/滚动请重新观察普通窗口或走 UIA 路径。')
  }
  const entry = snapshot.entries?.get(index)
  if (!entry || !entry.token) {
    throw new Error(`[index_out_of_range] 编号 [${index}] 不在当前快照中：请重新调用 screen_observe 获取最新编号。`)
  }
  if (snapshot.tokensStale) {
    throw staleError('SNAPSHOT_STALE_TOKENS', '[snapshot_stale_tokens] 上一次像素动作重建了驱动截图上下文，快照里的 element_token 已失效：请重新 screen_observe 后再用编号动作；纯坐标动作仍可继续。', 'snapshot_stale_tokens')
  }
  return {
    pid: snapshot.pid,
    token: entry.token,
    windowId: snapshot.windowId,
    role: entry.role,
    label: entry.label,
  }
}

/**
 * 取回快照的窗口定位信息（坐标模式使用 window-local 像素）。
 */
export function resolveWindow(ttlMs) {
  const snapshot = getSnapshot()
  if (!snapshot) {
    throw staleError('SNAPSHOT_MISSING', '[snapshot_missing] 没有可用的观察快照：请先调用 screen_observe 再执行动作。', 'snapshot_missing')
  }
  assertSnapshotGeneration(snapshot)
  if (!isFresh(ttlMs)) {
    const expired = snapshot
    clearSnapshot()
    throw staleError('SNAPSHOT_EXPIRED', `[snapshot_expired] 观察快照已过期（超过 ${Math.round(ttlMs / 1000)} 秒，快照 ${expired.snapshotId ?? '未知'}）：界面可能已变化，请重新调用 screen_observe。`, 'snapshot_expired')
  }
  if (snapshot.backend === 'native-dialog') {
    throw new Error('[native_dialog_unsupported] 当前快照是原生 Win32 对话框：只支持 computer_click(element=编号)；坐标点击/键盘/滚动/拖拽请重新观察普通窗口或走 UIA 路径。')
  }
  return { pid: snapshot.pid, windowId: snapshot.windowId }
}

/**
 * 显式证据基线校验（PLAN-snapshot-freshness §3.4）：动作携带的 snapshot_id 必须与
 * 当前快照一致。无快照时不在此报错（交给 resolveToken/resolveWindow 报 missing）。
 * @throws [snapshot_mismatch]
 */
export function validateSnapshotId(id) {
  if (id === undefined || id === null || id === '') return
  const snapshot = getSnapshot()
  if (!snapshot) return
  assertSnapshotGeneration(snapshot)
  if (snapshot.snapshotId !== String(id)) {
    const label = ([snapshot.appName, snapshot.title].filter(Boolean).join(' · ') || '?').replace(/\s+/g, ' ').slice(0, 80)
    throw staleError('SNAPSHOT_MISMATCH', `[snapshot_mismatch] 你引用的快照 ${id} 不存在或已被新观察取代（当前 ${snapshot.snapshotId ?? '无'}：${label} pid=${snapshot.pid} window_id=${snapshot.windowId}）：请以最新 screen_observe 为准。`, 'snapshot_mismatch')
  }
}

/** 标记本快照已被一次动作消费（投递即消费；refused 不算——动作未生效）。 */
export function markConsumed(tool) {
  const snapshot = getSnapshot()
  if (snapshot) snapshot.consumedBy = { tool, at: Date.now() }
}

/** 标记快照状态可疑（上一次动作不可验证：界面状态不确定，含外部干预可能）。 */
export function markSuspect(tool) {
  const snapshot = getSnapshot()
  if (snapshot) snapshot.suspect = { tool, at: Date.now() }
}

/**
 * 标记快照里的 element_token 已失效（像素动作前的截图预取会替换驱动 index map）。
 * 坐标动作不依赖 token，仍可继续；编号动作必须重新观察。
 */
export function markTokensStale() {
  const snapshot = getSnapshot()
  if (snapshot) snapshot.tokensStale = true
}

/**
 * 记录同一窗口的新截图尺寸（PTC screenshot / capture-only 读取后）。
 * 不改变 token；仅让 relative 坐标与坐标空间声明使用最新截图基准。
 */
export function noteScreenshotSize(pid, windowId, width, height) {
  const snapshot = getSnapshot()
  if (!snapshot) return
  if (Number(snapshot.pid) !== Number(pid) || Number(snapshot.windowId) !== Number(windowId)) return
  const w = Number(width)
  const h = Number(height)
  if (!(w > 0) || !(h > 0)) return
  snapshot.screenshotWidth = w
  snapshot.screenshotHeight = h
  if (snapshot.screenOrigin) snapshot.coordinateSpace = 'window-screenshot-px'
}

/**
 * 输入未确认状态：与快照分离，刷新/清空快照不会丢掉它。
 * 只在“输入回读不一致/无法回读”时设置；保存意图动作被 guard 拦截。
 * TTL 10 分钟，避免用户手动修好后永久卡住；apply/stop/resume 会重置。
 */
const INPUT_GUARD_TTL_MS = 10 * 60 * 1000
const INPUT_GUARD_MAX = 8
const guardKey = (pid, windowId) => `${Number(pid)}:${Number(windowId)}`
const inputGuards = () => currentRuntime().inputGuards

export function markInputUnconfirmed({ pid, windowId, tool = '', reason = '', requestedLen = null, actualLen = null } = {}) {
  const p = Number(pid)
  const w = Number(windowId)
  if (!Number.isFinite(p) || !Number.isFinite(w)) return
  const guards = inputGuards()
  guards.set(guardKey(p, w), {
    pid: p, windowId: w, tool: String(tool || ''), reason: String(reason || ''),
    requestedLen, actualLen, at: Date.now(),
  })
  if (guards.size > INPUT_GUARD_MAX) guards.delete(guards.keys().next().value)
}

export function getInputUnconfirmed(pid, windowId) {
  const guards = inputGuards()
  const key = guardKey(pid, windowId)
  const g = guards.get(key)
  if (!g) return null
  if (Date.now() - g.at > INPUT_GUARD_TTL_MS) {
    guards.delete(key)
    return null
  }
  return g
}

export function clearInputUnconfirmed(pid, windowId) {
  const guards = inputGuards()
  if (pid === undefined || pid === null) { guards.clear(); return }
  if (windowId === undefined || windowId === null) {
    const prefix = `${Number(pid)}:`
    for (const k of [...guards.keys()]) if (k.startsWith(prefix)) guards.delete(k)
    return
  }
  guards.delete(guardKey(pid, windowId))
}

export function resetInputGuard() { inputGuards().clear() }

/** 是否已被动作消费过（enforce 档判定用）。 */
export function isConsumed() {
  return Boolean(getSnapshot()?.consumedBy)
}

/** 当前快照的新鲜度问题描述（空数组 = 干净）。 */
export function freshnessIssueParts() {
  const snapshot = getSnapshot()
  if (!snapshot) return []
  const parts = []
  if (snapshot.suspect) parts.push(`上一次 ${snapshot.suspect.tool} 不可验证，界面当前状态不确定（含真人或其它程序干预的可能）`)
  if (snapshot.consumedBy) parts.push(`上一次动作（${snapshot.consumedBy.tool}）已基于此快照执行，界面可能已变化`)
  return parts
}

/**
 * 快照新鲜度闸门（PLAN-snapshot-freshness §3.2/3.3）。
 * @param {{supersession?:string}} cfg - off/note/enforce
 * @returns {{note:string}} note 档返回一致性注记（空串 = 干净）；enforce 档对"已消费"直接抛 [snapshot_consumed]
 */
export function freshnessGate(cfg) {
  const snapshot = getSnapshot()
  const mode = cfg?.supersession ?? 'note'
  if (!snapshot) return { note: '' }
  assertSnapshotGeneration(snapshot)
  if (mode === 'off') return { note: '' }
  if (mode === 'enforce' && snapshot.consumedBy) {
    throw staleError('SNAPSHOT_CONSUMED', `[snapshot_consumed] 此快照已被上一次动作（${snapshot.consumedBy.tool}）消费：界面可能已变化。请 screen_observe 获取新快照后再操作。`, 'snapshot_consumed')
  }
  const parts = freshnessIssueParts()
  if (parts.length === 0) return { note: '' }
  return { note: `（快照一致性提示：${parts.join('；')}）。若你确认界面未变可继续；建议以 screen_observe 复核后再做依赖前一步结果的连续操作。）` }
}
