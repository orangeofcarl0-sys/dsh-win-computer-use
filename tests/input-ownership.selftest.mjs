/**
 * Input ownership regression selftest (standalone; not counted in npm test).
 * Run: node tests/input-ownership.selftest.mjs
 */
import {
  classifyActivity, decideForegroundGate, beginOwnInjection, endOwnInjection, resetOwnInjections,
} from '../lib/activity.js'
import { restoreForeground } from '../lib/foreground.js'
import { waitForInputGap } from '../lib/backgroundInput.js'
import { foregroundActivityAdmission } from '../lib/inputGap.js'
import { createTransport } from '../lib/driver/transport.js'

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

resetOwnInjections()
const now = 200000
const ev = beginOwnInjection(now - 250)
endOwnInjection(ev, now - 150)
const rawOwn = { ok: true, foregroundHwnd: 7, inputIdleMs: 200, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false, capturedAtUtc: new Date(now).toISOString() }
const ownAct = classifyActivity(rawOwn, { now })
check('capturedAt own window -> ownInput and not userActive', ownAct.ownInput === true && ownAct.userActive === false && ownAct.clock === 'captured', JSON.stringify(ownAct))

const extAct = classifyActivity({ ...rawOwn, inputIdleMs: 40 }, { now })
check('external input after own window (idle<1000) -> userActive', extAct.ownInput === false && extAct.userActive === true, JSON.stringify(extAct))

const coldRaw = { ok: true, foregroundHwnd: 7, inputIdleMs: 100, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false }
const coldAct = classifyActivity(coldRaw, { now, probeStartedAt: now - 1400 })
check('legacy wide probe interval intersecting own window is fail-closed ambiguous', coldAct.ownInput === false && coldAct.ownAmbiguous === true && coldAct.userActive === true, JSON.stringify(coldAct))

resetOwnInjections()
const longEv = beginOwnInjection(now - 2000)
endOwnInjection(longEv, now - 100)
const longRaw = { ok: true, foregroundHwnd: 7, inputIdleMs: 500, inputIdleValid: true, inputDesktop: 'Default', secureDesktop: false, capturedAtUtc: new Date(now).toISOString() }
const longAct = classifyActivity(longRaw, { now })
check('long own gesture window -> ambiguous fail-closed', longAct.ownInput === false && longAct.ownAmbiguous === true && longAct.userActive === true, JSON.stringify(longAct))
resetOwnInjections()

const autoSteal = decideForegroundGate(ownAct, { mode: 'auto-escalation', targetHwnd: 99 })
check('auto escalation never steals foreground when target is not foreground', autoSteal.ok === false && autoSteal.code === 'FOREGROUND_CONTENDED', JSON.stringify(autoSteal))
const autoStay = decideForegroundGate(ownAct, { mode: 'auto-escalation', targetHwnd: 7 })
check('auto escalation allowed when target already foreground and no external activity', autoStay.ok === true, JSON.stringify(autoStay))

{
  const gap = await waitForInputGap({ inputGapMs: 100 }, { pid: 1, windowId: 2 }, { client: { available: false } })
  check('inputGap helper unavailable is fail-closed ACTIVITY_UNAVAILABLE', gap.ok === false && gap.code === 'ACTIVITY_UNAVAILABLE', JSON.stringify(gap))
}

{
  // 不可达场景：gap=5000 / deadline=2000 / idle=100 → 立即 USER_ACTIVE，不进入 sleep
  let nowMs = 1000
  let sleeps = 0
  const r = await waitForInputGap({ inputGapMs: 5000 }, { pid: 1, windowId: 2 }, {
    client: { available: true, probe: async () => ({ ok: true, inputIdleMs: 100 }) },
    now: () => nowMs,
    sleep: async (ms) => { sleeps++; nowMs += ms },
  })
  check('inputGap impossible-to-reach rejects immediately USER_ACTIVE',
    r.ok === false && r.code === 'USER_ACTIVE' && r.early === true && sleeps === 0 && nowMs === 1000, JSON.stringify({ r, sleeps }))
}

