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

export const DEFAULT_USER_ACTIVE_MS = 600
export const AUTO_ESCALATION_IDLE_MS = 5000
export const OWN_INPUT_TOLERANCE_MS = 50
export const OWN_INPUT_WINDOW_MS = 60000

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

/** 最近一次输入时间是否落在本进程自有注入窗口内。 */
export function isOwnInputAt(lastInputAt, { own = ownInjections, now = Date.now(), toleranceMs = OWN_INPUT_TOLERANCE_MS } = {}) {
  if (!Number.isFinite(lastInputAt)) return false
  return isOwnInputRange(lastInputAt, lastInputAt, { own, now, toleranceMs })
}

/** 最近一次输入时间可能落在一个区间内（helper 读取到响应的时钟不确定度）时与自有窗口求交。 */
export function isOwnInputRange(earliest, latest, { own = ownInjections, now = Date.now(), toleranceMs = OWN_INPUT_TOLERANCE_MS } = {}) {
  const lo = Number(earliest)
  const hi = Number(latest)
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return false
  return own.some((e) => {
    const start = Number(e.start)
    const end = e.end === null ? Math.max(start, now) : Number(e.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return false
    // 可能的输入时间区间 [lo, hi] 与扩展后的自有窗口相交即视为自有输入。
    return hi >= start - toleranceMs && lo <= end + 5
  })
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
  const lastInputAt = latestInputAt
  const ownInput = isOwnInputRange(earliestInputAt, latestInputAt, { own, now })
  const externalIdleMs = ownInput ? Number.POSITIVE_INFINITY : idle
  const userActive = !ownInput && idle < userActiveMs
  return {
    ok: true,
    secureDesktop,
    inputDesktop,
    foregroundHwnd: toHwnd(raw.foregroundHwnd),
    foregroundPid: Number.isFinite(Number(raw.foregroundPid)) ? Number(raw.foregroundPid) : null,
    inputIdleMs: idle,
    externalIdleMs,
    ownInput,
    userActive,
    userActiveMs,
    lastInputAt,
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
  const activeMs = activity.userActiveMs !== undefined ? activity.userActiveMs : threshold
  const target = targetHwnd !== null && targetHwnd !== undefined && Number.isFinite(Number(targetHwnd))
    ? Number(targetHwnd)
    : null
  const sameTargetForeground = target !== null && target !== 0 && activity.foregroundHwnd === target
  if (mode === 'auto-escalation') {
    if (activity.userActive) {
      return {
        ok: false,
        code: 'USER_ACTIVE',
        detail: `用户正在使用键盘/鼠标（最近输入 ${activity.inputIdleMs}ms < ${activeMs}ms）；自动前台升级已让出，未发送`,
      }
    }
    if (sameTargetForeground) return { ok: true }
    const idleForUpgrade = activity.ownInput === true || activity.externalIdleMs === Number.POSITIVE_INFINITY
      ? Number.POSITIVE_INFINITY
      : (Number.isFinite(activity.externalIdleMs) ? activity.externalIdleMs : 0)
    const awayThreshold = Number.isFinite(Number(autoEscalationIdleMs)) ? Math.max(0, Number(autoEscalationIdleMs)) : AUTO_ESCALATION_IDLE_MS
    if (idleForUpgrade >= awayThreshold) return { ok: true }
    return {
      ok: false,
      code: 'FOREGROUND_CONTENDED',
      detail: `目标窗口不在前台，且用户最近 ${idleForUpgrade}ms 内有活动（< ${awayThreshold}ms）；自动前台升级会让出以避免抢焦点，未发送`,
    }
  }
  if (activity.userActive) {
    return {
      ok: false,
      code: 'USER_ACTIVE',
      detail: `用户正在使用键盘/鼠标（最近输入 ${activity.inputIdleMs}ms < ${activeMs}ms）；已让出，未发送`,
    }
  }
  return { ok: true }
}

/** 给动作 value 附加争用/抢占标量（symbol 属性，不污染 JSON 载荷）。 */
export function attachContention(value, info) {
  if (!value || typeof value !== 'object' || !info || typeof info !== 'object') return value
  const keys = ['userPreempted', 'foregroundBefore', 'foregroundAfter', 'foregroundPreempted',
    'realPointerMoved', 'userActive', 'leaseWaitMs', 'leaseConflict']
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
