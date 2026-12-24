/**
 * foreground.js —— 前台切换/恢复的共享实现。
 * preflight（强制前台指针动作：只执行一次）与 escalate（L3 绕前台锁重试）
 * 共用同一套 bring_to_front → 动作 → 恢复原前台流程；差异只在失败重试策略与回执文案。
 */
import { engineRefusal } from './engine.js'
import { deliveryFailure, isForegroundUnavailable, isUnverified } from './classify.js'
import { pidOfWindow, rememberWindows } from './windowMap.js'
import { currentGeneration } from './runtimeState.js'

function generationStaleError(actionSent) {
  const err = new Error('[generation_stale] 前台投递期间会话代次已变化（stop/resume/apply）；本次结果不可信，请重新 screen_observe。')
  err.code = 'GENERATION_STALE'
  err.staleKind = 'generation_stale'
  err.actionSent = actionSent
  return err
}

function assertGeneration(gen, actionSent) {
  if (gen !== currentGeneration()) throw generationStaleError(actionSent)
}

/**
 * 恢复 previous_fg_hwnd 的原前台窗口。
 * 驱动 bring_to_front 需要 pid + window_id；previous_fg_hwnd 只给了 hwnd，
 * 因此先查 windowMap（观察时已记录），未知时补一次 list_windows。
 */
export async function restoreForeground(call, session, hwnd, opts = {}) {
  if (hwnd === undefined || hwnd === null) return { ok: false, reason: 'no previous_fg_hwnd' }
  let pid = pidOfWindow(hwnd)
  if (!pid) {
    // 原前台可能已最小化/离屏；不能只用 on_screen_only，否则永远查不到 pid。
    const list = await call('list_windows', {}, opts).catch(() => null)
    if (list && Array.isArray(list.windows)) {
      rememberWindows(list.windows)
      pid = pidOfWindow(hwnd)
    }
  }
  if (!pid) return { ok: false, reason: `unknown pid for window ${hwnd}` }
  const value = await call('bring_to_front', { session, pid, window_id: hwnd }, opts)
    .catch((e) => ({ error: String((e && e.message) || e) }))
  const refusal = engineRefusal(value)
  const failed = Boolean(refusal) || Boolean(value && typeof value === 'object' && value.error)
  return { ok: !failed, reason: refusal || (value && value.error) || '' }
}

/**
 * bring_to_front → 执行一次前台动作 → 恢复原前台。
 * @param {object} opts - { tool, payload, call, label, mode:'preflight'|'escalate' }
 * @returns {Promise<{value?:any, note?:string, escalate?:boolean}>}
 */
export async function bringToFrontAndRun({ tool, payload, call, label = '', mode = 'escalate' }) {
  const startGen = currentGeneration()
  const target = { session: payload.session, pid: payload.pid }
  if (payload.window_id !== undefined && payload.window_id !== null) target.window_id = payload.window_id
  let prev = null
  let bringError = ''
  try {
    assertGeneration(startGen, false)
    prev = await call('bring_to_front', target)
  } catch (e) {
    if (e?.staleKind === 'generation_stale') throw e
    // 前置超时：动作尚未发送，直接抛给 wrap 出 timeoutReceipt。
    if (e?.kind === 'timeout') throw e
    bringError = String((e && e.message) || e)
  }
  const prevRefusal = prev ? engineRefusal(prev) : bringError
  const prevError = prev && typeof prev === 'object' && typeof prev.error === 'string' ? prev.error : ''
  // 严格前置：激活明确失败（拒绝/error/异常）且尚未尝试任何输入 → 不发送动作。
  // {} 这类“未确认”不算失败，保留既有尽力语义与后续恢复注记。
  if (prevRefusal || prevError) {
    return { activationFailed: true, reason: String(prevRefusal || prevError).slice(0, 300) }
  }
  let value
  try {
    assertGeneration(startGen, false)
    value = await call(tool, { ...payload, delivery_mode: 'foreground' })
    assertGeneration(startGen, null)
  } catch (e) {
    if (e?.staleKind === 'generation_stale') {
      const prevHwnd = prev && prev.previous_fg_hwnd !== undefined && prev.previous_fg_hwnd !== null ? prev.previous_fg_hwnd : null
      if (prevHwnd !== null && payload.window_id !== undefined && payload.window_id !== null && Number(prevHwnd) !== Number(payload.window_id)) {
        await restoreForeground(call, payload.session, prevHwnd, { timeoutMs: 1000 }).catch(() => undefined)
      }
      throw e
    }
    if (e?.kind === 'timeout') {
      // 动作可能已执行、也可能没有；先尽力恢复原前台，再如实报超时。
      const prevHwnd = prev && prev.previous_fg_hwnd !== undefined && prev.previous_fg_hwnd !== null
        ? prev.previous_fg_hwnd
        : null
      const sameAsTarget = prevHwnd !== null && payload.window_id !== undefined && payload.window_id !== null
        && Number(prevHwnd) === Number(payload.window_id)
      if (prevHwnd !== null && !sameAsTarget) {
        await restoreForeground(call, payload.session, prevHwnd, { timeoutMs: 3000 }).catch(() => undefined)
      }
      throw e
    }
    value = { error: String((e && e.message) || e) }
  }
  if (mode === 'preflight' && isForegroundUnavailable(value)) {
    // 前置后仍被锁：本次未发送输入，交给既有绕锁重试是安全的。
    return { escalate: true }
  }
  const failed = deliveryFailure(value) || Boolean(value && typeof value === 'object' && value.error)
  const unverified = isUnverified(value)
  const prevHwnd = prev && prev.previous_fg_hwnd !== undefined && prev.previous_fg_hwnd !== null
    ? prev.previous_fg_hwnd
    : null
  const hadPrev = prevHwnd !== null
  const sameAsTarget = hadPrev && payload.window_id !== undefined && payload.window_id !== null
    && Number(prevHwnd) === Number(payload.window_id)
  let restoreNote = '原前台未恢复，请检查'
  if (hadPrev) {
    if (sameAsTarget) {
      // 目标本来就在前台：无需再发一次 bring_to_front 恢复自己。
      restoreNote = '原前台即目标窗口，无需恢复'
    } else {
      const restored = await restoreForeground(call, payload.session, prevHwnd, { timeoutMs: 3000 })
      restoreNote = restored.ok
        ? '已恢复原前台窗口'
        : `原前台恢复未确认${restored.reason ? `（${restored.reason}）` : ''}`
    }
  }
  const prefix = prevRefusal ? `bring_to_front 首跳被拒：${prevRefusal}；` : ''
  if (mode === 'preflight') {
    const why = failed
      ? `前置后${label}仍未送达`
      : unverified
        ? `已前置目标并${label}一次（未验证）`
        : `已前置目标并${label}一次`
    return { value, note: `\n（${prefix}${why}；${restoreNote}）` }
  }
  if (!hadPrev) {
    const why = prevRefusal ? `：${prevRefusal}` : ''
    return { value, note: `\n（bring_to_front 未确认成功${why}，原前台未恢复，请检查）` }
  }
  const note = failed
    ? `${prefix}bring_to_front 绕锁后重试仍未送达；${restoreNote}`
    : unverified
      ? `${prefix}bring_to_front 绕锁后重试已发送（未验证）；${restoreNote}`
      : `${prefix}bring_to_front 绕锁后重试完成；${restoreNote}`
  return { value, note: `\n（${note}）` }
}