{
  let spawned = 0
  let started = 0
  const tr = createTransport({ bin: 'noop', spawnImpl: () => { spawned++; throw new Error('spawn should not be called') }, timeoutMs: 100 })
  let err = null
  try {
    await tr.rawCall('click', { x: 1, y: 2 }, {
      preSendGuard: async () => ({ ok: false, value: { ok: false, effect: 'refused', code: 'USER_ACTIVE', reason: 'user active', message: 'user active', delivered: false } }),
      onSendStart: () => { started++ }, onSendEnd: () => { started++ },
    })
  } catch (e) { err = e }
  check('transport preSendGuard rejects before spawn and without own-injection hooks',
    spawned === 0 && started === 0 && err?.kind === 'pre_send_rejected' && err?.value?.code === 'USER_ACTIVE',
    JSON.stringify({ spawned, started, kind: err?.kind, code: err?.value?.code }))
}

{
  const calls = []
  const call = async (tool, args = {}) => { calls.push(tool); return { ok: true, effect: 'confirmed' } }
  const probe = async () => ({
    ok: true, secureDesktop: false, inputDesktop: 'Default', foregroundHwnd: 7,
    inputIdleMs: 5000, externalIdleMs: 5000, ownInput: false, userActive: true, userActiveMs: 600, lastInputAt: 0,
  })
  const r = await restoreForeground(call, 's', 99, { probe, expectedForegroundHwnd: 7 })
  check('restoreForeground skips when userActive even if foreground still target',
    r.ok === false && r.preempted === true && r.userPreempted === true && r.reason === 'user_active' && calls.length === 0,
    JSON.stringify({ r, calls }))
}

{
  const pause = classifyActivity({ ...rawOwn, inputIdleMs: 1200, capturedAtUtc: new Date(now).toISOString() }, { now })
  check('auto same-target uses stricter 1500ms threshold while explicit uses 1000ms',
    decideForegroundGate(pause, { mode: 'explicit' }).ok === true
      && decideForegroundGate(pause, { mode: 'auto-escalation', targetHwnd: 7 }).code === 'USER_ACTIVE',
    JSON.stringify({ pause, auto: decideForegroundGate(pause, { mode: 'auto-escalation', targetHwnd: 7 }) }))
}
{
  const actFor = (idle, fg = 7) => ({
    ok: true, secureDesktop: false, inputDesktop: 'Default', foregroundHwnd: fg,
    inputIdleMs: idle, externalIdleMs: idle, ownInput: false, userActive: false, userActiveMs: 1000,
    lastInputAt: now - idle, clock: 'captured',
  })
  let n = 0
  const seq = async () => (n++ === 0 ? actFor(5000) : actFor(5010))
  const unstable = await foregroundActivityAdmission({ probe: seq, label: '测试', settleMs: 120 })
  check('dual-sample settle rejects idle that did not grow across settle window',
    unstable.ok === false && unstable.code === 'USER_ACTIVE' && /稳定窗口内检测到新的输入/.test(unstable.result),
    JSON.stringify({ code: unstable.code, result: unstable.result }))
  n = 0
  const seqOk = async () => (n++ === 0 ? actFor(5000) : actFor(5120))
  const stable = await foregroundActivityAdmission({ probe: seqOk, label: '测试', settleMs: 120 })
  check('dual-sample settle accepts monotonic quiet growth with same foreground',
    stable.ok === true && stable.activity?.inputIdleMs === 5120, JSON.stringify({ ok: stable.ok }))
  n = 0
  const seqFg = async () => (n++ === 0 ? actFor(5000, 7) : actFor(5120, 9))
  const fgChanged = await foregroundActivityAdmission({ probe: seqFg, label: '测试', settleMs: 120 })
  check('dual-sample settle rejects foreground change', fgChanged.ok === false && /前台发生变化/.test(fgChanged.result), fgChanged.result)
}

