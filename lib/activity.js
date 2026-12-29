/**
 * activity.js —— 输入所有权活动判定（纯函数）与自有注入账本（无 I/O）。
 *
 * 设计边界：
 *  - 用户优先：真实输入/前台动作前只读桌面活动；外部键鼠仍活跃、安全桌面或
 *    活动不可信时保守拒绝（not_sent），由调用方重新观察，不自动重试。
 *  - 自有注入账本：本进程刚通过 driver 前台/私有拖拽/B1–B3 注入的输入会刷新
 *    系统最后输入时间；按时间窗口扣除自己的注入，避免连续动作把自己误判成用户。
 *    只存时间标量，不保存按键内容。
 *  - 非安全边界：GetLastInputInfo 只表示最近一次输入时间，不能证明用户“不在
 *    手势中”；前台 CAS 与发送前复查仍必须存在。
 */

export const DEFAULT_USER_ACTIVE_MS = 1000
// 同窗自动升级更保守：用户在目标窗口阅读/换手停顿更久也不插入。
export const AUTO_SAME_FOREGROUND_ACTIVE_MS = 1500
// 长手势（private-drag 等）在注入前/恢复前使用更长安静阈值。
export const LONG_GESTURE_ACTIVE_MS = 1500
// 发送边界/长手势双采样稳定窗口：两次只读探针确认无新输入且前台未变化。
export const ACTIVITY_SETTLE_MS = 120
export const ACTIVITY_SETTLE_TOLERANCE_MS = 80
// 保留导出以兼容旧调用方；自动升级已改为目标不在前台一律让出，不再使用空闲时长阈值。
export const AUTO_ESCALATION_IDLE_MS = 5000
export const OWN_INPUT_TOLERANCE_MS = 50
export const OWN_INPUT_WINDOW_MS = 60000
// 超过该时长的自有注入窗口内部可能夹带用户输入，无法仅凭 GetLastInputInfo 证明归属；
// 该窗口内最后一次输入按 ambiguous/保守处理（动作结束后需重新确认外部安静）。
export const OWN_LONG_WINDOW_MS = 1500

/** 回执隐藏元数据符号：附加到动作 value，由 settleAction 投影到 ACTION_META。 */
export const CONTENTION_META = Symbol.for('dsh.computerUse.contention')

let ownInjections = []
let ownSeq = 0

function pruneOwn(now) {
  ownInjections = ownInjections.filter((e) => e.end === null || now - e.end <= OWN_INPUT_WINDOW_MS)
}

/** 仅测试/生命周期清理：清空自有注入账本。 */
export function resetOwnInjections() {
  ownInjections = []
  ownSeq = 0
}

/** 记录本进程即将发送系统输入（开始时刻）。 */
export function beginOwnInjection(now = Date.now()) {
  const ev = { id: ++ownSeq, start: Number.isFinite(Number(now)) ? Number(now) : Date.now(), end: null }
  ownInjections.push(ev)
  pruneOwn(ev.start)
  return ev
}

/** 记录本进程输入调用结束（含失败/超时：保守覆盖整个调用窗口）。 */
export function endOwnInjection(ev, now = Date.now()) {
  if (!ev) return
  ev.end = Number.isFinite(Number(now)) ? Number(now) : Date.now()
  pruneOwn(ev.end)
}

/** 包裹一次可能注入系统输入的调用，自动登记自有注入窗口。 */
export async function withOwnInjection(fn, { now = Date.now } = {}) {
  const ev = beginOwnInjection(now())
  try {
    return await fn()
  } finally {
    endOwnInjection(ev, now())
  }
}

export function ownInjectionsSnapshot() {
  return ownInjections.map((e) => ({ ...e }))
}

/**
 * 精确归因：lastInputAt 必须落在自有注入窗口内，且窗口本身足够短能证明不是长手势内的用户输入。
 * 返回 {own, ambiguous, window}。
 */
