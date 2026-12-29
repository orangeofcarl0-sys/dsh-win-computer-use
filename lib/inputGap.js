/**
 * inputGap.js —— 输入空隙门禁（inputGapMs，opt-in）+ 默认用户活动准入。
 *
 * 两层：
 *  1. inputGapMs（默认 0=off）：动作入口前等待用户停止键鼠；>0 时复用
 *     backgroundInput 的 GetLastInputInfo 预检（USER_ACTIVE 拒绝）。
 *  2. 默认活动准入（无新配置键）：真实输入/前台/激活/移窗路径前读取桌面活动
 *     （helper 只读 activity 命令，不占 driver 串行队列；自有注入账本扣除本进程
 *     刚发送的输入）。外部键鼠仍活跃、安全桌面或活动不可信时保守拒绝（not_sent）；
 *     自动 L2/L3 升级只在目标已在前台且无外部活跃输入时放行，目标不在前台
 *     一律 FOREGROUND_CONTENDED（不按空闲时长抢占用户前台）。
 *
 * 明确边界：GetLastInputInfo 不是安全边界，无法判断用户是否正在手势中；
 * 前台恢复 CAS 与发送前复查是配套防线。
 */
import * as backgroundInput from './backgroundInput.js'
import {
  decideForegroundGate, DEFAULT_USER_ACTIVE_MS,
  AUTO_SAME_FOREGROUND_ACTIVE_MS, ACTIVITY_SETTLE_TOLERANCE_MS,
} from './activity.js'

const waitForInputGap = backgroundInput.waitForInputGap
const probeDesktopActivity = backgroundInput.probeDesktopActivity

let activityProbeOverride = null

/** 测试注入只读活动探针；传 null 恢复真实探针。 */
export function __setActivityProbeForTests(fn) {
  activityProbeOverride = typeof fn === 'function' ? fn : null
}

/** 该动作是否可能在本次投递中走前台/系统输入（用于决定是否检查输入空隙）。 */
export function needsInputGap(cfg, explicitForeground = false) {
  if (!(Number(cfg?.inputGapMs) > 0)) return false
  if (explicitForeground === true) return true
  const mode = cfg?.deliveryMode || 'auto'
  return mode !== 'background'
}

/**
 * 前台/系统输入前等待用户停止键鼠输入；返回 null 表示放行，否则返回拒绝回执。
 * @returns {Promise<{ok:false,result:string}|null>}
 */
export async function inputGapGate(cfg, target, label) {
  if (!(Number(cfg?.inputGapMs) > 0)) return null
  const gate = await waitForInputGap(cfg, target)
  if (gate.ok) return null
  const code = gate.code || 'USER_ACTIVE'
  const detail = code === 'ACTIVITY_UNAVAILABLE'
    ? `无法确认桌面输入活动（${gate.error || 'probe unavailable'}）`
    : (gate.idleMs >= 0 && gate.gapMs > 0
      ? `最近键鼠输入 ${gate.idleMs}ms < 要求 ${gate.gapMs}ms`
      : '最近键鼠输入仍活跃')
  return {
    ok: false,
    result: `✗ [${code}] ${detail}；本次未发送${label}。`
      + '请先停止键鼠或等待用户；不要连续重试。',
  }
}

/** 只读桌面活动探针（测试可注入 override 或显式 probe）。失败返回结构化 ok:false。 */
export async function probeUserActivity({ probe = undefined, timeoutMs = 1500, now = Date.now, userActiveMs } = {}) {
  const fn = typeof probe === 'function' ? probe : (activityProbeOverride || probeDesktopActivity)
  if (typeof fn !== 'function') {
    return {
      ok: false,
      code: 'ACTIVITY_UNAVAILABLE',
      error: 'activity probe unavailable',
      userActiveMs: userActiveMs ?? DEFAULT_USER_ACTIVE_MS,
    }
  }
  try {
    return await fn({ timeoutMs, now, ...(userActiveMs !== undefined ? { userActiveMs } : {}) })
  } catch (err) {
    return {
      ok: false,
      code: 'ACTIVITY_UNAVAILABLE',
      error: String(err?.message || err).slice(0, 200),
      userActiveMs: userActiveMs ?? DEFAULT_USER_ACTIVE_MS,
    }
  }
}

