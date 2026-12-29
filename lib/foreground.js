/**
 * foreground.js —— 前台切换/恢复的共享实现。
 * preflight（强制前台指针动作：只执行一次）与 escalate（L3 绕前台锁重试）
 * 共用同一套 bring_to_front → 动作 → 恢复原前台流程；差异只在失败重试策略与回执文案。
 *
 * 输入所有权（默认生效）：
 *  - 发送前复查：活动探针报告外部键鼠活跃/安全桌面/活动不可信，或目标不再是前台时，
 *    直接 not_sent 拒绝，不发送动作；
 *  - 恢复 CAS：只有当前前台仍是代理刚激活的目标（且没有外部用户输入抢占）时才恢复
 *    previous_fg_hwnd；用户已切走时绝不抢回，回执 userPreempted/foregroundBefore/After；
 *  - 0.87 foreground_changed：视为发送后抢占（possibly_sent，不重试，不恢复旧前台）。
 */
import { engineRefusal } from './engine.js'
import { deliveryFailure, isForegroundUnavailable, isUnverified, isForegroundPreempted } from './classify.js'
import { pidOfWindow, rememberWindows } from './windowMap.js'
import { currentGeneration } from './runtimeState.js'
import { attachContention, activityBlocksUser, normalizePreemptionPolicy, preemptionPolicyProfile, inputOverlappedAction } from './activity.js'
import { startExclusiveInputFilter, stopExclusiveInputFilter } from './backgroundInput.js'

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

function refusalFromGate(code, detail, activity, label) {
  const reason = `[${code}] ${detail}；${label || '操作'}未发送。请先重新 screen_observe，等待用户停止操作后重试；不要连续重试。`
  const value = {
    ok: false,
    effect: 'refused',
    code,
    reason,
    message: reason,
    delivered: false,
  }
  attachContention(value, {
    userActive: code === 'USER_ACTIVE' || code === 'FOREGROUND_CONTENDED',
    userPreempted: code === 'FOREGROUND_PREEMPTED',
    foregroundBefore: activity?.foregroundHwnd ?? null,
    foregroundAfter: activity?.foregroundHwnd ?? null,
    realPointerMoved: false,
  })
  return value
}

async function probeSafe(probe) {
  if (typeof probe !== 'function') return null
  try {
    const act = await probe()
    return act && typeof act === 'object'
      ? act
      : { ok: false, code: 'ACTIVITY_UNAVAILABLE', error: 'invalid activity probe response' }
  } catch (err) {
    return { ok: false, code: 'ACTIVITY_UNAVAILABLE', error: String(err?.message || err).slice(0, 160) }
  }
}

/**
 * 恢复 previous_fg_hwnd 的原前台窗口（带 CAS）。
 * 驱动 bring_to_front 需要 pid + window_id；previous_fg_hwnd 只给了 hwnd，
 * 因此先查 windowMap（观察时已记录），未知时补一次 list_windows。
 * 传入 probe + expectedForegroundHwnd 时：当前前台已不是代理激活的目标 → 跳过恢复并标记抢占。
 */
