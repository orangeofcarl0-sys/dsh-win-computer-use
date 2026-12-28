/**
 * 自治策略契约测试（auto / locked / guarded）。
 *
 * 纯函数部分直接 import lib/policy.js；集成部分用真实 guard/wrap/receipt，
 * 只把 cua.js 换成受控桩，验证“策略拒绝时 driver 不会被调用”。
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  normalizeAutonomy, evaluatePolicy, evaluateSystemInputEscalation, resolvePolicyDecision, resetPolicySession,
} from '../lib/policy.js'
import { classifySystemInput } from '../lib/systemInput.js'
import {
  makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks, cleanupWork,
} from './lib/harness.mjs'

const { check, state } = makeChecks()
const snap = { appName: 'Stub', pid: 42, windowId: 7, screenshotWidth: 800, screenshotHeight: 600 }
const cfgOf = (autonomy, allowedApps = []) => ({ autonomy: normalizeAutonomy(autonomy), allowedApps })

// ── 纯策略矩阵 ────────────────────────────────────────────────────────
{
  const a = normalizeAutonomy()
  check('P1 默认 auto / 空拒绝名单 / 子 Agent 真实指针 deny',
    a.mode === 'auto' && a.blockedApps.length === 0 && a.sensitiveApps.length === 0
      && a.realPointer === 'auto' && a.subagents.realPointer === 'deny' && a.subagents.delegation === 'allow')
  const locked = normalizeAutonomy({ mode: 'locked', realPointer: 'auto', subagents: { realPointer: 'inherit', delegation: 'allow' } })
  check('P2 locked 强制禁真实指针/委派/子 Agent 指针',
    locked.realPointer === 'deny' && locked.subagents.realPointer === 'deny' && locked.subagents.delegation === 'deny')
}

const allow = (a, input, allowedApps = []) => evaluatePolicy(cfgOf(a, allowedApps), input)
const click = { tool: 'computer_click', args: { x: 10, y: 10 }, snapshot: snap }
const observe = { tool: 'screen_observe', args: {}, snapshot: null }

check('P3 auto 普通点击 allow', allow({}, click).decision === 'allow')
check('P4 blockedApps 拒绝点击',
  allow({ blockedApps: ['Stub'] }, click).code === 'policy_blocked_app')
check('P5 blockedApps 不阻断观察', allow({ blockedApps: ['Stub'] }, observe).decision === 'allow')
check('P6 sensitiveApps auto 只读（操作拒绝）',
  allow({ sensitiveApps: ['Stub'] }, click).code === 'policy_sensitive_app')
check('P7 sensitiveApps guarded 产生 ask',
  allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click).decision === 'ask')
check('P8 locked 无 allowedApps fail-closed',
  allow({ mode: 'locked' }, click).code === 'policy_locked_no_allowlist')
check('P9 locked allowedApps 命中 allow',
  allow({ mode: 'locked' }, click, ['Stub']).decision === 'allow')
check('P10 locked allowedApps 未命中拒绝',
  allow({ mode: 'locked' }, click, ['Other']).code === 'policy_locked')
check('P11 allowedApps 非空时 menu 未命中拒绝',
  allow({}, { tool: 'computer_menu', args: { window_id: 7, path: 'File>Open' }, snapshot: snap }, ['Other']).code === 'policy_not_allowlisted')
check('P12 app_launch 命中 blockedApps 拒绝',
  allow({ blockedApps: ['Stub'] }, { tool: 'app_launch', args: { name: 'Stub' }, snapshot: null }).code === 'policy_blocked_app')
check('P13 子 Agent 真实指针默认拒绝',
  allow({}, { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null, origin: 'subagent' }).code === 'policy_subagent_pointer')
check('P14 主 Agent 真实指针 auto allow',
  allow({}, { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null }).decision === 'allow')
check('P15 realPointer=deny 主 Agent 拒绝',
  allow({ realPointer: 'deny' }, { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null }).code === 'policy_real_pointer_denied')
check('P16 guarded 主 Agent 真实指针 ask',
  allow({ mode: 'guarded' }, { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null }).decision === 'ask')
check('P17 guarded 子 Agent 真实指针拒绝（不能询问）',
  allow({ mode: 'guarded', subagents: { realPointer: 'inherit' } },
    { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null, origin: 'subagent' }).code === 'policy_subagent_pointer')
check('P18 delegation=deny 拒绝 computer_task',
  allow({ subagents: { delegation: 'deny' } }, { tool: 'computer_task', args: { goal: 'x' }, snapshot: null }).code === 'policy_delegation_denied')
check('P19 子 Agent 不能再委派',
  allow({}, { tool: 'computer_task', args: { goal: 'x' }, snapshot: null, origin: 'subagent' }).code === 'policy_delegation_denied')
check('P20 locked 拒绝剪贴板',
  allow({ mode: 'locked' }, { tool: 'computer_clipboard', args: { action: 'read' }, snapshot: null }, ['Stub']).code === 'policy_locked')

const snapId = { ...snap, bundleId: 'com.stub.App', launchPath: 'C:\\Stub\\stub.exe' }
const clickId = { tool: 'computer_click', args: { x: 10, y: 10 }, snapshot: snapId }
check('P21 blockedApps aumid: 前缀匹配快照身份',
  allow({ blockedApps: ['aumid:com.stub.App'] }, clickId).code === 'policy_blocked_app')
check('P22 blockedApps path: 前缀大小写不敏感',
  allow({ blockedApps: ['path:c:\\stub\\STUB.exe'] }, clickId).code === 'policy_blocked_app')
check('P23 allowedApps path: 命中允许',
  allow({ mode: 'locked' }, clickId, ['path:C:\\Stub\\stub.exe']).decision === 'allow')
check('P24 app_launch bundle_id 可被 aumid: 名单拦截',
  allow({ blockedApps: ['aumid:com.stub.App'] },
    { tool: 'app_launch', args: { name: 'Stub', bundle_id: 'com.stub.App' }, snapshot: null }).code === 'policy_blocked_app')
check('P21 auto 剪贴板不额外限制',
  allow({}, { tool: 'computer_clipboard', args: { action: 'read' }, snapshot: null }).decision === 'allow')
check('P27 app_launch launch_path 可被 path: 拦截',
  allow({ blockedApps: ['path:c:\\tool\\TOOL.exe'] },
    { tool: 'app_launch', args: { name: 'Tool', launch_path: 'C:\\Tool\\tool.exe' }, snapshot: null }).code === 'policy_blocked_app')
check('P28 app_launch 路径形状 bundle_id 兼容映射到 launchPath',
  allow({ blockedApps: ['path:C:\\Tool\\tool.exe'] },
    { tool: 'app_launch', args: { bundle_id: 'C:\\Tool\\tool.exe' }, snapshot: null }).code === 'policy_blocked_app')
check('P29 guarded 子 Agent 敏感应用直接拒绝',
  allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, { ...click, origin: 'subagent' }).code === 'policy_subagent_app')

// ── systemInput 纯策略矩阵 ────────────────────────────────────────────
{
  const emptyUia = { appName: 'Stub', pid: 42, windowId: 7, entries: new Map() }
  const withButton = { ...emptyUia, entries: new Map([[0, { role: 'Button', label: 'OK' }]]) }
  const cfgWith = (autonomy, extra = {}) => ({
    autonomy: normalizeAutonomy(autonomy), allowedApps: [], deliveryMode: 'auto', ...extra,
  })
  const sysInput = (cfg, tool, args, snap = click.snapshot, origin = 'main') =>
    evaluatePolicy(cfg, { tool, args, snapshot: snap, origin })

  check('P36 默认 systemInput=auto；locked 不自动强制 deny',
    normalizeAutonomy().systemInput === 'auto' && normalizeAutonomy({ mode: 'locked' }).systemInput === 'auto'
      && normalizeAutonomy({ systemInput: 'bogus' }).systemInput === 'auto')

  const denyCfg = cfgWith({ systemInput: 'deny' })
  check('P37 deny 拒绝显式前台点击，但允许普通后台点击',
    sysInput(denyCfg, 'computer_click', { x: 10, y: 10, foreground: true }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_click', { x: 10, y: 10 }).decision === 'allow')
  check('P38 deny 拒绝组合键/修饰键/私有拖拽/真实指针，允许单键与普通拖拽',
    sysInput(denyCfg, 'computer_key', { key: 'ctrl+c' }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_key', { key: 'a' }).decision === 'allow'
      && sysInput(denyCfg, 'computer_click', { x: 1, y: 1, modifier: ['shift'] }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_drag', { from_x: 1, from_y: 1, to_x: 2, to_y: 2, dwell_ms: 50 }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_drag', { from_x: 1, from_y: 1, to_x: 2, to_y: 2 }).decision === 'allow'
      && sysInput(denyCfg, 'computer_hover', { x: 1, y: 1, real: true }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_hover', { x: 1, y: 1 }).decision === 'allow')
  check('P39 deliveryMode=foreground 下 deny 拒绝普通点击；窗口激活/启动不受限',
    sysInput(cfgWith({ systemInput: 'deny' }, { deliveryMode: 'foreground' }), 'computer_click', { x: 1, y: 1 }).code === 'policy_system_input_denied'
      && sysInput(denyCfg, 'computer_activate', { window_id: 7, pid: 42 }).decision === 'allow'
      && sysInput(denyCfg, 'app_launch', { name: 'Stub', bring_to_front: true }, null).decision === 'allow')
  check('P40 deny 对 B1/B2/B3 无 UIA 目标生效，有可交互 UIA 时不误判',
    sysInput(cfgWith({ systemInput: 'deny' }, { allowedApps: ['Stub'], syntheticPointer: 'auto' }),
      'computer_click', { element: 0 }, emptyUia).code === 'policy_system_input_denied'
      && sysInput(cfgWith({ systemInput: 'deny' }, { allowedApps: ['Stub'], syntheticPointer: 'auto' }),
        'computer_click', { element: 0 }, withButton).decision === 'allow'
      && classifySystemInput('computer_click', { element: 0 },
        cfgWith({}, { allowedApps: ['Stub'], anchoredInput: 'cursor' }), emptyUia).reasons.includes('anchored_synthetic_input')
      && !classifySystemInput('computer_click', { element: 0 },
        cfgWith({}, { allowedApps: ['Other'], anchoredInput: 'cursor' }), emptyUia).required)
  check('P41 ask 返回系统输入批准；子 Agent 直接拒绝',
    sysInput(cfgWith({ systemInput: 'ask' }), 'computer_click', { x: 1, y: 1, foreground: true }).decision === 'ask'
      && sysInput(cfgWith({ systemInput: 'ask' }), 'computer_click', { x: 1, y: 1, foreground: true }).approval?.key === 'system-input'
      && sysInput(cfgWith({ systemInput: 'ask' }), 'computer_click', { x: 1, y: 1, foreground: true }, click.snapshot, 'subagent').code === 'policy_subagent_system_input')
  check('P42 guarded 敏感应用 + systemInput=ask 组合为两个审批',
    (() => {
      const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'], systemInput: 'ask' },
        { tool: 'computer_click', args: { x: 10, y: 10, foreground: true }, snapshot: snap })
      return d.decision === 'ask' && Array.isArray(d.approvals) && d.approvals.length === 2
        && d.approvals.some((a) => a.key === 'app:Stub') && d.approvals.some((a) => a.key === 'system-input')
    })())
  check('P43 guarded 真实指针询问覆盖 hover(real=true)，不重复询问系统输入',
    (() => {
      const d = allow({ mode: 'guarded', systemInput: 'ask' },
        { tool: 'computer_hover', args: { x: 1, y: 1, real: true }, snapshot: null })
      return d.decision === 'ask' && d.approvals?.length === 1 && d.approvals[0].key === 'pointer:real'
    })())
  check('P44 自动升级策略：auto 放行 / deny 拒绝 / ask 询问 / 子 Agent 拒绝',
    evaluateSystemInputEscalation(cfgWith({ systemInput: 'auto' })).decision === 'allow'
      && evaluateSystemInputEscalation(cfgWith({ systemInput: 'deny' })).code === 'policy_system_input_denied'
      && evaluateSystemInputEscalation(cfgWith({ systemInput: 'ask' })).decision === 'ask'
      && evaluateSystemInputEscalation(cfgWith({ systemInput: 'ask' }), { origin: 'subagent' }).code === 'policy_subagent_system_input')
}

// ── guarded 询问 / 缓存 / fail-closed ─────────────────────────────────
function questionsStub(label) {
  const svc = {
    calls: 0,
    requests: [],
    async ask(req) {
      svc.calls++
      svc.requests.push(req)
      const { questions } = req
      return { answers: [{ id: questions[0].id, selected: [label(questions[0])] }] }
    },
  }
  return svc
}
const mainExec = { agent: { session: { header: { origin: 'main' } } }, signal: new AbortController().signal }
const ctxWith = (svc) => ({ get: (n) => (n === 'userQuestions' ? svc : undefined) })

{
  resetPolicySession()
  const svc = questionsStub((q) => q.options[0].label)
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const first = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  const second = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  check('P22 guarded 允许后缓存，只问一次', first.ok === true && second.ok === true && svc.calls === 1, `calls=${svc.calls}`)
}
{
  resetPolicySession()
  const svc = questionsStub((q) => q.options[1].label)
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const first = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  const second = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  check('P23 guarded 拒绝后缓存，只问一次', first.ok === false && second.ok === false && svc.calls === 1
    && /policy_approval_denied/.test(first.reason || ''), `calls=${svc.calls}`)
}
{
  resetPolicySession()
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const noSvc = await resolvePolicyDecision(ctxWith(undefined), mainExec, d)
  check('P24 guarded 无 userQuestions fail-closed', noSvc.ok === false && noSvc.code === 'policy_approval_unavailable')
  const subExec = { agent: { session: { header: { origin: 'subagent' } } }, signal: new AbortController().signal }
  const sub = await resolvePolicyDecision(ctxWith(questionsStub(() => '允许本会话')), subExec, d)
  check('P25 子 Agent 不能请求批准', sub.ok === false && sub.code === 'policy_approval_unavailable')
}
{
  resetPolicySession()
  const svc = questionsStub(() => '允许本会话')
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  resetPolicySession()
  await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  check('P26 resetPolicySession 清空缓存', svc.calls === 2, `calls=${svc.calls}`)
}
{
  resetPolicySession()
  const svc = questionsStub((q) => q.options[0].label)
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const mainA = { agent: { id: 'main-a', session: { header: { origin: 'main' } } }, signal: mainExec.signal }
  const mainB = { agent: { id: 'main-b', session: { header: { origin: 'main' } } }, signal: mainExec.signal }
  const subExec = { agent: { id: 'sub-a', session: { header: { origin: 'subagent' } } }, signal: mainExec.signal }
  const a1 = await resolvePolicyDecision(ctxWith(svc), mainA, d)
  const sub = await resolvePolicyDecision(ctxWith(svc), subExec, d)
  check('P30 主 Agent 批准后子 Agent 仍拒绝且不增加询问',
    a1.ok === true && sub.ok === false && sub.code === 'policy_approval_unavailable' && svc.calls === 1,
    `calls=${svc.calls} sub=${sub.code}`)
  const b1 = await resolvePolicyDecision(ctxWith(svc), mainB, d)
  check('P31 不同主 Agent 的批准缓存互相隔离', b1.ok === true && svc.calls === 2, `calls=${svc.calls}`)
}
{
  resetPolicySession()
  const svc = questionsStub(() => '允许本会话')
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  check('P32 默认不向旧宿主传 timeoutMs',
    svc.calls === 1 && !Object.prototype.hasOwnProperty.call(svc.requests[0] || {}, 'timeoutMs'),
    JSON.stringify(Object.keys(svc.requests[0] || {})))
}
{
  resetPolicySession()
  const svc = questionsStub(() => '允许本会话')
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  await resolvePolicyDecision(ctxWith(svc), mainExec, d, { timeoutMs: 30000 })
  check('P33 autonomy.approvalTimeoutMs 透传为 ask.timeoutMs',
    svc.calls === 1 && svc.requests[0]?.timeoutMs === 30000,
    String(svc.requests[0]?.timeoutMs))
}
{
  resetPolicySession()
  const svc = { calls: 0, async ask() { svc.calls++; const e = new Error('timed out'); e.code = 'ASK_TIMED_OUT'; throw e } }
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const first = await resolvePolicyDecision(ctxWith(svc), mainExec, d, { timeoutMs: 30000 })
  const second = await resolvePolicyDecision(ctxWith(svc), mainExec, d, { timeoutMs: 30000 })
  check('P34 ASK_TIMED_OUT fail-closed 且不缓存（再次询问）',
    first.ok === false && second.ok === false
      && first.code === 'policy_approval_timeout' && second.code === 'policy_approval_timeout'
      && svc.calls === 2,
    `${first.code}/${second.code} calls=${svc.calls}`)
}
{
  resetPolicySession()
  const svc = { calls: 0, async ask() { svc.calls++; const e = new Error('cancel'); e.code = 'ASK_CANCELLED'; throw e } }
  const d = allow({ mode: 'guarded', sensitiveApps: ['Stub'] }, click)
  const first = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  const second = await resolvePolicyDecision(ctxWith(svc), mainExec, d)
  check('P35 ASK_CANCELLED 缓存拒绝且不重复询问',
    first.ok === false && second.ok === false && first.code === 'policy_approval_cancelled'
      && second.code === 'policy_approval_denied' && svc.calls === 1,
    `${first.code}/${second.code} calls=${svc.calls}`)
}

// ── 集成：真实 wrap/guard/receipt + 桩驱动 ───────────────────────────
const work = makeWorkCopy('policy')
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'policy'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) { return Boolean(v && v.effect === 'unverifiable') }
export function deliveryFailure(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  if (/foreground_unavailable|foreground unavailable/i.test(s)) return 'foreground'
  if (/background_unavailable|background unavailable/i.test(s)) return 'background'
  if (/delivery_failed|delivery failed/i.test(s)) return 'delivery_failed'
  return null
}
export const calls = []
const WINDOW = { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5 }
const ELEMENTS = [
  { element_index: 0, element_token: 'tok-0', role: 'Edit', label: 'body', value: 'hello', frame: { x: 120, y: 150, w: 300, h: 30 }, enabled: true, actions: ['ValuePattern'] },
  { element_index: 1, element_token: 'tok-1', role: 'Button', label: 'Save', frame: { x: 120, y: 200, w: 60, h: 24 }, enabled: true, actions: ['Invoke'] },
]
export async function cuaCall(tool, args = {}) {
  calls.push({ tool, args })
  switch (tool) {
    case 'check_permissions': return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
    case 'list_windows': return { windows: [WINDOW] }
    case 'get_window_state': return args.include_accessibility_tree === false
      ? { window: WINDOW, elements: [], element_count: 0, total_element_count: 0,
        screenshot_width: 800, screenshot_height: 600, snapshot_id: 's00000001',
        screenshot_png_b64: 'aGVsbG8=', screenshot_mime_type: 'image/png', capture_id: 'cap1' }
      : { window: WINDOW, elements: ELEMENTS, element_count: ELEMENTS.length, total_element_count: ELEMENTS.length,
        screenshot_width: 800, screenshot_height: 600, snapshot_id: 's00000001' }
    case 'get_desktop_state': return { screenshot_width: 800, screenshot_height: 600 }
    default: return { ok: true, effect: 'confirmed' }
  }
}
export async function cuaDeliver(tool, payload, deliveryMode, opts = {}) {
  const force = opts.forceForeground || deliveryMode === 'foreground'
  return { value: await cuaCall(tool, { ...payload, delivery_mode: force ? 'foreground' : 'background' }), note: '' }
}
`)
const plugin = await loadPlugin(work)
const { calls } = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const cfgBase = {
  ttlMs: 60000, maxElements: 120, observeDedup: 'off', verboseReceipts: false,
  taskTimeoutMin: 5, maxTaskCalls: 3, supersession: 'note', allowedApps: [], cursorTheme: '',
  nativeImage: 'auto', visionProvider: 'p', visionModel: 'm', extremePatterns: [],
  passwordScan: 'off', deliveryMode: 'auto', surfaceMode: 'dispatcher', actionGuard: 'off',
}
const agentMain = { id: 'policy-main' }
const callWith = (reg, exec, name, args = {}) => {
  const direct = reg.get(name)
  if (direct) return direct.execute(args, exec)
  return reg.get('computer_do').execute({ action: 'call', tool: name, args }, exec)
}
async function setup(autonomy, { services = makeServices(), agent = agentMain } = {}) {
  const { reg, ctx, exec } = makeCtx({ services, agent })
  plugin.apply(ctx, { ...cfgBase, autonomy })
  await callWith(reg, exec, 'screen_observe', { window: 'Stub' })
  calls.length = 0
  return { reg, ctx, exec }
}

{
  const { reg, exec } = await setup({ blockedApps: ['Stub'] })
  const r = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  check('I1 blockedApps 拒绝且 driver 未调用',
    r.ok === false && /policy_blocked_app/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 80))
}
{
  const { reg, exec } = await setup({ sensitiveApps: ['Stub'] })
  const r = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  const obs = await callWith(reg, exec, 'screen_observe', { window: 'Stub' })
  check('I2 sensitiveApps auto 只读：操作拒绝、观察可用',
    r.ok === false && /policy_sensitive_app/.test(String(r.result)) && obs.ok === true,
    String(r.result).slice(0, 80))
}
{
  const svc = questionsStub((q) => q.options[0].label)
  const { reg, exec } = await setup({ mode: 'guarded', sensitiveApps: ['Stub'] }, { services: makeServices({ userQuestions: svc }) })
  const r1 = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  const r2 = await callWith(reg, exec, 'computer_click', { x: 11, y: 11 })
  check('I3 guarded 允许后放行且只问一次',
    r1.ok === true && r2.ok === true && svc.calls === 1 && calls.some((c) => c.tool === 'click'),
    `calls=${svc.calls}`)
}
{
  const svc = questionsStub((q) => q.options[1].label)
  const { reg, exec } = await setup({ mode: 'guarded', sensitiveApps: ['Stub'] }, { services: makeServices({ userQuestions: svc }) })
  const r1 = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  const r2 = await callWith(reg, exec, 'computer_click', { x: 11, y: 11 })
  check('I4 guarded 拒绝后不再询问、driver 未调用',
    r1.ok === false && r2.ok === false && svc.calls === 1 && !calls.some((c) => c.tool === 'click'),
    `calls=${svc.calls}`)
}
{
  const timeoutSvc = { calls: 0, async ask() { timeoutSvc.calls++; const e = new Error('timed out'); e.code = 'ASK_TIMED_OUT'; throw e } }
  const { reg, exec } = await setup(
    { mode: 'guarded', sensitiveApps: ['Stub'], approvalTimeoutMs: 1234 },
    { services: makeServices({ userQuestions: timeoutSvc }) },
  )
  const r1 = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  const r2 = await callWith(reg, exec, 'computer_click', { x: 11, y: 11 })
  check('I4b guarded 审批超时 fail-closed、不缓存、driver 未调用',
    r1.ok === false && r2.ok === false
      && /policy_approval_timeout/.test(String(r1.result)) && /policy_approval_timeout/.test(String(r2.result))
      && timeoutSvc.calls === 2 && !calls.some((c) => c.tool === 'click'),
    `calls=${timeoutSvc.calls} ${String(r1.result).slice(0, 90)}`)
}
{
  const subAgent = { id: 'policy-sub', session: { header: { origin: 'subagent' } } }
  const { reg, exec } = await setup({}, { agent: subAgent })
  const r = await callWith(reg, exec, 'computer_hover', { x: 1, y: 1, real: true })
  check('I5 子 Agent 真实指针默认拒绝且未调用 move_cursor',
    r.ok === false && /policy_subagent_pointer/.test(String(r.result)) && !calls.some((c) => c.tool === 'move_cursor'),
    String(r.result).slice(0, 80))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_click', { x: 500, y: 500, relative: true })
  const clickCall = calls.find((c) => c.tool === 'click')
  check('I6 relative 坐标换算为窗口截图 px',
    r.ok === true && clickCall?.args.x === 400 && clickCall?.args.y === 300,
    JSON.stringify(clickCall?.args || {}))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_hover', { x: 500, y: 500, relative: true })
  const move = calls.find((c) => c.tool === 'move_cursor')
  check('I7 hover relative 坐标换算',
    r.ok === true && move?.args.x === 400 && move?.args.y === 300,
    JSON.stringify(move?.args || {}))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_click', { x: 1, y: 1, relative: true, from_zoom: true })
  check('I8 relative 与 from_zoom 互斥',
    r.ok === false && /relative_from_zoom_conflict/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 80))
}
{
  const { reg, exec } = await setup({}, { services: makeServices({ computerUse: { providerName: 'dsh-cua' } }) })
  const r = await callWith(reg, exec, 'computer_do', { action: 'status' })
  check('I9 status 含策略与 provider 冲突提示（含 alpha/rc 系统输入默认与边界）',
    r.ok === true && /策略：auto/.test(String(r.result)) && /Provider：dsh-cua/.test(String(r.result))
      && /ui-cua\.enabled: false/.test(String(r.result))
      && /0\.4\.0-alpha\.1/.test(String(r.result)) && /0\.4\.0-rc\.1/.test(String(r.result))
      && /blockSystemInput: true/.test(String(r.result))
      && /hostWindowGuard/.test(String(r.result)),
    String(r.result).slice(0, 260))
}
{
  const { reg, exec } = await setup({}, { services: makeServices({ computerUse: { providerName: '' } }) })
  const r = await callWith(reg, exec, 'computer_do', { action: 'status' })
  check('I9b status 无有效 provider 时不输出冲突行',
    r.ok === true && !/Provider：/.test(String(r.result)),
    String(r.result).slice(0, 120))
}
{
  const services = makeServices({
    llm: {
      async resolveModelInfo(provider, model) { return { provider, id: model, inputModalities: ['text'] } },
      async * stream() {},
    },
  })
  const agent = { id: 'policy-img', options: { provider: 'p', model: 'm' }, session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) } }
  const { reg, exec } = await setup({}, { services, agent })
  const r = await callWith(reg, exec, 'screen_zoom', { window_id: 7, x1: 0, y1: 0, x2: 100, y2: 100 })
  check('I10 图像预检错误码',
    r.ok === false && /model_image_unsupported/.test(String(r.result)),
    String(r.result).slice(0, 100))
}
{
  const { reg, exec } = await setup({ subagents: { delegation: 'deny' } })
  const r = await callWith(reg, exec, 'computer_task', { goal: 'x' })
  check('I11 delegation deny 拒绝委派',
    r.ok === false && /policy_delegation_denied/.test(String(r.result)),
    String(r.result).slice(0, 80))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_click', { x: 0, y: 0, relative: true })
  const clickCall = calls.find((c) => c.tool === 'click')
  check('I12 relative 0 → 窗口左上角',
    r.ok === true && clickCall?.args.x === 0 && clickCall?.args.y === 0,
    JSON.stringify(clickCall?.args || {}))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_click', { x: 999, y: 999, relative: true })
  const clickCall = calls.find((c) => c.tool === 'click')
  check('I13 relative 999 → 窗口右下边界',
    r.ok === true && clickCall?.args.x === 799 && clickCall?.args.y === 599,
    JSON.stringify(clickCall?.args || {}))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_click', { x: 1000, y: 10, relative: true })
  check('I14 relative 越界拒绝且未调用驱动',
    r.ok === false && /relative_coordinate_invalid/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 100))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_double_click', { x: 500, y: 500, relative: true })
  const clickCall = calls.find((c) => c.tool === 'click' && c.args.count === 2)
  check('I15 double_click relative 换算',
    r.ok === true && clickCall?.args.x === 400 && clickCall?.args.y === 300,
    JSON.stringify(clickCall?.args || {}))
}
{
  const { reg, exec } = await setup({})
  const r = await callWith(reg, exec, 'computer_right_click', { x: 500, y: 500, relative: true })
  const clickCall = calls.find((c) => c.tool === 'click' && c.args.button === 'right')
  check('I16 right_click relative 换算',
    r.ok === true && clickCall?.args.x === 400 && clickCall?.args.y === 300,
    JSON.stringify(clickCall?.args || {}))
}
{
  const { reg, exec } = await setup({ systemInput: 'deny' })
  const r = await callWith(reg, exec, 'computer_click', { x: 10, y: 10, foreground: true })
  check('I17 systemInput=deny 拒绝前台点击且零派发',
    r.ok === false && /policy_system_input_denied/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 100))
  const bg = await callWith(reg, exec, 'computer_click', { x: 10, y: 10 })
  check('I18 systemInput=deny 后台点击仍放行',
    bg.ok === true && calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'background'),
    String(bg.result).slice(0, 100))
  const key = await callWith(reg, exec, 'computer_key', { key: 'ctrl+c' })
  check('I19 systemInput=deny 组合键零派发', key.ok === false && /policy_system_input_denied/.test(String(key.result))
    && !calls.some((c) => c.tool === 'hotkey'), String(key.result).slice(0, 100))
}
{
  const svc = questionsStub((q) => q.options[0].label)
  const { reg, exec } = await setup({ systemInput: 'ask' }, { services: makeServices({ userQuestions: svc }) })
  const r1 = await callWith(reg, exec, 'computer_click', { x: 10, y: 10, foreground: true })
  const r2 = await callWith(reg, exec, 'computer_click', { x: 11, y: 11, foreground: true })
  check('I20 systemInput=ask 批准后放行且只问一次',
    r1.ok === true && r2.ok === true && svc.calls === 1 && calls.filter((c) => c.tool === 'click').length >= 2,
    `calls=${svc.calls}`)
}
{
  const svc = questionsStub((q) => q.options[1].label)
  const { reg, exec } = await setup({ systemInput: 'ask' }, { services: makeServices({ userQuestions: svc }) })
  const r = await callWith(reg, exec, 'computer_click', { x: 10, y: 10, foreground: true })
  check('I21 systemInput=ask 拒绝后零派发',
    r.ok === false && /policy_approval_denied/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 100))
}
{
  const subAgent = { id: 'policy-sys-sub', session: { header: { origin: 'subagent' } } }
  const { reg, exec } = await setup({ systemInput: 'ask' }, { agent: subAgent })
  const r = await callWith(reg, exec, 'computer_click', { x: 10, y: 10, foreground: true })
  check('I22 子 Agent 在 systemInput=ask 下被拒且零派发',
    r.ok === false && /policy_subagent_system_input/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 100))
}

cleanupWork(work)
console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
