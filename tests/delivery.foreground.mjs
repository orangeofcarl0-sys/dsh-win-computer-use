/**
 * 强制前台投递的 L3 升级测试（2026-11-15 t01 复盘）。
 *
 * 背景：另存为/覆盖确认对话框上，模型带 foreground=true 的点击/按键被 Windows 前台锁
 * 拦截（foreground_unavailable）。旧 cuaDeliver 在 force 时直接返回，不再尝试
 * bring_to_front，模型只能反复重试。本测试直接调用真实 cuaDeliver（注入 call）验证：
 * - force + foreground_unavailable + window_id → bring_to_front(pid+window_id) → 重试 → 恢复；
 * - 重试仍失败时如实报“仍未送达”；
 * - 无 window_id 不升级；
 * - hotkey 的前台锁失败同样升级；
 * - background 自动升级链保持不变。
 *
 * 运行：node tests/delivery.foreground.mjs
 */
import { cuaDeliver, deliveryFailure, isUnverified } from '../lib/cua.js'
import { settleAction, ACTION_META } from '../lib/receipt.js'
import { receiptToPtcError } from '../lib/ptc/protocol.js'
import { resetWindowMap } from '../lib/windowMap.js'
import {
  classifyActivity, decideForegroundGate, beginOwnInjection, endOwnInjection,
  resetOwnInjections, DEFAULT_USER_ACTIVE_MS,
} from '../lib/activity.js'
import {
  InputLeaseCoordinator, runWithLease, withRealInputLease, realInputLease,
} from '../lib/inputCoordinator.js'
import { makeChecks } from './lib/harness.mjs'

const { check, state: checkState } = makeChecks()

function makeCall({ retry = 'ok' } = {}) {
  const calls = []
  let first = true
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99 }
      return { ok: true, effect: 'confirmed' }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if ((tool === 'click' || tool === 'hotkey') && args.delivery_mode === 'foreground') {
      if (first) {
        first = false
        return { code: 'foreground_unavailable', detail: 'lock' }
      }
      return retry === 'ok'
        ? { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
        : { code: 'foreground_unavailable', detail: 'still locked' }
    }
    return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
  }
  return { call, calls }
}

// 1. force + foreground_unavailable → L3 → 恢复
{
  resetWindowMap()
  const { call, calls } = makeCall()
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  check('F1: force 失败后 L3 重试成功', r.value?.effect === 'confirmed', JSON.stringify(r.value))
  check('F2: bring_to_front 用 pid+window_id', calls[0]?.tool === 'bring_to_front'
    && calls[0]?.args?.window_id === 7 && calls[0]?.args?.pid === 42, JSON.stringify(calls[0]))
  check('F3: 重试后恢复原前台（pid+window_id）', calls.some((c) => c.tool === 'bring_to_front'
    && c.args?.window_id === 99 && c.args?.pid === 7), JSON.stringify(calls.slice(-1)))
  check('F4: 注记不再说“重试完成”以外的假成功', /绕锁后重试完成/.test(r.note), r.note)
}

// 1b. previous_fg_hwnd == 目标窗口：跳过多余的“恢复自己”调用
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') return { previous_fg_hwnd: 7 }
    return { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
  }
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  const targetBrings = calls.filter((c) => c.tool === 'bring_to_front' && Number(c.args?.window_id) === 7).length
  check('F21: previous==目标时不再恢复自己', targetBrings === 1
    && /原前台即目标窗口，无需恢复/.test(r.note), JSON.stringify({ calls, note: r.note }))
}

// 2. 重试仍失败 → 如实报未送达
{
  resetWindowMap()
  const { call, calls } = makeCall({ retry: 'fail' })
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  check('F5: 重试仍失败 → 未送达注记', /仍未送达/.test(r.note), r.note)
  check('F6: 重试仍失败 → value 仍是 foreground_unavailable', r.value?.code === 'foreground_unavailable', JSON.stringify(r.value))
  check('F7: 失败也恢复原前台（pid+window_id）', calls.some((c) => c.tool === 'bring_to_front'
    && c.args?.window_id === 99 && c.args?.pid === 7), JSON.stringify(calls))
}