export async function restoreForeground(call, session, hwnd, opts = {}) {
  if (hwnd === undefined || hwnd === null) return { ok: false, skipped: true, reason: 'no previous_fg_hwnd' }
  const { probe, expectedForegroundHwnd, restoreOnUserActive = false, ...callOpts } = opts
  let foregroundBefore = null
  if (typeof probe === 'function') {
    const act = await probeSafe(probe)
    if (act?.ok !== true) {
      return {
        ok: false, skipped: true, preempted: true, userPreempted: false,
        reason: 'foreground_unverified', code: act?.code || 'ACTIVITY_UNAVAILABLE',
        foregroundBefore: null, foregroundAfter: null,
      }
    }
    foregroundBefore = act.foregroundHwnd ?? null
    if (expectedForegroundHwnd !== undefined && expectedForegroundHwnd !== null
      && Number(foregroundBefore) !== Number(expectedForegroundHwnd)) {
      return {
        ok: false, skipped: true, preempted: true, userPreempted: true,
        reason: 'foreground_preempted',
        foregroundBefore, foregroundAfter: foregroundBefore,
      }
    }
    // 用户已开始操作（哪怕当前前台仍是代理目标）时不恢复旧前台，避免二次抢焦点；
    // 仅鼠标晃动（passiveMoveOnly）不算交互，仍可 CAS 还原代理短暂抢占的前台。
    if (!restoreOnUserActive && activityBlocksUser(act, { allowPassiveMove: opts.allowPassiveMove !== false }) && !opts.undoStolen) {
      return {
        ok: false, skipped: true, preempted: true, userPreempted: true,
        reason: 'user_active',
        foregroundBefore, foregroundAfter: foregroundBefore,
      }
    }
    if (Number(foregroundBefore) === Number(hwnd)) {
      return { ok: true, skipped: true, already: true, preempted: false, userPreempted: false, foregroundBefore, foregroundAfter: foregroundBefore }
    }
  }
  let pid = pidOfWindow(hwnd)
  if (!pid) {
    // 原前台可能已最小化/离屏；不能只用 on_screen_only，否则永远查不到 pid。
    const list = await call('list_windows', {}, { ...callOpts, noActivityGate: true }).catch(() => null)
    if (list && Array.isArray(list.windows)) {
      rememberWindows(list.windows)
      pid = pidOfWindow(hwnd)
    }
  }
  if (!pid) return { ok: false, reason: `unknown pid for window ${hwnd}`, preempted: false, foregroundBefore, foregroundAfter: foregroundBefore }
  const value = await call('bring_to_front', { session, pid, window_id: hwnd }, {
    ...callOpts, noActivityGate: true, ...(opts.undoStolen ? { skipPreSendGuard: true, undoStolen: true } : {}),
  }).catch((e) => ({ error: String((e && e.message) || e) }))
  const refusal = engineRefusal(value)
  const failed = Boolean(refusal) || Boolean(value && typeof value === 'object' && value.error)
  let foregroundAfter = foregroundBefore
  if (typeof probe === 'function') {
    const after = await probeSafe(probe)
    if (after?.ok === true) foregroundAfter = after.foregroundHwnd ?? null
  }
  return {
    ok: !failed,
    reason: refusal || (value && value.error) || '',
    foregroundBefore,
    foregroundAfter,
    preempted: false,
    userPreempted: false,
  }
}

/**
 * bring_to_front → 执行一次前台动作 → CAS 恢复原前台。
 * @param {object} opts - { tool, payload, call, label, mode:'preflight'|'escalate', probe? }
 * @returns {Promise<{value?:any, note?:string, escalate?:boolean, userPreempted?:boolean}>}
 */
// 输入隔离（takeover）硬看门狗上限：helper 侧同样 clamp 到 5000ms；异常退出由 OS 自动移除钩子。
const TAKEOVER_MAX_MS = 5000

/**
 * 前台抢占策略包装：
 *  - stealth：直接走 inner，行为与旧版逐字段一致；
 *  - decisive：短等待后直接接管，动作后若前台仍是代理目标则 CAS 还原（即使期间有用户输入）；
 *  - takeover：先启用短时输入隔离（仅注入输入通过，保留 Windows 安全注意键 Ctrl+Alt+Del），
 *    再前置/动作/还原；隔离不可用时明确降级 decisive 并在回执注记。
 */
export async function bringToFrontAndRun(opts = {}) {
  const requested = normalizePreemptionPolicy(opts.preemptionPolicy)
  let profile0 = preemptionPolicyProfile(requested)
  let exclusive = null
  let filterActive = false
  let exclusiveWarning = ''
  let effectivePolicy = requested
  if (profile0.takeover) {
    exclusive = await startExclusiveInputFilter({ maxMs: TAKEOVER_MAX_MS })
    if (exclusive && exclusive.ok === true) {
      filterActive = true
    } else {
      effectivePolicy = 'decisive'
      profile0 = preemptionPolicyProfile('decisive')
      exclusiveWarning = `（输入隔离不可用（${exclusive?.code || 'input_filter_unavailable'}）：本次按 decisive 立即接管，未阻断用户输入）`
    }
  }
  let out = null
  let stopResult = null
  try {
    out = await bringToFrontAndRunInner({
      ...opts,
      preemptionPolicy: effectivePolicy,
      exclusiveActive: filterActive,
    })
  } catch (err) {
    if (filterActive) {
      try { await stopExclusiveInputFilter() } catch { /* helper watchdog/exits releases */ }
    }
    throw err
  }
  if (filterActive) {
    stopResult = await stopExclusiveInputFilter().catch((err) => ({ ok: false, code: 'input_filter_unavailable', error: String(err?.message || err) }))
  }
  let note = String(out?.note || '')
  if (exclusiveWarning) note += `\n${exclusiveWarning}`
  if (out?.userInterference) {
    note += '\n（检测到用户输入与本次前台动作重叠：结果已降为未验证并标记可疑；请先 screen_observe 核对，不要直接重试。）'
  }
  if (filterActive && stopResult && stopResult.expired === true) {
    note += '\n（输入隔离达到看门狗上限已自动解除；动作耗时超出隔离窗口，结果可能受用户输入影响；请先 screen_observe 确认。）'
  }
  if (filterActive && stopResult && stopResult.ok !== true) {
    note += `\n（输入隔离解除未确认（${stopResult.code || 'stop_failed'}）；helper 退出/看门狗会释放输入，请检查桌面输入状态。）`
  }
  return {
    ...out,
    note,
    ...(filterActive ? { exclusive: true } : {}),
    ...(exclusiveWarning ? { exclusiveFallback: true } : {}),
  }
}

