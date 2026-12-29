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

console.log(failed ? `input-ownership-selftest: FAIL (${failed})` : 'input-ownership-selftest: PASS')
process.exit(failed ? 1 : 0)