{
  // 输入分类：仅鼠标移动（无按键/键盘）passive；点击/键盘 deliberate；旧响应无分类 fail-closed。
  const mk = (extra = {}) => classifyActivity({
    ok: true, foregroundHwnd: 7, inputIdleMs: 120, inputIdleValid: true,
    inputDesktop: 'Default', secureDesktop: false,
    capturedAtUtc: new Date(now).toISOString(),
    inputKind: 'move', lastMoveAgeMs: 120, lastButtonAgeMs: -1, lastKeyAgeMs: -1,
    cursor: { x: 10, y: 20 }, ...extra,
  }, { now })
  const moveAct = mk()
  const clickAct = mk({ inputKind: 'button', lastMoveAgeMs: 500, lastButtonAgeMs: 120 })
  const keyAct = mk({ inputKind: 'key', lastMoveAgeMs: -1, lastKeyAgeMs: 120, lastButtonAgeMs: -1 })
  check('passive move classification: move-only passive; button/key deliberate',
    moveAct.passiveMoveOnly === true && moveAct.deliberateActive === false
      && clickAct.passiveMoveOnly === false && clickAct.deliberateActive === true
      && keyAct.passiveMoveOnly === false && keyAct.deliberateActive === true,
    JSON.stringify({ move: moveAct.passiveMoveOnly, click: clickAct.deliberateActive, key: keyAct.deliberateActive }))
  check('passive move gate: explicit/same-target auto allow; auto non-foreground still contended; allowPassiveMove=false blocks',
    decideForegroundGate(moveAct, { mode: 'explicit' }).ok === true
      && decideForegroundGate(moveAct, { mode: 'auto-escalation', targetHwnd: 7 }).ok === true
      && decideForegroundGate(moveAct, { mode: 'auto-escalation', targetHwnd: 99 }).code === 'FOREGROUND_CONTENDED'
      && decideForegroundGate(moveAct, { mode: 'explicit', allowPassiveMove: false }).code === 'USER_ACTIVE'
      && decideForegroundGate(clickAct, { mode: 'explicit' }).code === 'USER_ACTIVE',
    JSON.stringify({ explicit: decideForegroundGate(moveAct, { mode: 'explicit' }), click: decideForegroundGate(clickAct, { mode: 'explicit' }) }))
}

{
  // 自动等待：单次故意输入在预算内安静后放行；预算不足仍拒绝。
  const rawAct = (idle, extra = {}) => ({
    ok: true, secureDesktop: false, inputDesktop: 'Default', foregroundHwnd: 7,
    inputIdleMs: idle, externalIdleMs: idle, ownInput: false, userActive: idle < 1000, userActiveMs: 1000,
    capturedAtUtc: new Date(now).toISOString(), cursor: { x: 10, y: 10 },
    inputKind: 'button', lastMoveAgeMs: -1, lastButtonAgeMs: idle, lastKeyAgeMs: -1, ...extra,
  })
  let clock = 0
  let calls = 0
  const seq = async () => {
    calls++
    const idle = calls === 1 ? 100 : 1200
    return rawAct(idle)
  }
  const waited = await foregroundActivityAdmission({
    probe: seq, label: '测试', waitMs: 800, now: () => clock, sleep: async (ms) => { clock += ms },
  })
  check('adaptive wait: single deliberate input proceeds after quiet within budget',
    waited.ok === true && calls >= 2 && clock > 0, JSON.stringify({ ok: waited.ok, calls, clock }))
  let calls2 = 0
  const busy = async () => { calls2++; return rawAct(50) }
  let clock2 = 0
  const refused = await foregroundActivityAdmission({
    probe: busy, label: '测试', waitMs: 300, now: () => clock2, sleep: async (ms) => { clock2 += ms },
  })
  check('adaptive wait: continuous deliberate input still refuses after budget',
    refused.ok === false && refused.code === 'USER_ACTIVE' && calls2 >= 2 && clock2 >= 300,
    JSON.stringify({ ok: refused.ok, code: refused.code, calls2, clock2 }))
}

{
  // 仅鼠标移动需要短窗口光标稳定；移动中拒绝，稳定后放行。
  const rawMove = (x) => ({
    ok: true, secureDesktop: false, inputDesktop: 'Default', foregroundHwnd: 7,
    inputIdleMs: 80, externalIdleMs: 80, ownInput: false, userActive: true, userActiveMs: 1000,
    capturedAtUtc: new Date(now).toISOString(), cursor: { x, y: 10 },
    inputKind: 'move', lastMoveAgeMs: 80, lastButtonAgeMs: -1, lastKeyAgeMs: -1,
  })
  let k = 0
  const stable = await foregroundActivityAdmission({
    probe: async () => classifyActivity(rawMove(10), { now }), label: '测试', sleep: async () => {},
  })
  const movingSeq = [10, 40, 70]
  const moving = await foregroundActivityAdmission({
    probe: async () => classifyActivity(rawMove(movingSeq[Math.min(k++, movingSeq.length - 1)]), { now }), label: '测试',
    sleep: async () => {}, waitMs: 0,
  })
  check('passive move admission requires stable cursor',
    stable.ok === true && moving.ok === false && moving.code === 'USER_ACTIVE' && /鼠标/.test(moving.result),
    JSON.stringify({ stable: stable.ok, movingCode: moving.code }))
}

console.log(failed ? `input-ownership-selftest: FAIL (${failed})` : 'input-ownership-selftest: PASS')
process.exit(failed ? 1 : 0)