async function bringToFrontAndRunInner({ tool, payload, call, label = '', mode = 'escalate', probe = null, rawProbe = null, preemptionPolicy = 'stealth', exclusiveActive = false }) {
  // probe 仅用于发送前等待安静/稳定；动作后的抢占判断与恢复必须用不等待的 rawProbe，
  // 否则用户刚点击后等 1s 变安静再恢复原前台，会反过来抢走用户刚点的窗口。
  const profile = preemptionPolicyProfile(preemptionPolicy)
  const postProbe = typeof rawProbe === 'function' ? rawProbe : probe
  const startedAt = Date.now()
  const startGen = currentGeneration()
  const target = { session: payload.session, pid: payload.pid }
  if (payload.window_id !== undefined && payload.window_id !== null) target.window_id = payload.window_id
  const targetHwnd = payload.window_id !== undefined && payload.window_id !== null ? Number(payload.window_id) : null
  let prev = null
  let bringError = ''
  try {
    assertGeneration(startGen, false)
    // 调用方（cuaDeliver）已完成前置活动准入；这里透传 noActivityGate 避免重复探测。
    prev = await call('bring_to_front', target, { noActivityGate: true })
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
  const prevHwnd = prev && prev.previous_fg_hwnd !== undefined && prev.previous_fg_hwnd !== null
    ? prev.previous_fg_hwnd
    : null

  // 发送前复查（真实探针存在时）：目标必须仍在前台、无外部用户输入、非安全桌面；
  // 任何不一致都在发送前 not_sent 拒绝，且不抢回前台/不恢复覆盖用户。
  let midAct = null
  if (typeof probe === 'function') {
    midAct = await probeSafe(probe)
    if (midAct?.ok !== true) {
      const value = refusalFromGate('ACTIVITY_UNAVAILABLE', `无法确认桌面输入活动（${midAct?.error || midAct?.code || 'probe failed'}）`, midAct, label)
      attachContention(value, { foregroundBefore: prevHwnd })
      return { value, note: '\n（发送前活动探针不可用：已保守拒绝，未发送；未尝试恢复旧前台以免误抢用户窗口）', userPreempted: false }
    }
    if (midAct.secureDesktop) {
      const value = refusalFromGate('SECURE_DESKTOP', '当前不在 Default 输入桌面（安全桌面/UAC/锁屏）', midAct, label)
      attachContention(value, { foregroundBefore: prevHwnd })
      return { value, note: '\n（安全桌面：已拒绝，未发送；未恢复旧前台）', userPreempted: false }
    }
    if (activityBlocksUser(midAct) && !profile.ignoreUserActiveMid) {
      // bring_to_front 已经发生；若当前前台仍是代理激活的目标，尝试 CAS 还原原前台，
      // 不能把“发现用户活跃”变成把抢来的焦点留在目标窗口；用户已切走时 CAS 会跳过。
      let undo = null
      if (prevHwnd !== null && targetHwnd !== null && Number(prevHwnd) !== Number(targetHwnd)) {
        undo = await restoreForeground(call, payload.session, prevHwnd, {
          timeoutMs: 1000, probe: postProbe, expectedForegroundHwnd: targetHwnd, undoStolen: true,
        }).catch(() => null)
      }
      const value = refusalFromGate(
        'USER_ACTIVE',
        `用户正在使用键盘/鼠标（最近输入 ${midAct.inputIdleMs}ms < ${midAct.userActiveMs}ms）；已让出`,
        midAct, label,
      )
      attachContention(value, { foregroundBefore: prevHwnd, foregroundAfter: undo?.foregroundAfter ?? midAct.foregroundHwnd ?? null })
      return { value, note: '\n（发送前检测到用户输入：已让出，未发送；已尝试 CAS 还原被本次前置切换的原前台）', userPreempted: true }
    }
    if (targetHwnd !== null && Number(midAct.foregroundHwnd) !== targetHwnd) {
      const value = refusalFromGate(
        'FOREGROUND_PREEMPTED',
        `目标窗口不再是前台（当前前台 hwnd=${midAct.foregroundHwnd ?? 'unknown'}）；前台已被用户/其他程序切换，已让出`,
        midAct, label,
      )
      attachContention(value, { foregroundBefore: prevHwnd, foregroundAfter: midAct.foregroundHwnd ?? null })
      return { value, note: '\n（前置后目标不再是前台：未发送动作，未恢复旧前台）', userPreempted: true }
    }
  }

  let value
  try {
    assertGeneration(startGen, false)
    value = await call(tool, { ...payload, delivery_mode: 'foreground' })
    assertGeneration(startGen, null)
  } catch (e) {
    if (e?.staleKind === 'generation_stale') {
      if (prevHwnd !== null && targetHwnd !== null && Number(prevHwnd) !== targetHwnd) {
        await restoreForeground(call, payload.session, prevHwnd, {
          timeoutMs: 1000, probe: postProbe, expectedForegroundHwnd: targetHwnd,
        }).catch(() => undefined)
      }
      throw e
    }
    if (e?.kind === 'timeout') {
      // 动作可能已执行、也可能没有；仅在仍是代理激活目标时 CAS 恢复原前台，再如实报超时。
      const sameAsTarget = prevHwnd !== null && targetHwnd !== null && Number(prevHwnd) === targetHwnd
      if (prevHwnd !== null && !sameAsTarget) {
        await restoreForeground(call, payload.session, prevHwnd, {
          timeoutMs: 3000, probe: postProbe, expectedForegroundHwnd: targetHwnd,
        }).catch(() => undefined)
      }
      throw e
    }
    value = { error: String((e && e.message) || e) }
  }
  if (mode === 'preflight' && isForegroundUnavailable(value)) {
    // 前置后仍被锁：本次未发送输入，交给既有绕锁重试是安全的。
    return { escalate: true }
  }
  const driverPreempted = isForegroundPreempted(value)
  const failed = !driverPreempted && (deliveryFailure(value) || Boolean(value && typeof value === 'object' && value.error))
  const unverified = isUnverified(value)
  if (value && typeof value === 'object' && ['click', 'drag', 'scroll'].includes(tool)) {
    attachContention(value, { realPointerMoved: !failed })
  }
  const hadPrev = prevHwnd !== null
  const sameAsTarget = hadPrev && targetHwnd !== null && Number(prevHwnd) === targetHwnd
  let restoreNote = '原前台未恢复，请检查'
  let userPreempted = false
  let userInterference = false
  let foregroundAfter = null
  if (driverPreempted) {
    userPreempted = true
    restoreNote = '前台已被用户/其他程序切换，未恢复旧前台（已让出）'
    attachContention(value, {
      userPreempted: true,
      foregroundPreempted: true,
      foregroundBefore: prevHwnd,
      foregroundAfter: midAct?.foregroundHwnd ?? null,
    })
  } else if (hadPrev) {
    if (sameAsTarget) {
      // 目标本来就在前台：无需再发一次 bring_to_front 恢复自己。
      restoreNote = '原前台即目标窗口，无需恢复'
    } else {
      // 发送后先读一次活动/前台：用户若已切入（或前台已不是目标），跳过恢复，绝不抢回。
      const afterAct = typeof postProbe === 'function' ? await probeSafe(postProbe) : null
      if (afterAct) {
        foregroundAfter = afterAct.foregroundHwnd ?? null
        if (afterAct.ok !== true) {
          restoreNote = `原前台恢复未确认（活动探针不可用，未尝试恢复以免误抢）`
          attachContention(value, { foregroundBefore: prevHwnd, foregroundAfter: null, userPreempted: false })
        } else if (profile.restoreOnUserActive) {
          // decisive/takeover：用户输入不再阻止 CAS 还原；但用户已切到别的窗口时绝不抢回。
          const switchedAway = targetHwnd !== null && Number(foregroundAfter) !== targetHwnd
          const userMoved = activityBlocksUser(afterAct)
          if (switchedAway) {
            userPreempted = true
            restoreNote = userMoved
              ? '用户已开始输入，未恢复原前台（已让出）'
              : '前台已被用户/其他程序切换，未恢复原前台（已让出）'
            attachContention(value, {
              userPreempted: true,
              foregroundPreempted: !userMoved,
              foregroundBefore: prevHwnd,
              foregroundAfter,
            })
          } else if (Number(foregroundAfter) === Number(prevHwnd)) {
            restoreNote = '原前台已在位'
          } else {
            const restored = await restoreForeground(call, payload.session, prevHwnd, {
              timeoutMs: 3000, probe: postProbe, expectedForegroundHwnd: targetHwnd,
              restoreOnUserActive: true,
            })
            if (restored.preempted) {
              userPreempted = true
              restoreNote = '前台已被用户/其他程序切换，未恢复旧前台（已让出）'
              attachContention(value, {
                userPreempted: true,
                foregroundPreempted: true,
                foregroundBefore: prevHwnd,
                foregroundAfter: restored.foregroundBefore ?? foregroundAfter,
              })
            } else {
              restoreNote = restored.ok
                ? '已恢复原前台窗口'
                : `原前台恢复未确认${restored.reason ? `（${restored.reason}）` : ''}`
              attachContention(value, {
                foregroundBefore: prevHwnd,
                foregroundAfter: restored.foregroundAfter ?? foregroundAfter,
                ...(userMoved ? { userActive: true } : {}),
              })
            }
          }
        } else if (activityBlocksUser(afterAct) || (targetHwnd !== null && Number(foregroundAfter) !== targetHwnd)) {
          const userMoved = activityBlocksUser(afterAct)
          userPreempted = true
          restoreNote = userMoved
            ? '用户已开始输入，未恢复原前台（已让出）'
            : '前台已被用户/其他程序切换，未恢复原前台（已让出）'
          attachContention(value, {
            userPreempted: true,
            foregroundPreempted: !userMoved,
            foregroundBefore: prevHwnd,
            foregroundAfter,
          })
        } else if (Number(foregroundAfter) === Number(prevHwnd)) {
          restoreNote = '原前台已在位'
        } else {
          const restored = await restoreForeground(call, payload.session, prevHwnd, {
            timeoutMs: 3000, probe: postProbe, expectedForegroundHwnd: targetHwnd,
          })
          if (restored.preempted) {
            userPreempted = true
            restoreNote = '前台已被用户/其他程序切换，未恢复旧前台（已让出）'
            attachContention(value, {
              userPreempted: true,
              foregroundPreempted: true,
              foregroundBefore: prevHwnd,
              foregroundAfter: restored.foregroundBefore ?? foregroundAfter,
            })
          } else {
            restoreNote = restored.ok
              ? '已恢复原前台窗口'
              : `原前台恢复未确认${restored.reason ? `（${restored.reason}）` : ''}`
            attachContention(value, {
              foregroundBefore: prevHwnd,
              foregroundAfter: restored.foregroundAfter ?? foregroundAfter,
            })
          }
        }
        // 未阻断用户输入的策略（decisive，或 takeover 隔离降级）：
        // 用户输入/点击与动作窗口重叠时，不能把驱动 confirmed 当可信结果——降为 unverifiable/suspect。
        if (profile.interferenceCheck && !exclusiveActive && inputOverlappedAction(afterAct, startedAt)) {
          userInterference = true
          if (value && typeof value === 'object' && !driverPreempted) {
            value = { ...value, ...(value.effect === 'confirmed' ? { effect: 'unverifiable' } : {}), user_interference: true }
          }
          attachContention(value, { userActive: true, userInterference: true })
        }
      } else {
        const restored = await restoreForeground(call, payload.session, prevHwnd, { timeoutMs: 3000 })
        restoreNote = restored.ok
          ? '已恢复原前台窗口'
          : `原前台恢复未确认${restored.reason ? `（${restored.reason}）` : ''}`
      }
    }
  }
  const prefix = prevRefusal ? `bring_to_front 首跳被拒：${prevRefusal}；` : ''
  if (mode === 'preflight') {
    const why = failed
      ? `前置后${label}仍未送达`
      : driverPreempted
        ? `已前置目标并${label}一次（未验证；前台已被用户/其他程序抢占）`
        : unverified
          ? `已前置目标并${label}一次（未验证）`
          : `已前置目标并${label}一次`
    return { value, note: `\n（${prefix}${why}；${restoreNote}）`, userPreempted, userInterference, foregroundBefore: prevHwnd, foregroundAfter }
  }
  if (!hadPrev) {
    const why = prevRefusal ? `：${prevRefusal}` : ''
    return { value, note: `\n（bring_to_front 未确认成功${why}，原前台未恢复，请检查）`, userPreempted, userInterference, foregroundBefore: null, foregroundAfter }
  }
  const note = failed
    ? `${prefix}bring_to_front 绕锁后重试仍未送达；${restoreNote}`
    : driverPreempted
      ? `${prefix}bring_to_front 绕锁后重试已发送（未验证；前台已被用户/其他程序抢占）；${restoreNote}`
      : unverified
        ? `${prefix}bring_to_front 绕锁后重试已发送（未验证）；${restoreNote}`
        : `${prefix}bring_to_front 绕锁后重试完成；${restoreNote}`
  return { value, note: `\n（${note}）`, userPreempted, userInterference, foregroundBefore: prevHwnd, foregroundAfter }
}
