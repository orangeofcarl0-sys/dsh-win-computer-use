/**
 * 前台抢占策略（preemptionPolicy）测试：stealth / decisive / takeover。
 * 不 spawn 真实 PowerShell / 不安装真实输入过滤器：注入 fake call/probe/inputFilter。
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeWorkCopy, makeChecks, cleanupWork } from './lib/harness.mjs'

const work = makeWorkCopy('preemption')
const act = await import(pathToFileURL(join(work, 'lib', 'activity.js')).href)
const gap = await import(pathToFileURL(join(work, 'lib', 'inputGap.js')).href)
const fg = await import(pathToFileURL(join(work, 'lib', 'foreground.js')).href)
const bg = await import(pathToFileURL(join(work, 'lib', 'backgroundInput.js')).href)
const cua = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const { check, state } = makeChecks()

// ── 纯策略/干扰检测 ─────────────────────────────────────────────────
{
  check('PP1 策略归一化与默认 stealth', act.normalizePreemptionPolicy(undefined) === 'stealth'
    && act.normalizePreemptionPolicy('bogus') === 'stealth'
    && act.normalizePreemptionPolicy('DECISIVE') === 'decisive'
    && act.normalizePreemptionPolicy('takeover') === 'takeover')
  const s = act.preemptionPolicyProfile('stealth')
  const d = act.preemptionPolicyProfile('decisive')
  const t = act.preemptionPolicyProfile('takeover')
  check('PP2 stealth 保持原参数；decisive/takeover 允许活跃直取并恢复原前台',
    s.allowWhileUserActive === false && s.restoreOnUserActive === false && s.interferenceCheck === false
      && s.waitMs === undefined && s.preSendSettleMs === act.ACTIVITY_SETTLE_MS
      && d.allowWhileUserActive === true && d.restoreOnUserActive === true && d.interferenceCheck === true
      && d.waitMs === 120 && d.preSendSettleMs === 0
      && t.takeover === true && t.waitMs === 0 && t.allowWhileUserActive === true)
  const now = Date.now()
  const baseAct = { ok: true, secureDesktop: false, ownInput: false, userActive: true, deliberateActive: true, passiveMoveOnly: false, lastInputAt: now, inputKind: 'key' }
  check('PP3 用户输入与动作窗口重叠检测：deliberate 命中；passive/own/窗口外不命中',
    act.inputOverlappedAction(baseAct, now - 100) === true
      && act.inputOverlappedAction({ ...baseAct, deliberateActive: false, passiveMoveOnly: true, userActive: false, inputKind: 'move' }, now - 100) === false
      && act.inputOverlappedAction({ ...baseAct, ownInput: true }, now - 100) === false
      && act.inputOverlappedAction({ ...baseAct, lastInputAt: now - 500 }, now) === false)
}

// ── 准入等待：allowWhileUserActive ─────────────────────────────────
const userActiveAct = (extra = {}) => ({
  ok: true, secureDesktop: false, foregroundHwnd: 7, foregroundPid: 42,
  inputIdleMs: 40, externalIdleMs: 40, ownInput: false, ownAmbiguous: false,
  lastInputAt: Date.now() - 40, inputKind: 'key', lastMoveAgeMs: -1, lastButtonAgeMs: -1, lastKeyAgeMs: 40,
  deliberateActive: true, passiveMoveOnly: false, userActive: true, userActiveMs: 1000,
  cursor: { x: 0, y: 0 }, ...extra,
})
const quietAct = (extra = {}) => ({
  ok: true, secureDesktop: false, foregroundHwnd: 7, foregroundPid: 42,
  inputIdleMs: 5000, externalIdleMs: 5000, ownInput: false, ownAmbiguous: false,
  lastInputAt: 0, inputKind: 'none', lastMoveAgeMs: -1, lastButtonAgeMs: -1, lastKeyAgeMs: -1,
  deliberateActive: false, passiveMoveOnly: false, userActive: false, userActiveMs: 1000,
  cursor: { x: 0, y: 0 }, ...extra,
})
{
  const strict = await gap.foregroundActivityAdmission({
    probe: async () => userActiveAct(), targetHwnd: 7, label: '测试', waitMs: 0,
  })
  const allowed = await gap.foregroundActivityAdmission({
    probe: async () => userActiveAct(), targetHwnd: 7, label: '测试', waitMs: 0, allowWhileUserActive: true,
  })
  const secure = await gap.foregroundActivityAdmission({
    probe: async () => userActiveAct({ secureDesktop: true }), targetHwnd: 7, label: '测试', waitMs: 0, allowWhileUserActive: true,
  })
  const unavailable = await gap.foregroundActivityAdmission({
    probe: async () => ({ ok: false, code: 'ACTIVITY_UNAVAILABLE', error: 'down' }), targetHwnd: 7, label: '测试', waitMs: 0, allowWhileUserActive: true,
  })
  check('PP4 allowWhileUserActive：活跃可放行并注明 proceeded；stealth 仍 USER_ACTIVE；安全桌面/探针不可用仍拒绝',
    strict.ok === false && strict.code === 'USER_ACTIVE'
      && allowed.ok === true && allowed.proceededWhileActive === true
      && secure.ok === false && secure.code === 'SECURE_DESKTOP'
      && unavailable.ok === false && unavailable.code === 'ACTIVITY_UNAVAILABLE')
}

// ── bringToFrontAndRun：策略行为与输入隔离 ─────────────────────────
const filterLog = { starts: [], stops: 0, startResult: { ok: true, active: true, maxMs: 5000 }, stopResult: { ok: true, stopped: true, expired: false } }
bg.__setExclusiveInputFilterForTests({
  async start(p) { filterLog.starts.push({ ...p }); return filterLog.startResult },
  async stop() { filterLog.stops++; return filterLog.stopResult },
})

function makeCall({ clickEffect = 'confirmed' } = {}) {
  const calls = []
  const call = async (tool, args) => {
    calls.push({ tool, args: { ...args } })
    if (tool === 'bring_to_front') return { ok: true, previous_fg_hwnd: 900 }
    if (tool === 'list_windows') return { windows: [{ window_id: 900, pid: 43 }] }
    return { ok: true, effect: clickEffect, delivery: { mode: 'foreground' } }
  }
  return { call, calls }
}
function makeProbe(seq) {
  let i = 0
  return async () => seq[Math.min(i++, seq.length - 1)]
}
async function runCase({ policy, seq, clickEffect = 'confirmed' }) {
  filterLog.starts = []; filterLog.stops = 0
  const { call, calls } = makeCall({ clickEffect })
  const probe = makeProbe(seq)
  const out = await fg.bringToFrontAndRun({
    tool: 'click', payload: { session: 's', pid: 42, window_id: 7 }, call,
    mode: 'preflight', probe, rawProbe: probe, preemptionPolicy: policy,
  })
  return { out, calls }
}

{
  const r = await runCase({
    policy: 'decisive',
    seq: [userActiveAct(), quietAct(), quietAct()],
  })
  const kinds = r.calls.filter((c) => c.tool !== 'list_windows').map((c) => `${c.tool}:${c.args.window_id ?? ''}`)
  check('PP5 decisive：发送前仍活跃也直接前置执行一次（clickEffect confirmed），动作后前台仍是目标则 CAS 恢复原前台',
    r.out.value?.ok === true && r.out.value?.effect === 'confirmed'
      && r.out.userPreempted === false && r.out.userInterference === false
      && kinds[0] === 'bring_to_front:7' && kinds[1].startsWith('click:') && kinds[2] === 'bring_to_front:900'
      && !r.out.exclusive && filterLog.starts.length === 0,
    JSON.stringify({ note: r.out.note, kinds, value: r.out.value, filter: filterLog }))
}

{
  const interference = quietAct({ userActive: true, deliberateActive: true, inputIdleMs: 30, lastInputAt: Date.now(), inputKind: 'key' })
  const r = await runCase({
    policy: 'decisive',
    seq: [userActiveAct(), interference, interference],
  })
  const kinds = r.calls.map((c) => c.tool)
  check('PP6 decisive：动作窗口内检测到用户键入/点击重叠 → effect 降为 unverifiable + user_interference(可疑)，仍尝试还原原前台',
    r.out.value?.ok === true && r.out.value?.effect === 'unverifiable'
      && r.out.value?.user_interference === true && r.out.userInterference === true
      && r.out.userPreempted === false
      && /用户输入与本次前台动作重叠/.test(r.out.note)
      && kinds.includes('bring_to_front') && kinds.filter((k) => k === 'click').length === 1
      && r.calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 900),
    JSON.stringify({ note: r.out.note, value: r.out.value, kinds }))
}

{
  const otherWindow = userActiveAct({ foregroundHwnd: 800 })
  const r = await runCase({
    policy: 'decisive',
    seq: [userActiveAct(), otherWindow, otherWindow],
  })
  check('PP7 decisive：用户已切到别的窗口（前台≠目标）→ 让出，绝不抢回原前台',
    r.out.userPreempted === true
      && !r.calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 900)
      && r.calls.filter((c) => c.tool === 'click').length === 1,
    JSON.stringify({ note: r.out.note, calls: r.calls.map((c) => `${c.tool}:${c.args.window_id ?? ''}`) }))
}

{
  const r = await runCase({
    policy: 'takeover',
    seq: [userActiveAct(), userActiveAct(), userActiveAct()],
  })
  const kinds = r.calls.map((c) => c.tool)
  check('PP8 takeover：输入隔离先于前置启用、动作后解除；隔离生效时不因检测到用户活动而降级，恢复原前台',
    r.out.exclusive === true && filterLog.starts.length === 1 && filterLog.starts[0].maxMs === 5000
      && filterLog.stops === 1 && kinds[0] === 'bring_to_front' && kinds.includes('click')
      && r.calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 900)
      && r.out.value?.effect === 'confirmed' && r.out.userInterference === false,
    JSON.stringify({ note: r.out.note, value: r.out.value, kinds, filter: filterLog }))
}

{
  filterLog.startResult = { ok: false, code: 'input_filter_unavailable', error: 'keyboard_hook_failed:5' }
  filterLog.stopResult = { ok: true, stopped: true, expired: false }
  const r = await runCase({
    policy: 'takeover',
    seq: [userActiveAct(), quietAct(), quietAct()],
  })
  check('PP9 takeover：输入隔离不可用 → 明确降级 decisive 并在回执注记，不谎称已阻断输入',
    r.out.exclusiveFallback === true && !r.out.exclusive
      && /输入隔离不可用/.test(r.out.note) && /未阻断用户输入/.test(r.out.note)
      && r.out.value?.effect === 'confirmed' && filterLog.stops === 0
      && r.calls.some((c) => c.tool === 'click'),
    JSON.stringify({ note: r.out.note, filter: filterLog }))
  filterLog.startResult = { ok: true, active: true, maxMs: 5000 }
}

{
  const r = await runCase({
    policy: 'stealth',
    seq: [userActiveAct(), userActiveAct(), userActiveAct()],
  })
  check('PP10 stealth 保持原语义：前置后仍活跃 → USER_ACTIVE 未发送，并 CAS 撤销本次前置',
    r.out.value?.ok === false && r.out.value?.code === 'USER_ACTIVE'
      && r.out.userPreempted === true
      && !r.calls.some((c) => c.tool === 'click')
      && r.calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 900)
      && !r.out.exclusive,
    JSON.stringify({ note: r.out.note, value: r.out.value, calls: r.calls.map((c) => `${c.tool}:${c.args.window_id ?? ''}`) }))
}

// ── cuaDeliver 端到端接线：stealth 拒绝 / decisive 直取并标记干扰 ──
{
  const { call, calls } = makeCall()
  const probe = async () => userActiveAct()
  const delivered = await cua.cuaDeliver('click', { session: 's', pid: 42, window_id: 7 }, 'foreground', {
    forceForeground: true, call, activityProbe: probe, preemptionPolicy: 'stealth',
  })
  check('PP11 cuaDeliver+stealth：用户活跃零派发 USER_ACTIVE', delivered?.value?.code === 'USER_ACTIVE'
    && !calls.some((c) => c.tool === 'click'), JSON.stringify({ value: delivered?.value, note: delivered?.note }))
}
{
  const { call, calls } = makeCall()
  const probe = async () => userActiveAct()
  const delivered = await cua.cuaDeliver('click', { session: 's', pid: 42, window_id: 7 }, 'foreground', {
    forceForeground: true, call, activityProbe: probe, preemptionPolicy: 'decisive',
  })
  check('PP12 cuaDeliver+decisive：活跃也前置执行一次；重叠输入使结果 unverifiable/user_interference，不重复点击',
    delivered?.value?.ok === true && delivered?.value?.effect === 'unverifiable'
      && delivered?.value?.user_interference === true
      && calls.filter((c) => c.tool === 'click').length === 1
      && calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 900),
    JSON.stringify({ value: delivered?.value, note: delivered?.note, calls: calls.map((c) => `${c.tool}:${c.args.window_id ?? ''}`) }))
}
{
  const raw = await bg.createExclusiveInputFilter({
    client: { available: true, async startInputFilter() { return { ok: false, code: 'input_filter_unavailable', error: 'no hook' } }, async stopInputFilter() { return { ok: true } } },
  }).start()
  check('PP13 输入隔离客户端错误结构化（不抛错）', raw.ok === false && raw.code === 'input_filter_unavailable', JSON.stringify(raw))
}

bg.__setExclusiveInputFilterForTests(null)
cleanupWork(work)
console.log('')
if (state.failures) { console.log(`❌ preemption-policy：${state.failures} 项失败`); process.exit(1) }
console.log('✅ preemption-policy 全部通过')