function attributeExactOwn(lastInputAt, { own = ownInjections, now = Date.now(), toleranceMs = OWN_INPUT_TOLERANCE_MS } = {}) {
  if (!Number.isFinite(lastInputAt)) return { own: false, ambiguous: false, window: null }
  for (const e of own) {
    const start = Number(e.start)
    const end = e.end === null ? Math.max(start, now) : Number(e.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    const lo = start - toleranceMs
    const hi = end + 5
    if (lastInputAt >= lo && lastInputAt <= hi) {
      const duration = Math.max(0, end - start)
      if (duration > OWN_LONG_WINDOW_MS) {
        return { own: false, ambiguous: true, window: { start, end, duration } }
      }
      return { own: true, ambiguous: false, window: { start, end, duration } }
    }
  }
  return { own: false, ambiguous: false, window: null }
}

/**
 * 兼容无 capturedAtUtc 的旧响应：只有整个可能区间都被一个短自有窗口覆盖才算 own；
 * 区间与自有窗口相交但无法完全覆盖时标 ambiguous，由调用方按外部活跃/fail-closed 处理。
 */
function attributeRangeOwn(earliest, latest, { own = ownInjections, now = Date.now(), toleranceMs = OWN_INPUT_TOLERANCE_MS } = {}) {
  const lo = Number(earliest)
  const hi = Number(latest)
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { own: false, ambiguous: false, window: null }
  let touched = false
  for (const e of own) {
    const start = Number(e.start)
    const end = e.end === null ? Math.max(start, now) : Number(e.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    const wlo = start - toleranceMs
    const whi = end + 5
    const intersects = hi >= wlo && lo <= whi
    if (!intersects) continue
    touched = true
    if (lo >= wlo && hi <= whi && (end - start) <= OWN_LONG_WINDOW_MS) {
      return { own: true, ambiguous: false, window: { start, end, duration: end - start } }
    }
  }
  return { own: false, ambiguous: touched, window: null }
}

/** 最近一次输入时间是否落在本进程自有注入窗口内（精确时间点）。 */
export function isOwnInputAt(lastInputAt, opts = {}) {
  return attributeExactOwn(Number(lastInputAt), opts).own
}

/** 可能区间是否可归因为自有输入（要求完整包含）；仅用于旧响应/兼容调用。 */
export function isOwnInputRange(earliest, latest, opts = {}) {
  return attributeRangeOwn(earliest, latest, opts).own
}

function toHwnd(v) {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null
}

/**
 * 把 helper 的 activity/probe 原始响应归一为活动快照。
 * 失败/未知一律返回 { ok:false, code }（调用方对真实输入 fail-closed）。
 * probeStartedAt：发出只读探针请求的时刻（与 now 构成 helper 实际读取时刻的区间，
 * 用来消除 sidecar 响应延迟造成的 lastInputAt 偏移）。
 */
export function classifyActivity(raw, {
  now = Date.now(), probeStartedAt = undefined, userActiveMs = DEFAULT_USER_ACTIVE_MS, own = ownInjections,
} = {}) {
  if (!raw || typeof raw !== 'object' || raw.ok !== true) {
    return {
      ok: false,
      code: String(raw?.code || 'ACTIVITY_UNAVAILABLE'),
      error: String(raw?.error || 'activity probe failed').slice(0, 200),
      userActiveMs,
    }
  }
  const idleRaw = Number(raw.inputIdleMs)
  if (raw.inputIdleValid === false || !Number.isFinite(idleRaw) || idleRaw < 0) {
    return {
      ok: false,
      code: 'ACTIVITY_IDLE_UNKNOWN',
      error: 'input idle unavailable/non-monotonic tick',
      userActiveMs,
    }
  }
  const idle = Math.round(idleRaw)
  const inputDesktop = String(raw.inputDesktop || '')
  // 安全桌面（UAC/锁屏/切换桌面）既可能显式返回 secureDesktop=true，也可能是非 Default 输入桌面。
  const secureDesktop = raw.secureDesktop === true
    || (inputDesktop.length > 0 && !/^default$/i.test(inputDesktop))
  const started = Number.isFinite(Number(probeStartedAt)) ? Number(probeStartedAt) : now
  const earliestInputAt = Math.min(started, now) - idle
  const latestInputAt = Math.max(started, now) - idle
  const capturedMs = raw.capturedAtUtc !== undefined ? Date.parse(String(raw.capturedAtUtc)) : NaN
  const preciseClock = Number.isFinite(capturedMs) && Math.abs(capturedMs - now) <= 5 * 60 * 1000
  const lastInputAt = preciseClock ? capturedMs - idle : latestInputAt
  const attribution = preciseClock
    ? attributeExactOwn(lastInputAt, { own, now })
    : attributeRangeOwn(earliestInputAt, latestInputAt, { own, now })
  const ownInput = attribution.own
  const ownAmbiguous = attribution.ambiguous
  const externalIdleMs = ownInput ? Number.POSITIVE_INFINITY : idle
  // 归属不明确时绝不因“可能是自己”放行：idle<阈值仍按用户活跃拒绝。
  const userActive = !ownInput && idle < userActiveMs
  // 输入分类：只有 helper 显式提供 inputKind + 各类 age 时才允许把“仅鼠标移动”降级；
  // 旧响应/缺少字段一律按 deliberate（fail-closed）处理。
  const hasKind = raw.inputKind !== undefined
  const inputKind = hasKind ? String(raw.inputKind || 'unknown') : 'unknown'
  const parseAge = (v) => {
    const n = Number(v)
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : -1
  }
  const lastMoveAgeMs = parseAge(raw.lastMoveAgeMs)
  const lastButtonAgeMs = parseAge(raw.lastButtonAgeMs)
  const lastKeyAgeMs = parseAge(raw.lastKeyAgeMs)
  const ageWithin = (age) => age >= 0 && age < Number(userActiveMs)
  const buttonRecent = ageWithin(lastButtonAgeMs)
  const keyRecent = ageWithin(lastKeyAgeMs)
  const moveRecent = ageWithin(lastMoveAgeMs)
  let deliberateActive = false
  let passiveMoveOnly = false
  if (userActive) {
    if (hasKind && inputKind === 'move' && moveRecent && !buttonRecent && !keyRecent) {
      passiveMoveOnly = true
    } else {
      deliberateActive = true
    }
  }
  return {
    ok: true,
    secureDesktop,
    inputDesktop,
    foregroundHwnd: toHwnd(raw.foregroundHwnd),
    foregroundPid: Number.isFinite(Number(raw.foregroundPid)) ? Number(raw.foregroundPid) : null,
    inputIdleMs: idle,
    externalIdleMs,
    ownInput,
    ownAmbiguous,
    clock: preciseClock ? 'captured' : 'interval',
    lastInputAt,
    capturedTickMs: Number.isFinite(Number(raw.capturedTickMs)) ? Number(raw.capturedTickMs) >>> 0 : null,
    lastInputTickMs: Number.isFinite(Number(raw.lastInputTickMs)) && Number(raw.lastInputTickMs) >= 0
      ? Number(raw.lastInputTickMs) >>> 0
      : null,
    inputKind,
    lastMoveAgeMs,
    lastButtonAgeMs,
    lastKeyAgeMs,
    deliberateActive,
    passiveMoveOnly,
    userActive,
    userActiveMs,
    cursor: raw.cursor && typeof raw.cursor === 'object'
      ? { x: Number(raw.cursor.x), y: Number(raw.cursor.y) }
      : null,
  }
}

/**
 * 前台/真实输入准入判定。
 * @param {object} activity classifyActivity 结果
 * @param {object} opts { targetHwnd, mode:'explicit'|'auto-escalation', userActiveMs, autoEscalationIdleMs }
 * @returns {{ok:true}|{ok:false,code:string,detail:string}}
 */
export function decideForegroundGate(activity, {
  targetHwnd = null,
  mode = 'explicit',
  userActiveMs = DEFAULT_USER_ACTIVE_MS,
  autoEscalationIdleMs = AUTO_ESCALATION_IDLE_MS,
  allowPassiveMove = true,
} = {}) {
  if (!activity || activity.ok !== true) {
    return {
      ok: false,
      code: activity?.code || 'ACTIVITY_UNAVAILABLE',
      detail: `无法确认桌面输入活动（${activity?.error || activity?.code || 'probe unavailable'}）；已保守拒绝真实输入/前台操作`,
    }
  }
  if (activity.secureDesktop) {
    return {
      ok: false,
      code: 'SECURE_DESKTOP',
      detail: '当前不在 Default 输入桌面（安全桌面/UAC/锁屏）；已拒绝真实输入/前台操作',
    }
  }
  const threshold = Number.isFinite(Number(userActiveMs)) ? Math.max(0, Number(userActiveMs)) : DEFAULT_USER_ACTIVE_MS
  const activeMs = mode === 'auto-escalation'
    ? Math.max(threshold, AUTO_SAME_FOREGROUND_ACTIVE_MS, Number(activity.userActiveMs) || 0)
    : threshold
  const idleValue = Number(activity.inputIdleMs)
  const idleActive = activity.ownInput !== true && Number.isFinite(idleValue) && idleValue < activeMs
  const passiveAllowed = allowPassiveMove === true && activity.passiveMoveOnly === true && activity.deliberateActive !== true
  const activeNow = !passiveAllowed && (activity.userActive === true || activity.deliberateActive === true || idleActive)
  const target = targetHwnd !== null && targetHwnd !== undefined && Number.isFinite(Number(targetHwnd))
    ? Number(targetHwnd)
    : null
  const sameTargetForeground = target !== null && target !== 0 && activity.foregroundHwnd === target
  if (mode === 'auto-escalation') {
    if (activeNow) {
      return {
        ok: false,
        code: 'USER_ACTIVE',
        detail: `用户正在使用键盘/鼠标（最近输入 ${activity.inputIdleMs}ms < ${activeMs}ms）；自动前台升级已让出，未发送`,
      }
    }
    if (sameTargetForeground) return { ok: true }
    // 用户优先：目标不在前台时，自动 L2/L3 升级不再根据空闲时长抢占用户当前前台窗口；
    // 只有目标已在前台（或调用方显式 computer_activate/foreground=true）才允许真实输入。
    const idleForUpgrade = activity.ownInput === true
      ? (Number.isFinite(Number(activity.inputIdleMs)) ? Number(activity.inputIdleMs) : 0)
      : (Number.isFinite(activity.externalIdleMs) ? activity.externalIdleMs : (Number.isFinite(Number(activity.inputIdleMs)) ? Number(activity.inputIdleMs) : 0))
    return {
      ok: false,
      code: 'FOREGROUND_CONTENDED',
      detail: `目标窗口不在前台（最近输入 ${idleForUpgrade}ms）；自动前台升级不会抢占用户当前前台窗口以免打断用户，未发送；如确需切换请显式 computer_activate 后重试`,
    }
  }
  if (activeNow) {
    return {
      ok: false,
      code: 'USER_ACTIVE',
      detail: `用户正在使用键盘/鼠标（最近输入 ${activity.inputIdleMs}ms < ${activeMs}ms）；已让出，未发送`,
    }
  }
  return { ok: true }
}

/** 前台抢占策略配置（opt-in；默认 stealth = 当前让出优先行为）。 */
export const PREEMPTION_POLICIES = Object.freeze(['stealth', 'decisive', 'takeover'])

/** 归一化抢占策略值；未知/缺省回退 stealth，保持旧行为。 */
export function normalizePreemptionPolicy(value) {
  const v = String(value || '').trim().toLowerCase()
  return PREEMPTION_POLICIES.includes(v) ? v : 'stealth'
}

/**
 * 抢占策略参数（纯函数，供 inputGap / foreground / cua 共用）：
 *  - stealth：当前让出优先；自适应等待安静（最长约 1.4–1.9s），用户活跃则 USER_ACTIVE，
 *             恢复原前台时若用户活跃则让出（不抢回）。任务可能延长，但不阻断用户输入。
 *  - decisive：尽量干脆；等待很短（120ms）后即使仍检测到用户活跃也直接前置接管并执行一次，
 *             动作后只要前台仍是代理目标就把原前台 CAS 还原（即使期间检测到用户输入）；
 *             若用户切到别的窗口则不抢回；用户输入与动作时间重叠时把结果降为 unverifiable/suspect。
 *  - takeover：直接前面接管；不等待用户安静，先启用短时输入隔离（仅让注入输入通过、保留
 *             Windows 安全注意键 Ctrl+Alt+Del），再前置→动作→CAS 恢复→解除隔离；隔离不可用时
 *             明确降级为 decisive 并在回执注记（不谎称已阻断用户输入）。
 */
export function preemptionPolicyProfile(value) {
  const policy = normalizePreemptionPolicy(value)
  if (policy === 'decisive') {
    return {
      policy, waitMs: 120, allowWhileUserActive: true, allowPassiveMove: true,
      ignoreUserActiveMid: true, restoreOnUserActive: true, takeover: false,
      interferenceCheck: true, preSendWaitMs: 0, preSendSettleMs: 0,
    }
  }
  if (policy === 'takeover') {
    return {
      policy, waitMs: 0, allowWhileUserActive: true, allowPassiveMove: true,
      ignoreUserActiveMid: true, restoreOnUserActive: true, takeover: true,
      interferenceCheck: true, preSendWaitMs: 0, preSendSettleMs: 0,
    }
  }
  return {
    policy: 'stealth', waitMs: undefined, allowWhileUserActive: false, allowPassiveMove: true,
    ignoreUserActiveMid: false, restoreOnUserActive: false, takeover: false,
    interferenceCheck: false, preSendWaitMs: undefined, preSendSettleMs: ACTIVITY_SETTLE_MS,
  }
}

/**
 * 用户真实输入是否与本次前台动作窗口重叠（用于 decisive 未阻断场景的结果诚实性）：
 * 自有注入（ownInput）不算；passiveMoveOnly 不算（仅键入/点击等 deliberate）。
 * @param {object} activity classifyActivity 结果
 * @param {number} startedAt 本次抢占/动作开始时刻（ms）
 */
export function inputOverlappedAction(activity, startedAt, { toleranceMs = 60 } = {}) {
  if (!activity || activity.ok !== true) return false
  if (activity.secureDesktop) return false
  if (activity.ownInput === true) return false
  const last = Number(activity.lastInputAt)
  const start = Number(startedAt)
  if (!Number.isFinite(last) || !Number.isFinite(start)) return false
  if (last < start - toleranceMs) return false
  if (activity.deliberateActive === true) return true
  // lastInputAt 在动作窗口内但 idle 阈值外（动作耗时较长）也可能是重叠输入；排除纯鼠标移动。
  if (activity.passiveMoveOnly === true) return false
  return activity.userActive === true || activity.inputKind === 'key' || activity.inputKind === 'button'
}

/** 调用方用于判断“是否应因外部用户输入让出”；仅鼠标移动静默时可放行。 */
export function activityBlocksUser(activity, { allowPassiveMove = true } = {}) {
  if (!activity || activity.ok !== true) return true
  if (activity.secureDesktop === true) return true
  if (allowPassiveMove && activity.passiveMoveOnly === true && activity.deliberateActive !== true) return false
  return activity.userActive === true || activity.deliberateActive === true
}

/** 给动作 value 附加争用/抢占标量（symbol 属性，不污染 JSON 载荷）。 */
export function attachContention(value, info) {
  if (!value || typeof value !== 'object' || !info || typeof info !== 'object') return value
  const keys = ['userPreempted', 'foregroundBefore', 'foregroundAfter', 'foregroundPreempted',
    'realPointerMoved', 'userActive', 'leaseWaitMs', 'leaseConflict', 'userInterference']
  const clean = {}
  for (const k of keys) if (info[k] !== undefined) clean[k] = info[k]
  if (Object.keys(clean).length === 0) return value
  try {
    const prev = value[CONTENTION_META] && typeof value[CONTENTION_META] === 'object' ? value[CONTENTION_META] : {}
    Object.defineProperty(value, CONTENTION_META, {
      value: { ...prev, ...clean },
      enumerable: false,
      configurable: true,
      writable: true,
    })
  } catch { /* 冻结值忽略 */ }
  return value
}

export function contentionOf(value) {
  if (!value || typeof value !== 'object') return null
  const c = value[CONTENTION_META]
  return c && typeof c === 'object' ? c : null
}