/**
 * 真实输入/前台准入（默认生效；不新增配置键）。
 * @param {object} opts { probe, targetHwnd, mode:'explicit'|'auto-escalation', label, userActiveMs, autoEscalationIdleMs }
 * @returns {{ok:true,activity:object}|{ok:false,code:string,result:string,activity:object}}
 */
function refusalForAdmission(decision, activity, label) {
  const advice = decision.code === 'USER_ACTIVE'
    ? '请等待用户停止键鼠后重新 screen_observe 再试；不要连续重试，也不要改用其它通道抢焦点。'
    : decision.code === 'FOREGROUND_CONTENDED'
      ? '请等待用户空闲，或在确认不打扰用户时显式 computer_activate 后重试；不要重复同一动作。'
      : '请重新 screen_observe / 检查桌面状态后再决定；不要连续重试。'
  return {
    ok: false,
    code: decision.code,
    activity,
    result: `✗ [${decision.code}] ${decision.detail}；${label}未发送。${advice}`,
  }
}

export async function foregroundActivityAdmission({
  probe = undefined, targetHwnd = null, mode = 'explicit', label = '操作',
  userActiveMs = undefined, autoEscalationIdleMs = undefined, settleMs = 0,
} = {}) {
  const effectiveUserActiveMs = userActiveMs !== undefined
    ? userActiveMs
    : (mode === 'auto-escalation' ? AUTO_SAME_FOREGROUND_ACTIVE_MS : DEFAULT_USER_ACTIVE_MS)
  let activity = await probeUserActivity({ probe, userActiveMs: effectiveUserActiveMs })
  const decision = decideForegroundGate(activity, {
    targetHwnd,
    mode,
    userActiveMs: effectiveUserActiveMs,
    ...(autoEscalationIdleMs !== undefined ? { autoEscalationIdleMs } : {}),
  })
  if (!decision.ok) return refusalForAdmission(decision, activity, label)
  const settle = Number(settleMs) > 0 ? Math.min(1000, Number(settleMs)) : 0
  if (settle > 0) {
    const first = activity
    await new Promise((resolve) => setTimeout(resolve, settle))
    const second = await probeUserActivity({ probe, userActiveMs: effectiveUserActiveMs })
    const decision2 = decideForegroundGate(second, {
      targetHwnd,
      mode,
      userActiveMs: effectiveUserActiveMs,
      ...(autoEscalationIdleMs !== undefined ? { autoEscalationIdleMs } : {}),
    })
    if (!decision2.ok) return refusalForAdmission(decision2, second, label)
    const growthOk = Number.isFinite(Number(first.inputIdleMs)) && Number.isFinite(Number(second.inputIdleMs))
      && (Number(second.inputIdleMs) - Number(first.inputIdleMs)) >= Math.max(0, settle - ACTIVITY_SETTLE_TOLERANCE_MS)
    const sameFg = first.foregroundHwnd === second.foregroundHwnd
    if (!growthOk || !sameFg) {
      const detail = !growthOk
        ? `稳定窗口内检测到新的输入（idle ${first.inputIdleMs}→${second.inputIdleMs}ms）`
        : `稳定窗口内前台发生变化（${first.foregroundHwnd}→${second.foregroundHwnd}）`
      return {
        ok: false,
        code: 'USER_ACTIVE',
        activity: second,
        result: `✗ [USER_ACTIVE] ${detail}；${label}未发送。请等待用户停止键鼠后重新 screen_observe 再试；不要连续重试，也不要改用其它通道抢焦点。`,
      }
    }
    activity = second
  }
  return { ok: true, activity }
}