// 3. 无 window_id 不升级（避免 pid-only 选错 Win11 多窗口）
{
  const { call, calls } = makeCall()
  const r = await cuaDeliver('click', { session: 's', pid: 42, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  check('F8: 无 window_id 不 bring_to_front', calls.length === 1 && r.value?.code === 'foreground_unavailable', JSON.stringify(calls))
}

// 4. hotkey 的前台锁失败同样升级
{
  resetWindowMap()
  const { call, calls } = makeCall()
  const r = await cuaDeliver('hotkey', { session: 's', pid: 42, window_id: 7, keys: ['ctrl', 'a'] }, 'auto', {
    forceForeground: true, call,
  })
  check('F9: hotkey 也走 L3', r.value?.effect === 'confirmed'
    && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 7), JSON.stringify(calls))
}

// 5. background 自动升级链不受影响
{
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'click' && args.delivery_mode === 'background') return { code: 'background_unavailable' }
    if (tool === 'click' && args.delivery_mode === 'foreground') return { ok: true, effect: 'confirmed' }
    return { ok: true }
  }
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', { call })
  check('F10: background 仍自动升级前台', r.value?.effect === 'confirmed'
    && calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`).join(',') === 'click:background,click:foreground', JSON.stringify(calls))
  check('F11: 升级注记保留', /后台投递不可用/.test(r.note), r.note)
}

// 6. 驱动把 foreground_unavailable 以异常抛出（非 JSON/非零退出）也必须走 L3
{
  resetWindowMap()
  const calls = []
  let first = true
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99 }
      return { ok: true, effect: 'confirmed' }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if (tool === 'click' && args.delivery_mode === 'foreground') {
      if (first) {
        first = false
        throw new Error('cua-driver click 返回非 JSON: foreground_unavailable: Windows did not confirm exact target HWND 0x1; no mouse input was sent')
      }
      return { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
    }
    return { ok: true }
  }
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  check('F12: 抛出的 foreground_unavailable 也走 L3', r.value?.effect === 'confirmed'
    && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 7), JSON.stringify(calls))
}

// 7. 非 foreground 的异常必须继续抛出（XAML hotkey 依赖它进入回退分支）
{
  let threw = false
  const call = async () => { throw new Error('could not find a UIA AcceleratorKey') }
  try {
    await cuaDeliver('hotkey', { session: 's', pid: 42, window_id: 7, keys: ['ctrl', 's'] }, 'auto', {
      forceForeground: true, call,
    })
  } catch { threw = true }
  check('F13: 非 foreground 异常保持抛出', threw)
}

// 8. 投递分类：escalation 建议不是硬失败；顶层硬信号仍是硬失败
{
  const payload = { effect: 'unverifiable', escalation: { reason: 'background_delivery_failed', target: 'foreground' } }
  check('F17: background_delivery_failed 不算 delivery_failed', deliveryFailure(payload) === null, JSON.stringify(payload))
  check('F18: background_delivery_failed 仍是 unverified', isUnverified(payload) === true, JSON.stringify(payload))
  check('F19: 裸 escalation（无 unverifiable 证据）仍是硬失败', deliveryFailure({ escalation: { reason: 'delivery_failed' } }) === 'delivery_failed')
  check('F20: 字符串形态同样按词边界', deliveryFailure('escalation.reason=background_delivery_failed') === null
    && deliveryFailure('delivery_failed') === 'delivery_failed')

  const advisory = {
    delivery: { mode: 'background' },
    effect: 'unverifiable',
    escalation: { reason: 'delivery_failed', target: 'foreground' },
    route: 'synthetic_events',
    hint: 'The key was sent but its effect is not confirmed. Read what changed before sending it again.',
    summary: 'Sent a via PostMessage (not verified). If it didn\'t land, retry with delivery_mode:"foreground".',
  }
  check('F19a: 0.52.13 press_key advisory shape 不算硬失败', deliveryFailure(advisory) === null, JSON.stringify(advisory))
  check('F19b: 0.52.13 press_key advisory shape 仍是 unverified', isUnverified(advisory) === true)
  check('F19c: 字符串 JSON advisory shape 同样不算硬失败',
    deliveryFailure(JSON.stringify(advisory)) === null, JSON.stringify(advisory))
  check('F19d: 顶层硬 delivery_failed 仍优先于 unverifiable',
    deliveryFailure({ effect: 'unverifiable', code: 'delivery_failed', escalation: { reason: 'delivery_failed', target: 'foreground' } }) === 'delivery_failed')

  const settled = settleAction('press_key', advisory, { label: '按键', key: 'a' })
  const meta = settled[ACTION_META]
  check('F19e: advisory settleAction 为成功未验证而非未送达',
    settled.ok === true && !/未送达/.test(settled.result || '') && /未验证/.test(settled.result || ''), settled.result)
  check('F19f: advisory meta 为 possibly_sent/reobserve 且无 DELIVERY_FAILED',
    meta?.actionSent === true && meta?.dispatchStatus === 'possibly_sent'
      && meta?.retry === 'reobserve' && meta?.effect === 'unverifiable'
      && meta?.delivery === 'background' && !meta?.code, JSON.stringify(meta))
  const hard = settleAction('press_key', { effect: 'unverifiable', code: 'delivery_failed' }, { label: '按键', key: 'a' })
  check('F19g: 硬失败仍映射 PTC DELIVERY_FAILED',
    hard.ok === false && hard[ACTION_META]?.code === 'DELIVERY_FAILED'
      && receiptToPtcError(hard.result, hard[ACTION_META]).code === 'DELIVERY_FAILED', hard.result)
}

// 9. 强制前台 drag 前置后只拖一次（重试会画两遍）
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99 }
      return { ok: true, effect: 'confirmed' }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if (tool === 'drag' && args.delivery_mode === 'foreground') {
      return { ok: true, effect: 'unverifiable', delivery: { mode: 'foreground' } }
    }
    return { ok: true }
  }
  const r = await cuaDeliver('drag', {
    session: 's', pid: 42, window_id: 7, from_x: 1, from_y: 2, to_x: 3, to_y: 4,
  }, 'auto', { forceForeground: true, call })
  check('F14b: force drag 前置后只拖一次', calls.filter((c) => c.tool === 'drag').length === 1
    && calls[0]?.tool === 'bring_to_front' && calls[0]?.args?.window_id === 7
    && /已前置目标并拖拽一次/.test(r.note || '')
    && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 99), JSON.stringify(calls))
}

// 10. 强制前台指针 unverifiable → 前置 + 单次动作（不重试）；type 不前置
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99 }
      return { ok: true, effect: 'confirmed' }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if (tool === 'click' && args.delivery_mode === 'foreground') {
      return { ok: true, effect: 'unverifiable', delivery: { mode: 'foreground' } }
    }
    return { ok: true }
  }
  const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
    forceForeground: true, call,
  })
  check('F14: force+unverified click → 前置后只点一次', r.value?.effect === 'unverifiable'
    && calls.filter((c) => c.tool === 'click').length === 1
    && calls[0]?.tool === 'bring_to_front' && calls[0]?.args?.window_id === 7
    && /已前置目标并点击一次/.test(r.note || '')
    && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 99), JSON.stringify(calls))
}
{
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'type_text') return { ok: true, effect: 'unverifiable', delivery: { mode: 'foreground' } }
    if (tool === 'bring_to_front') return { previous_fg_hwnd: 99 }
    return { ok: true }
  }
  const r = await cuaDeliver('type_text', { session: 's', pid: 42, window_id: 7, text: 'x' }, 'auto', {
    forceForeground: true, call,
  })
  check('F15: force+unverified type 不 L3', r.value?.effect === 'unverifiable'
    && !calls.some((c) => c.tool === 'bring_to_front'), JSON.stringify(calls))
}
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99 }
      return { ok: true, effect: 'confirmed' }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if (tool === 'scroll' && args.delivery_mode === 'foreground') {
      return { ok: true, effect: 'unverifiable', delivery: { mode: 'foreground' } }
    }
    return { ok: true }
  }
  const r = await cuaDeliver('scroll', { session: 's', pid: 42, window_id: 7, x: 1, y: 2, direction: 'down' }, 'auto', {
    forceForeground: true, call,
  })
  check('F16: force+unverified scroll → 前置后只滚一次', r.value?.effect === 'unverifiable'
    && calls.filter((c) => c.tool === 'scroll').length === 1
    && /已前置目标并滚动一次/.test(r.note || '')
    && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 99), JSON.stringify(calls))
}

// 17. preflight bring 超时：不再继续 click，原样抛 timeout
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      const e = new Error('cua-driver bring_to_front timeout after 30000ms')
      e.kind = 'timeout'
      e.tool = 'bring_to_front'
      throw e
    }
    return { ok: true, effect: 'confirmed' }
  }
  let err = null
  try {
    await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
    })
  } catch (e) { err = e }
  check('F17: preflight bring 超时 → 抛 timeout 且不发送 click',
    err?.kind === 'timeout' && calls.length === 1 && calls[0].tool === 'bring_to_front', JSON.stringify({ err: err?.message, calls }))
}

// 18. preflight click 超时：先恢复原前台，再原样抛 timeout
{
  resetWindowMap()
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 99) return { ok: true, effect: 'confirmed' }
      return { previous_fg_hwnd: 99 }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
    if (tool === 'click') {
      const e = new Error('cua-driver click timeout after 30000ms')
      e.kind = 'timeout'
      e.tool = 'click'
      throw e
    }
    return { ok: true }
  }
  let err = null
  try {
    await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
    })
  } catch (e) { err = e }
  check('F18: preflight click 超时 → 恢复原前台并抛 timeout',
    err?.kind === 'timeout'
      && calls.some((c) => c.tool === 'bring_to_front' && c.args?.window_id === 99), JSON.stringify({ err: err?.message, calls }))
}

// 19. 输入所有权 Phase 1：活动准入、自动升级让出、前台 CAS、抢占映射、自有注入账本
{
  const act = (fg = 7, idle = 5000, extra = {}) => ({
    ok: true, secureDesktop: false, inputDesktop: 'Default',
    foregroundHwnd: fg, foregroundPid: 1,
    inputIdleMs: idle, externalIdleMs: idle, ownInput: false,
    userActive: idle < DEFAULT_USER_ACTIVE_MS, userActiveMs: DEFAULT_USER_ACTIVE_MS,
    lastInputAt: 0, ...extra,
  })
  const seqProbe = (list) => {
    let i = 0
    return async () => list[Math.min(i++, list.length - 1)]
  }
  const makeFgCall = ({ clickResult } = {}) => {
    const calls = []
    const call = async (tool, args = {}) => {
      calls.push({ tool, args })
      if (tool === 'bring_to_front') {
        if (Number(args.window_id) === 7) return { previous_fg_hwnd: 99, now_fg_hwnd: 7 }
        return { ok: true, effect: 'confirmed' }
      }
      if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }] }
      if (tool === 'click' && args.delivery_mode === 'foreground') {
        return clickResult || { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
      }
      if (tool === 'click') return { code: 'background_unavailable' }
      return { ok: true }
    }
    return { calls, call }
  }

  // A. 自有注入账本/活动判定（纯函数）
  {
    resetOwnInjections()
    const now = 100000
    const ev = beginOwnInjection(now - 250)
    endOwnInjection(ev, now - 150)
    const ownAct = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 250, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false },
      { now },
    )
    const extAct = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 50, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false },
      { now },
    )
    const badIdle = classifyActivity({ ok: true, inputIdleMs: -1, inputIdleValid: false }, { now })
    const pause1200 = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 1200, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false },
      { now },
    )
    check('F22: 自有注入账本扣除自己的输入；同窗自动升级按 1500ms 更保守阈值让出',
      ownAct.ok === true && ownAct.ownInput === true && ownAct.userActive === false
        && decideForegroundGate(ownAct, { mode: 'explicit' }).ok === true
        && pause1200.userActive === false && decideForegroundGate(pause1200, { mode: 'explicit' }).ok === true
        && decideForegroundGate(pause1200, { mode: 'auto-escalation', targetHwnd: 7 }).code === 'USER_ACTIVE',
      JSON.stringify({ ownAct, pause1200, auto: decideForegroundGate(pause1200, { mode: 'auto-escalation', targetHwnd: 7 }) }))
    check('F23: 别人/用户的较新输入仍判定 USER_ACTIVE；非法 idle 保守拒绝',
      extAct.userActive === true && decideForegroundGate(extAct, { mode: 'explicit' }).code === 'USER_ACTIVE'
        && badIdle.ok === false && decideForegroundGate(badIdle, { mode: 'explicit' }).code === 'ACTIVITY_IDLE_UNKNOWN',
      JSON.stringify({ extAct, badIdle }))
    // 精确 capturedAtUtc 锚点：lastInputAt 落在短自有窗口内才算 own；
    // 旧响应区间与自有窗口仅相交（不能证明完整属于自己）及 own 结束后的外部输入都 fail-closed。
    const latencyAct = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 140, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false,
        capturedAtUtc: new Date(now - 70).toISOString() },
      { now, probeStartedAt: now - 70 },
    )
    const latencyNoWindow = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 140, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false },
      { now, probeStartedAt: now - 70 },
    )
    const exactExternal = classifyActivity(
      { ok: true, foregroundHwnd: 7, inputIdleMs: 40, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false,
        capturedAtUtc: new Date(now).toISOString() },
      { now },
    )
    check('F23b: 精确 capturedAt 归属自有；区间歧义与自有后外部输入 fail-closed',
      latencyAct.ownInput === true && latencyAct.userActive === false && latencyAct.clock === 'captured'
        && latencyNoWindow.ownInput === false && latencyNoWindow.ownAmbiguous === true && latencyNoWindow.userActive === true
        && exactExternal.ownInput === false && exactExternal.userActive === true
        && decideForegroundGate(ownAct, { mode: 'auto-escalation', targetHwnd: 99 }).code === 'FOREGROUND_CONTENDED'
        && decideForegroundGate(ownAct, { mode: 'auto-escalation', targetHwnd: 7 }).ok === true,
      JSON.stringify({ latencyAct, latencyNoWindow, exactExternal }))
    resetOwnInjections()
  }

  // B. 显式前台：用户活跃时零派发 + settleAction 为 not_sent/USER_ACTIVE
  {
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call, activityProbe: seqProbe([act(7, 120)]),
    })
    const out = settleAction('click', r.value, { label: '点击' })
    check('F24: 显式前台用户活跃 → USER_ACTIVE 零派发/not_sent/reobserve',
      calls.length === 0 && out.ok === false && /\[USER_ACTIVE\]/.test(out.result)
        && out[ACTION_META]?.code === 'USER_ACTIVE' && out[ACTION_META]?.actionSent === false
        && out[ACTION_META]?.dispatchStatus === 'not_sent' && out[ACTION_META]?.retry === 'reobserve',
      JSON.stringify({ result: out.result.slice(0, 160), meta: out[ACTION_META], calls }))
  }

  // C. 自动升级：L1 未验证（possibly_sent）+ 用户活跃 → 不升级前台、保留 possibly_sent
  {
    const { calls, call } = makeFgCall()
    const inv = async (tool, args = {}) => {
      calls.push({ tool, args })
      if (tool === 'click' && args.delivery_mode === 'background') {
        return { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }
      }
      return call(tool, args)
    }
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      call: inv, activityProbe: seqProbe([act(99, 100)]),
    })
    const out = settleAction('click', r.value, { label: '点击', note: r.note })
    check('F25: L1 未验证后被用户活动拦截自动升级 → 保留 possibly_sent/userActive，无前台重试',
      !calls.some((c) => c.tool === 'bring_to_front' || c.args?.delivery_mode === 'foreground')
        && out.ok === true && out[ACTION_META]?.actionSent === true
        && out[ACTION_META]?.dispatchStatus === 'possibly_sent' && out[ACTION_META]?.userActive === true
        && /阻止自动前台升级/.test(out.result),
      JSON.stringify({ meta: out[ACTION_META], calls: calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`) }))
  }

  // D. 自动升级：L1 background_unavailable + 用户活跃 → USER_ACTIVE not_sent；目标不在前台且近期有活动 → FOREGROUND_CONTENDED
  {
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      call, activityProbe: seqProbe([act(99, 150)]),
    })
    const out = settleAction('click', r.value, { label: '点击' })
    check('F26: L1 不可用 + 用户活跃 → 零前台调用/USER_ACTIVE/not_sent',
      calls.filter((c) => c.tool === 'click').length === 1
        && !calls.some((c) => c.tool === 'bring_to_front' || c.args?.delivery_mode === 'foreground')
        && out.ok === false && out[ACTION_META]?.code === 'USER_ACTIVE'
        && out[ACTION_META]?.actionSent === false && out[ACTION_META]?.dispatchStatus === 'not_sent',
      JSON.stringify({ result: out.result.slice(0, 120), meta: out[ACTION_META] }))
  }
  {
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      call, activityProbe: seqProbe([act(99, 2000)]),
    })
    const out = settleAction('click', r.value, { label: '点击' })
    check('F27: 自动升级目标不在前台且外部空闲不足 → FOREGROUND_CONTENDED 不抢焦点',
      !calls.some((c) => c.tool === 'bring_to_front' || c.args?.delivery_mode === 'foreground')
        && out.ok === false && out[ACTION_META]?.code === 'FOREGROUND_CONTENDED'
        && out[ACTION_META]?.dispatchStatus === 'not_sent',
      JSON.stringify({ result: out.result.slice(0, 140), meta: out[ACTION_META] }))
  }
  {
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      call, activityProbe: seqProbe([act(7, 2000)]),
    })
    check('F28: 自动升级目标已在前台且用户空闲 → 正常 L2',
      r.value?.effect === 'confirmed' && calls.some((c) => c.tool === 'click' && c.args?.delivery_mode === 'foreground')
        && calls.filter((c) => c.tool === 'click').length === 2,
      JSON.stringify(calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`)))
  }

  // E. 前台 CAS：动作后用户切走 → 不恢复原前台；restore 前 CAS 发现前台变化同样跳过
  {
    resetWindowMap()
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
      activityProbe: seqProbe([act(7, 5000), act(7, 5000), act(555, 5000)]),
    })
    const out = settleAction('click', r.value, { label: '点击', note: r.note })
    check('F29: 动作后用户切窗 → 跳过恢复（不 bring_to_front 99），回执 userPreempted/foregroundAfter',
      r.value?.effect === 'confirmed'
        && !calls.some((c) => c.tool === 'bring_to_front' && Number(c.args?.window_id) === 99)
        && /未恢复原前台|已让出/.test(r.note || '')
        && out[ACTION_META]?.userPreempted === true && out[ACTION_META]?.foregroundBefore === 99
        && out[ACTION_META]?.foregroundAfter === 555,
      JSON.stringify({ note: r.note, meta: out[ACTION_META], calls: calls.map((c) => c.tool + '@' + c.args?.window_id) }))
  }
  {
    resetWindowMap()
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
      activityProbe: seqProbe([act(7, 5000), act(7, 5000), act(7, 5000), act(555, 5000)]),
    })
    check('F30: 恢复前 CAS 发现前台已被用户切走 → 不抢回',
      r.value?.effect === 'confirmed'
        && !calls.some((c) => c.tool === 'bring_to_front' && Number(c.args?.window_id) === 99)
        && /未恢复旧前台/.test(r.note || ''),
      JSON.stringify({ note: r.note, calls: calls.map((c) => c.tool + '@' + c.args?.window_id) }))
  }
  {
    resetWindowMap()
    const { calls, call } = makeFgCall()
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
      activityProbe: seqProbe([act(7, 5000), act(7, 5000), act(7, 5000), act(7, 5000), act(99, 5000)]),
    })
    check('F31: 无抢占时仍正常 CAS 恢复原前台',
      r.value?.effect === 'confirmed'
        && calls.some((c) => c.tool === 'bring_to_front' && Number(c.args?.window_id) === 99)
        && /已恢复原前台窗口/.test(r.note || ''),
      JSON.stringify({ note: r.note, calls: calls.map((c) => c.tool + '@' + c.args?.window_id) }))
  }

  // F. foreground_changed → possibly_sent/FOREGROUND_PREEMPTED（不重试、不恢复）
  {
    resetWindowMap()
    const { calls, call } = makeFgCall({
      clickResult: { effect: 'unverifiable', code: 'foreground_changed', error: 'foreground_changed: the click was sent; do not repeat' },
    })
    const r = await cuaDeliver('click', { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }, 'auto', {
      forceForeground: true, call,
      activityProbe: seqProbe([act(7, 5000), act(7, 5000)]),
    })
    const out = settleAction('click', r.value, { label: '点击', note: r.note })
    check('F32: foreground_changed → 抢占映射 possibly_sent/FOREGROUND_PREEMPTED 不自动重试',
      calls.filter((c) => c.tool === 'click').length === 1
        && !calls.some((c) => c.tool === 'bring_to_front' && Number(c.args?.window_id) === 99)
        && out.ok === false && /\[FOREGROUND_PREEMPTED\]/.test(out.result)
        && out[ACTION_META]?.code === 'FOREGROUND_PREEMPTED'
        && out[ACTION_META]?.actionSent === true && out[ACTION_META]?.dispatchStatus === 'possibly_sent'
        && out[ACTION_META]?.retry === 'reobserve' && out[ACTION_META]?.userPreempted === true,
      JSON.stringify({ result: out.result.slice(0, 160), meta: out[ACTION_META], calls: calls.map((c) => c.tool) }))
    const ptc = receiptToPtcError(out.result, out[ACTION_META])
    check('F33: FOREGROUND_PREEMPTED PTC 错误保留 possibly_sent',
      ptc.code === 'FOREGROUND_PREEMPTED' && ptc.details?.actionSent === true
        && ptc.details?.dispatchStatus === 'possibly_sent' && ptc.details?.userPreempted === true,
      JSON.stringify({ code: ptc.code, details: ptc.details }))
  }
}

// 20. 进程内 InputCoordinator：互斥/等待/超时/重入/异常释放/中止/心跳/前台流程串行
{
  const delay = (ms) => new Promise((r) => setTimeout(r, ms))
  {
    const c = new InputLeaseCoordinator({ defaultWaitMs: 30 })
    const a = await c.acquire({ label: 'A' })
    let busy = null
    try { await c.acquire({ label: 'B', waitTimeoutMs: 30 }) } catch (e) { busy = e }
    check('F34: 同进程第二真实输入租约等待超时 → INPUT_LEASE_BUSY/not_sent',
      Boolean(a) && busy?.code === 'INPUT_LEASE_BUSY' && busy?.actionSent === false
        && busy?.dispatchStatus === 'not_sent' && c.snapshot().active?.label === 'A'
        && c.snapshot().stats.conflicts === 1 && c.snapshot().stats.waitTimeout === 1,
      JSON.stringify({ busy: busy?.message, snap: c.snapshot() }))
    c.release(a)
    const b = await c.acquire({ label: 'B' })
    check('F35: 释放后可获取且无孤儿/无重复释放副作用',
      c.snapshot().active?.label === 'B' && c.release(a) === false
        && c.snapshot().stats.externalReleases === 0,
      JSON.stringify(c.snapshot()))
    c.release(b)
    check('G-leak: 全部释放后 active=null/waiting=0', c.snapshot().active === null && c.snapshot().waiting === 0)
  }
  {
    const c = new InputLeaseCoordinator({ defaultWaitMs: 300 })
    const order = []
    const first = runWithLease(c, 'A', async () => {
      order.push('A-start')
      await delay(30)
      order.push('A-end')
    })
    const second = runWithLease(c, 'B', async () => {
      order.push('B-start')
      order.push('B-end')
    })
    await Promise.all([first, second])
    check('F36: 第二个真实输入操作排队直到第一个完成，无交错',
      order.join(',') === 'A-start,A-end,B-start,B-end'
        && c.snapshot().active === null && c.snapshot().stats.acquired === 2
        && c.snapshot().stats.released === 2,
      JSON.stringify({ order, snap: c.snapshot() }))
  }
  {
    const c = new InputLeaseCoordinator()
    let innerRan = false
    let innerHeld = null
    const outerToken = await runWithLease(c, 'outer', async (token) => {
      await runWithLease(c, 'inner', async (innerToken) => {
        innerRan = true
        innerHeld = { same: innerToken === token, id: innerToken.id }
      })
      return token
    })
    check('F37: 同一异步上下文嵌套租约可重入（不重复排队）',
      innerRan && innerHeld?.same === true && c.snapshot().active === null
        && c.snapshot().stats.reentrant >= 1 && outerToken.released === true,
      JSON.stringify({ innerHeld, snap: c.snapshot() }))
  }
  {
    const c = new InputLeaseCoordinator()
    let threw = false
    try {
      await runWithLease(c, 'boom', async () => { await delay(5); throw new Error('boom') })
    } catch { threw = true }
    check('F38: 执行体抛错仍 finally 释放租约（无孤儿）',
      threw && c.snapshot().active === null && c.snapshot().waiting === 0
        && c.snapshot().stats.released === 1,
      JSON.stringify(c.snapshot()))
  }
  {
    const c = new InputLeaseCoordinator({ defaultWaitMs: 500, pollMs: 10 })
    const a = await c.acquire({ label: 'A' })
    let abort = false
    const waiting = runWithLease(c, 'wait-abort', async () => { throw new Error('must not run') }, {
      shouldAbort: () => abort, waitTimeoutMs: 400,
    }).then(() => ({ ok: true }), (e) => ({ err: e }))
    await delay(25)
    abort = true
    const res = await waiting
    check('F39: 等待中 stop/代次变化 → 立刻 INPUT_LEASE_ABORTED/not_sent，持有者不受影响',
      res.err?.code === 'INPUT_LEASE_ABORTED' && res.err?.actionSent === false
        && res.err?.dispatchStatus === 'not_sent' && c.snapshot().active?.id === a.id
        && c.snapshot().waiting === 0,
      JSON.stringify({ code: res.err?.code, snap: c.snapshot() }))
    c.release(a)
  }
  {
    const c = new InputLeaseCoordinator({ now: () => 1000, defaultTtlMs: 2000 })
    const t = await c.acquire({ label: 'ttl' })
    const before = t.expiresAt
    const ok = c.heartbeat(t, 5000)
    check('F40: 租约 TTL/心跳续期与释放统计',
      before === 3000 && ok === true && t.expiresAt === 6000
        && c.snapshot().active?.expiresAt === 6000 && c.release(t) === true,
      JSON.stringify({ before, after: t.expiresAt, snap: c.snapshot() }))
  }
  {
    const c = new InputLeaseCoordinator()
    const order = []
    let n = 0
    const r = await Promise.all([
      runWithLease(c, 'A', async () => { n++; const id = n; order.push(`A${id}-start`); await delay(15); order.push(`A${id}-end`) }),
      runWithLease(c, 'B', async () => { n++; const id = n; order.push(`B${id}-start`); await delay(5); order.push(`B${id}-end`) }),
    ])
    check('F41: 并发真实输入串行完成（不同标签无交错）',
      r.length === 2 && /^(A\d-start,A\d-end,B\d-start,B\d-end|B\d-start,B\d-end,A\d-start,A\d-end)$/.test(order.join(','))
        && c.snapshot().active === null,
      JSON.stringify({ order, snap: c.snapshot() }))
  }
  {
    // 两个并发 foreground cuaDeliver：整段 bring→动作→CAS 恢复必须串行，不互相插入。
    resetWindowMap()
    const order = []
    let bringSeq = 0
    let clickSeq = 0
    const call = async (tool, args = {}) => {
      if (tool === 'bring_to_front') {
        if (Number(args.window_id) === 7) {
          bringSeq++
          const id = bringSeq
          order.push(`bring${id}:start`)
          await delay(18)
          order.push(`bring${id}:end`)
          return { previous_fg_hwnd: 98 + id, now_fg_hwnd: 7 }
        }
        order.push('restore:start'); await delay(4); order.push('restore:end')
        return { ok: true, effect: 'confirmed' }
      }
      if (tool === 'list_windows') return { windows: [{ window_id: 99, pid: 7 }, { window_id: 100, pid: 7 }] }
      if (tool === 'click' && args.delivery_mode === 'foreground') {
        clickSeq++
        const id = clickSeq
        order.push(`click${id}:start`); await delay(18); order.push(`click${id}:end`)
        return { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
      }
      return { ok: true }
    }
    const probe = async () => ({
      ok: true, secureDesktop: false, inputDesktop: 'Default',
      foregroundHwnd: 7, foregroundPid: 1,
      inputIdleMs: 5000, externalIdleMs: 5000, ownInput: false,
      userActive: false, userActiveMs: 600, lastInputAt: 0,
    })
    const payload = { session: 's', pid: 42, window_id: 7, x: 1, y: 2 }
    const [r1, r2] = await Promise.all([
      cuaDeliver('click', payload, 'auto', { forceForeground: true, call, activityProbe: probe }),
      cuaDeliver('click', payload, 'auto', { forceForeground: true, call, activityProbe: probe }),
    ])
    const joined = order.join(',')
    const firstRestoreEnd = joined.indexOf('restore:end')
    const secondBringStart = joined.indexOf('bring2:start')
    const secondClickStart = joined.indexOf('click2:start')
    check('F42: 两个并发前台流程整段串行（第二流程在第一次恢复后才 bring）',
      r1.value?.effect === 'confirmed' && r2.value?.effect === 'confirmed'
        && firstRestoreEnd >= 0 && secondBringStart > firstRestoreEnd
        && secondClickStart > secondBringStart
        && order.filter((x) => x.startsWith('click') && x.endsWith(':end')).length === 2
        && realInputLease.snapshot().active === null,
      JSON.stringify({ order, lease: realInputLease.snapshot() }))
  }
}

process.exit(checkState.failures > 0 ? 1 : 0)
