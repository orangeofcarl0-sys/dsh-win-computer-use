/**
 * autonomy.systemInput 端到端契约测试（真实 pipeline/cuaDeliver/foreground + 假 transport）。
 *
 * 覆盖：
 *  - 默认 auto 行为不变；deny 对显式前台/组合键/真实指针/私有拖拽零派发且保留快照；
 *  - deny 仍允许后台 UIA 动作与窗口激活（computer_activate / app_launch bring_to_front）；
 *  - deliveryMode=auto 的后台不可用时，deny 禁止 L2/L3 升级，ask 按会话审批；
 *  - L1 未验证（可能已发送）触发 L3 时策略拒绝不得误标 not_sent；
 *  - 严格前置激活失败 → SYSTEM_INPUT_ACTIVATION_FAILED / actionSent:false / not_sent / reobserve，
 *    保留快照与批准缓存，不发送动作；已尝试 L1/L2 的路径不冒充 not_sent。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  makeWorkCopy, loadPlugin, makeServices, makeCtx, makeChecks, cleanupWork,
} from './lib/harness.mjs'

const work = makeWorkCopy('system-input')
// 防止任何路径意外 spawn 真 PowerShell helper。
writeFileSync(join(work, 'lib', 'privateDrag.js'), `
export const calls = []
export async function privateDrag(req) {
  calls.push(req)
  return { ok: true, sent: 12, foregroundRestored: true, stuckButton: false, stuckModifiers: '', cleanupOk: true }
}
export function stopPrivateDrag() {}
`)

const cua = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const snapshotMod = await import(pathToFileURL(join(work, 'lib', 'snapshot.js')).href)
const runtimeMod = await import(pathToFileURL(join(work, 'lib', 'runtimeState.js')).href)
const receiptMod = await import(pathToFileURL(join(work, 'lib', 'receipt.js')).href)
const priv = await import(pathToFileURL(join(work, 'lib', 'privateDrag.js')).href)
const pluginModule = await import(pathToFileURL(join(work, 'index.js')).href)
const plugin = pluginModule.default
const { check, state } = makeChecks()
const { ACTION_META } = receiptMod

const testDir = dirname(fileURLToPath(import.meta.url))
const legacyWindow = JSON.parse(readFileSync(join(testDir, 'fixtures', 'driver', 'legacy.window.json'), 'utf8'))
const windowsFixture = JSON.parse(readFileSync(join(testDir, 'fixtures', 'driver', 'windows.json'), 'utf8'))
// 统一 app_name 为纯名称，避免 allowedApps 把 .exe 当作路径项。
const windowList = {
  ...windowsFixture,
  windows: windowsFixture.windows.map((w, i) => (i === 0 ? { ...w, app_name: 'Stub', title: 'S4 Shape' } : w)),
  _legacy_windows: windowsFixture._legacy_windows?.map((w, i) => (i === 0 ? { ...w, title: 'S4 Shape' } : w)),
}
const metaOf = (r) => r && typeof r === 'object' ? r[ACTION_META] : undefined

const calls = []
let behavior = {}
function resetBehavior() {
  behavior = {
    backgroundUnavailable: false,
    backgroundUnverified: false,
    foregroundUnavailable: false,
    bringFails: false,
  }
}
resetBehavior()

function installTransport() {
  cua.__setTransportForTests({
    bin: 'fake-cua',
    calls,
    async runOnce(argv) {
      if (argv[0] === '--version') return { code: 0, stdout: 'cua-driver 0.23.2\n', stderr: '' }
      if (argv[0] === 'status') return { code: 0, stdout: 'contract: 0.8.0\nSDK: 0.8.0', stderr: '' }
      return { code: 1, stdout: '', stderr: 'unknown' }
    },
    async rawCall(tool, args = {}) {
      calls.push({ tool, args })
      switch (tool) {
        case 'check_permissions':
          return { elevated: false, integrity_level: 'medium', uia: true, post_message: true }
        case 'list_windows':
          return windowList
        case 'get_window_state':
          return legacyWindow
        case 'get_desktop_state':
          return { screenshot_width: 1056, screenshot_height: 797 }
        case 'bring_to_front':
          if (behavior.bringFails) return { ok: false, error: 'foreground_unavailable: target not foreground', code: 'foreground_unavailable', effect: 'refused' }
          return { ok: true, effect: 'confirmed', previous_fg_hwnd: 99, now_fg_hwnd: 7 }
        case 'click':
        case 'drag':
        case 'scroll':
        case 'type_text':
        case 'press_key':
        case 'hotkey': {
          const mode = args.delivery_mode || 'background'
          if (mode === 'background' && behavior.backgroundUnavailable) {
            return { ok: false, effect: 'refused', code: 'background_unavailable', escalation: { recommended: 'foreground' } }
          }
          if (mode === 'background' && behavior.backgroundUnverified) {
            return { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }
          }
          if (mode === 'foreground' && behavior.foregroundUnavailable) {
            return { ok: false, effect: 'refused', code: 'foreground_unavailable', reason: 'not foreground' }
          }
          return { ok: true, effect: 'confirmed', delivery: { mode } }
        }
        case 'launch_app':
          return {
            pid: 42, running: true,
            windows: [{ window_id: 7, pid: 42, title: 'S4 Shape', app_name: 'probe.exe', is_on_screen: true, minimized: false }],
          }
        case 'move_cursor':
          return { ok: true, effect: 'confirmed' }
        default:
          return { ok: true, effect: 'confirmed' }
      }
    },
  })
}

function questionsStub(label) {
  const svc = {
    calls: 0,
    requests: [],
    async ask(req) {
      svc.calls++
      svc.requests.push(req)
      const q = req?.questions?.[0]
      return { answers: [{ id: q?.id, selected: [typeof label === 'function' ? label(q) : label] }] }
    },
  }
  return svc
}
// 返回每个问题第一个选项（允许本会话）
const approveAll = questionsStub((q) => q?.options?.[0]?.label)
const rejectAll = questionsStub((q) => q?.options?.[1]?.label)

const baseConfig = {
  ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
  deliveryMode: 'auto', surfaceMode: 'dispatcher', actionGuard: 'off',
  nativeImage: 'auto', cursorMotion: 'off', inputGapMs: 0,
}

async function setup(overrides = {}, { services = makeServices(), agent } = {}) {
  calls.length = 0
  resetBehavior()
  priv.calls.length = 0
  installTransport()
  const { reg, ctx, exec } = makeCtx({ services, agent })
  plugin.apply(ctx, { ...baseConfig, ...overrides })
  const call = (name, args = {}) => {
    const direct = reg.get(name)
    if (direct) return direct.execute(args, exec)
    // 隐藏工具直接从定义表取（保留 ACTION_META symbol；dispatcher 路由会重建结果对象）。
    const all = new Map(pluginModule.toolDefinitions().map((d) => [d.name, d]))
    const def = all.get(name)
    if (!def) throw new Error(`tool not defined: ${name}`)
    return def.execute(args, exec)
  }
  const obs = await call('screen_observe', { window: 'S4 Shape' })
  if (!obs.ok) throw new Error(`observe failed: ${obs.result}`)
  calls.length = 0
  return { reg, ctx, exec, call }
}

const mainAgent = { id: 'si-main', session: { header: { origin: 'main' } } }
const subAgent = { id: 'si-sub', session: { header: { origin: 'subagent' } } }

// ── S1 默认 auto：显式前台保持既有行为 ───────────────────────────────
{
  const { call } = await setup({ autonomy: { systemInput: 'auto' } }, { agent: mainAgent })
  const r = await call('computer_click', { element: 0, foreground: true })
  check('S1 默认 auto 显式前台点击成功', r.ok === true && calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'foreground'),
    String(r.result).slice(0, 100))
}

// ── S2 deny：显式前台/组合键/修饰键/真实指针/私有拖拽零派发 ───────────
{
  const { call, exec } = await setup({ autonomy: { systemInput: 'deny' } }, { agent: mainAgent })
  const snapBefore = runtimeMod.runtimeFor(exec).snapshot
  let r = await call('computer_click', { element: 0, foreground: true })
  check('S2a deny 显式前台点击零派发且 not_sent/保留快照',
    r.ok === false && /policy_system_input_denied/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click')
      && metaOf(r)?.actionSent === false && metaOf(r)?.dispatchStatus === 'not_sent'
      && runtimeMod.runtimeFor(exec).snapshot === snapBefore && Boolean(snapBefore),
    JSON.stringify({ result: String(r.result).slice(0, 100), meta: metaOf(r) }))

  r = await call('computer_key', { key: 'ctrl+c' })
  check('S2b deny 组合键零派发', r.ok === false && /policy_system_input_denied/.test(String(r.result))
    && !calls.some((c) => c.tool === 'hotkey' || c.tool === 'press_key'), String(r.result).slice(0, 100))

  r = await call('computer_click', { element: 0, modifier: ['ctrl'] })
  check('S2c deny modifier 点击零派发', r.ok === false && /policy_system_input_denied/.test(String(r.result))
    && !calls.some((c) => c.tool === 'click'), String(r.result).slice(0, 100))

  r = await call('computer_hover', { x: 5, y: 5, real: true })
  check('S2d deny 真实指针零派发', r.ok === false && /policy_system_input_denied/.test(String(r.result))
    && !calls.some((c) => c.tool === 'move_cursor'), String(r.result).slice(0, 100))

  r = await call('computer_drag', { from_x: 10, from_y: 10, to_x: 20, to_y: 20, dwell_ms: 100 })
  check('S2e deny 私有拖拽零派发', r.ok === false && /policy_system_input_denied/.test(String(r.result))
    && priv.calls.length === 0 && !calls.some((c) => c.tool === 'drag'), String(r.result).slice(0, 100))

  // 后台 UIA/虚拟悬停/单键仍可用
  r = await call('computer_click', { element: 0 })
  check('S2f deny 后台 UIA 点击仍允许',
    r.ok === true && calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'background'),
    String(r.result).slice(0, 100))

  r = await call('computer_key', { key: 'a' })
  check('S2g deny 单键仍允许', r.ok === true && calls.some((c) => c.tool === 'press_key'), String(r.result).slice(0, 100))

  r = await call('computer_hover', { x: 5, y: 5 })
  check('S2h deny 虚拟悬停仍允许', r.ok === true && calls.some((c) => c.tool === 'move_cursor' && c.args.scope === 'window'),
    String(r.result).slice(0, 100))
}

// ── S3 deny 不拦截窗口激活/焦点管理与 deliveryMode=foreground 拒绝 ────
{
  const { call } = await setup({ autonomy: { systemInput: 'deny' } }, { agent: mainAgent })
  let r = await call('computer_activate', { window_id: 7, pid: 42 })
  check('S3a deny 仍允许 computer_activate', r.ok === true && calls.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 7),
    String(r.result).slice(0, 100))
  calls.length = 0
  r = await call('app_launch', { name: 'Stub', bring_to_front: true })
  check('S3b deny 仍允许 app_launch(bring_to_front)',
    r.ok === true && calls.some((c) => c.tool === 'launch_app') && calls.some((c) => c.tool === 'bring_to_front'),
    String(r.result).slice(0, 100))
}
{
  const { call } = await setup({ autonomy: { systemInput: 'deny' }, deliveryMode: 'foreground' }, { agent: mainAgent })
  const r = await call('computer_click', { element: 0 })
  check('S3c deliveryMode=foreground + deny 直接拒绝而非静默降级',
    r.ok === false && /policy_system_input_denied/.test(String(r.result)) && !calls.some((c) => c.tool === 'click'),
    String(r.result).slice(0, 100))
}

// ── S4 auto 后台不可用：deny 禁止自动升级且零派发 ─────────────────────
{
  const { call, exec } = await setup({ autonomy: { systemInput: 'deny' } }, { agent: mainAgent })
  behavior.backgroundUnavailable = true
  const r = await call('computer_click', { element: 0 })
  check('S4a auto+deny 禁止 L2 自动升级（零派发 / not_sent / 保留快照）',
    r.ok === false && /policy_system_input_denied/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'foreground')
      && metaOf(r)?.actionSent === false && metaOf(r)?.dispatchStatus === 'not_sent'
      && Boolean(runtimeMod.runtimeFor(exec).snapshot),
    JSON.stringify({ result: String(r.result).slice(0, 120), calls: calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`), meta: metaOf(r) }))
}

// ── S5 auto 后台 unverified：策略拒绝不得误标 not_sent ─────────────────
{
  const { call } = await setup({ autonomy: { systemInput: 'deny' } }, { agent: mainAgent })
  behavior.backgroundUnverified = true
  // 坐标点击（无 element_token 且非 accessibility/uia 路由）才允许 unverifiable → L3 升级；已确认发送的动作有意不重试。
  const r = await call('computer_click', { x: 10, y: 10 })
  check('S5 auto+deny 阻止 unverified 升级但保留 possibly_sent 语义',
    r.ok === true && metaOf(r)?.actionSent === true && metaOf(r)?.dispatchStatus === 'possibly_sent'
      && /系统输入策略阻止自动前台升级/.test(String(r.result))
      && !calls.some((c) => c.tool === 'bring_to_front'),
    JSON.stringify({ result: String(r.result).slice(0, 140), meta: metaOf(r), calls: calls.map((c) => c.tool) }))
}

// ── S6 auto 后台不可用 + ask：批准一次后升级；拒绝则零派发 ────────────
{
  const svc = questionsStub((q) => q?.options?.[0]?.label)
  const { call } = await setup({ autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: svc }), agent: mainAgent })
  behavior.backgroundUnavailable = true
  const r = await call('computer_click', { element: 0 })
  check('S6a auto+ask 批准后执行 L2 升级且只问一次',
    r.ok === true && svc.calls === 1 && svc.requests[0]?.questions?.[0]?.id === 'cua-policy-system-input'
      && calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'foreground'),
    JSON.stringify({ calls: svc.calls, result: String(r.result).slice(0, 100), callsSeen: calls.map((c) => c.tool) }))
  calls.length = 0
  const r2 = await call('computer_click', { element: 0, foreground: true })
  check('S6b 已批准缓存覆盖后续显式系统输入（不再问）',
    r2.ok === true && svc.calls === 1, `asks=${svc.calls}`)
}
{
  const svc = questionsStub((q) => q?.options?.[1]?.label)
  const { call } = await setup({ autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: svc }), agent: mainAgent })
  behavior.backgroundUnavailable = true
  const r = await call('computer_click', { element: 0 })
  check('S6c auto+ask 拒绝后零派发 not_sent',
    r.ok === false && svc.calls === 1 && /policy_approval_denied/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'foreground')
      && metaOf(r)?.actionSent === false && metaOf(r)?.dispatchStatus === 'not_sent',
    JSON.stringify({ result: String(r.result).slice(0, 120), meta: metaOf(r) }))
}
{
  const svc = questionsStub((q) => q?.options?.[0]?.label)
  const { call } = await setup({ autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: svc }), agent: subAgent })
  const r = await call('computer_click', { element: 0, foreground: true })
  check('S6d 子 Agent 在 ask 下不能请求/继承系统输入',
    r.ok === false && svc.calls === 0 && /policy_subagent_system_input/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click'),
    JSON.stringify({ result: String(r.result).slice(0, 100), calls: svc.calls }))
}

// ── S7 严格前置激活失败：未发送 / not_sent / reobserve / 保留快照与批准 ─
{
  const svc = questionsStub((q) => q?.options?.[0]?.label)
  const { call, exec } = await setup({ autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: svc }), agent: mainAgent })
  behavior.bringFails = true
  const snapBefore = runtimeMod.runtimeFor(exec).snapshot
  const r = await call('computer_click', { element: 0, foreground: true })
  const meta = metaOf(r)
  check('S7a 批准后严格前置失败 → 专用错误/零派发/not_sent/reobserve/保留快照',
    r.ok === false && /\[system_input_activation_failed\]/.test(String(r.result))
      && meta?.code === 'SYSTEM_INPUT_ACTIVATION_FAILED'
      && meta?.actionSent === false && meta?.dispatchStatus === 'not_sent' && meta?.retry === 'reobserve'
      && !calls.some((c) => c.tool === 'click')
      && runtimeMod.runtimeFor(exec).snapshot === snapBefore && Boolean(snapBefore),
    JSON.stringify({ result: String(r.result).slice(0, 160), meta, calls: calls.map((c) => c.tool) }))
  check('S7b 严格前置失败保留批准缓存（再次调用不重复询问）',
    svc.calls === 1, `asks=${svc.calls}`)
  // 前置仍失败但已批准：第二次调用不应再次询问，仍返回专用错误
  const r2 = await call('computer_click', { element: 0, foreground: true })
  check('S7c 重复调用仍 fail-closed 且不重复询问',
    r2.ok === false && /\[system_input_activation_failed\]/.test(String(r2.result)) && svc.calls === 1,
    JSON.stringify({ result: String(r2.result).slice(0, 100), asks: svc.calls }))
}

// ── S8 已尝试 L1/L2 后 L3 前置失败：不冒充 not_sent ───────────────────
{
  const { call } = await setup({ autonomy: { systemInput: 'auto' } }, { agent: mainAgent })
  behavior.backgroundUnavailable = true
  behavior.foregroundUnavailable = true
  behavior.bringFails = true
  const r = await call('computer_click', { element: 0 })
  // L1 background_unavailable + L2 foreground_unavailable 都未发送 → 严格前置失败应 not_sent
  check('S8a L1/L2 均未发送时 L3 前置失败为 not_sent',
    r.ok === false && /\[system_input_activation_failed\]/.test(String(r.result))
      && metaOf(r)?.actionSent === false && metaOf(r)?.dispatchStatus === 'not_sent',
    JSON.stringify({ result: String(r.result).slice(0, 140), meta: metaOf(r), calls: calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`) }))
}
{
  const { call } = await setup({ autonomy: { systemInput: 'auto' } }, { agent: mainAgent })
  behavior.backgroundUnverified = true
  behavior.bringFails = true
  const r = await call('computer_click', { x: 10, y: 10 })
  check('S8b L1 unverified 后 L3 前置失败保留 possibly_sent',
    r.ok === true && metaOf(r)?.actionSent === true && metaOf(r)?.dispatchStatus === 'possibly_sent'
      && /系统输入严格前置失败/.test(String(r.result))
      && !calls.some((c) => c.tool === 'click' && c.args.delivery_mode === 'foreground'),
    JSON.stringify({ result: String(r.result).slice(0, 140), meta: metaOf(r), calls: calls.map((c) => `${c.tool}:${c.args?.delivery_mode || ''}`) }))
}

cleanupWork(work)
console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
