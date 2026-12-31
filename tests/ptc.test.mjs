/**
 * PTC 桥接测试（ptcBridge=off/on、raw 协议、facade、能力诊断、策略继承）。
 *
 * 用受控 cua.js 桩，不碰真实桌面。
 */
import { join } from 'node:path'
import { writeFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { EventEmitter } from 'node:events'
import { pathToFileURL } from 'node:url'
import {
  makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks, cleanupWork, validateSchema,
} from './lib/harness.mjs'

const work = makeWorkCopy('ptc')

// native.js 是测试桩：不启动真实 PowerShell；show/scroll 的协议映射由这里控制。
writeFileSync(join(work, 'lib', 'ptc', 'native.js'), `
export async function showWindow(payload) {
  globalThis.__ptcShowCall = { ...payload }
  const mode = process.env.CUA_STUB_SHOW || ''
  if (mode === 'window_not_found') return { ok: false, code: 'window_not_found', error: 'window gone' }
  if (mode === 'uipi') return { ok: false, code: 'uipi', error: 'UIPI blocked' }
  if (mode === 'secure_desktop') return { ok: false, code: 'secure_desktop', error: 'secure desktop' }
  if (mode === 'unavailable') return { ok: false, code: 'unavailable', error: 'no helper' }
  if (mode === 'boom') return { ok: false, code: 'weird', error: 'boom' }
  if (mode === 'foreground') {
    return { ok: true, dispatched: true, windowId: payload.hwnd, foregroundChanged: true, effect: 'confirmed' }
  }
  if (mode === 'incomplete') {
    return { ok: true, dispatched: true, windowId: payload.hwnd, foregroundChanged: false,
      effect: 'unverifiable', warning_code: 'show_incomplete', minimized: true, visible: false }
  }
  return { ok: true, dispatched: true, windowId: payload.hwnd, foregroundChanged: false,
    effect: 'confirmed', minimized: false, visible: true }
}
export async function scrollAt(args) {
  globalThis.__ptcScrollCall = { ...args }
  const mode = process.env.CUA_STUB_SCROLL || ''
  if (mode === 'no_pattern') return { ok: false, code: 'no_scroll_pattern', error: 'no UIA ScrollPattern' }
  if (mode === 'not_scrollable') return { ok: false, code: 'not_scrollable', error: 'not scrollable' }
  if (mode === 'point_not_in_target') return { ok: false, code: 'point_not_in_target', error: 'point elsewhere' }
  if (mode === 'no_element') return { ok: false, code: 'no_element', error: 'no element' }
  if (mode === 'window_not_found') return { ok: false, code: 'window_not_found', error: 'window gone' }
  if (mode === 'pid_mismatch') return { ok: false, code: 'pid_mismatch', error: 'pid mismatch' }
  if (mode === 'timeout') return { ok: false, code: 'timeout', error: 'timeout' }
  if (mode === 'partial') return { ok: false, code: 'scroll_partial', error: 'partial', scrolled: 2 }
  if (mode === 'moved_false') {
    return { ok: false, code: 'scroll_no_effect', error: 'no effect', moved: false,
      axisMoved: { h: null, v: false },
      percentBefore: { h: -1, v: 0 }, percentAfter: { h: -1, v: 0 } }
  }
  if (mode === 'moved_null') {
    return { ok: true, code: 'scroll_unverified', moved: null,
      axisMoved: { h: null, v: null },
      percentBefore: { h: -1, v: -1 }, percentAfter: { h: -1, v: -1 } }
  }
  if (mode === 'subtree') {
    return { ok: false, code: 'no_scroll_pattern_in_subtree', error: 'no candidate',
      diagnostics: { scan: { visited: 10, sawSubtreePattern: true } } }
  }
  if (mode === 'moved_true') {
    return { ok: true, code: 'ok', moved: true, role: 'Pane', name: 'ScrollArea', source: 'subtree',
      attempted: 2, scrolled: 2,
      axisMoved: { h: null, v: true },
      percentBefore: { h: -1, v: 0 }, percentAfter: { h: -1, v: 10 } }
  }
  if (mode === 'unavailable') return { ok: false, code: 'unavailable', error: 'no helper' }
  if (mode === 'unavailable') return { ok: false, code: 'unavailable', error: 'no helper' }
  if (mode === 'scroll_failed') return { ok: false, code: 'scroll_failed', error: 'helper failed' }
  return { ok: true, scrolled: Math.max(Math.abs(args.deltaX), Math.abs(args.deltaY)) }
}
export function stopNativeUia() {}
export async function selectTextAt(args) {
  globalThis.__ptcTextCall = { ...args }
  const mode = process.env.CUA_STUB_TEXT || ''
  if (mode === 'missing') return { ok: false, code: 'text_pattern_missing', error: 'no text pattern' }
  if (mode === 'notfound') return { ok: false, code: 'text_not_found', error: 'not found' }
  if (mode === 'timeout') return { ok: false, code: 'timeout', error: 'timeout' }
  return {
    ok: true, code: 'ok', source: 'subtree', selectionType: args.selectionType || 'text',
    selectedText: args.text, role: 'Edit', name: 'body',
  }
}
`)

writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'ptc'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) { return Boolean(v && v.effect === 'unverifiable') }
export function deliveryFailure() { return null }

const PNG1x1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
const W1 = { pid: 4242, window_id: 77, app_name: 'Notepad', title: 'untitled - Notepad',
  bounds: { x: 100, y: 100, width: 800, height: 600 }, is_on_screen: true, minimized: false, z_index: 5 }
const W2 = { pid: 4242, window_id: 78, app_name: 'Notepad', title: 'second - Notepad',
  bounds: { x: 200, y: 200, width: 640, height: 480 }, is_on_screen: true, minimized: false, z_index: 3 }
const W3 = { pid: 5151, window_id: 91, app_name: 'Widget', title: 'Widget',
  bounds: { x: 300, y: 300, width: 500, height: 400 }, is_on_screen: true, minimized: false, z_index: 1 }
const W4 = { pid: 4243, window_id: 80, app_name: 'Mini', title: 'Mini',
  bounds: { x: 500, y: 500, width: 400, height: 300 }, is_on_screen: true, minimized: true, z_index: 1 }
const ELEMENTS = [
  { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save',
    frame: { x: 120, y: 150, w: 60, h: 24 }, enabled: true, actions: ['Invoke'] },
  { element_index: 1, element_token: 'tok-1', role: 'Edit', label: 'body', value: 'hello',
    frame: { x: 140, y: 240, w: 300, h: 30 }, enabled: true, actions: ['ValuePattern.SetValue', 'TextPattern'] },
  { element_index: 2, element_token: 'tok-2', role: 'Pane', label: 'Canvas',
    frame: { x: 200, y: 300, w: 200, h: 100 }, enabled: true, actions: [] },
  { element_index: 3, element_token: 'tok-3', role: 'Edit', label: 'DriverValue', value: 'x',
    frame: { x: 240, y: 340, w: 200, h: 30 }, enabled: true, actions: ['set_value'] },
]
const APPS = [
  { name: 'Notepad', pid: 4242, running: true, active: true, bundle_id: null, launch_path: null },
  { name: 'Widget', pid: 0, running: false, active: false, bundle_id: 'C:\\\\Widget\\\\widget.exe',
    launch_path: 'C:\\\\Widget\\\\widget.exe' },
  { name: 'Twin', pid: 6001, running: true, active: false, bundle_id: null, launch_path: null },
  { name: 'Twin', pid: 6002, running: true, active: false, bundle_id: null, launch_path: null },
  { name: 'Mini', pid: 4243, running: true, active: false, bundle_id: null, launch_path: null },
  { name: 'Tool', pid: 7001, running: true, active: false, bundle_id: 'C:\\\\Tool\\\\tool.exe',
    launch_path: 'C:\\\\Tool\\\\tool.exe' },
]

export async function cuaCall(tool, args = {}) {
  globalThis.__ptcCalls = globalThis.__ptcCalls || []
  globalThis.__ptcCalls.push({ tool, args: { ...args } })
  if (typeof globalThis.__ptcHooks?.before === 'function') await globalThis.__ptcHooks.before(tool, args)
  const extra = process.env.CUA_STUB_PTC_EXTRA === '1'
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
  if (tool === 'list_apps') return { apps: extra ? APPS : APPS.slice(0, 4) }
  if (tool === 'list_windows') {
    const all = extra ? [W1, W2, W3, W4] : [W1, W2, W3]
    return { windows: args.pid ? all.filter((w) => Number(w.pid) === Number(args.pid)) : all }
  }
  if (tool === 'get_window_state') {
    const one = [W1, W2, W3, W4].find((w) => Number(w.window_id) === Number(args.window_id)) || W1
    const captureOnly = args.include_accessibility_tree === false && args.include_screenshot === true
    if (captureOnly && process.env.CUA_STUB_CAPTURE === 'none') {
      return {
        window: one, elements: [], element_count: 0, total_element_count: 0,
        screenshot_width: 0, screenshot_height: 0, snapshot_id: 'capture-only',
      }
    }
    const resized = captureOnly && process.env.CUA_STUB_CAPTURE === 'dims'
    const edited = process.env.CUA_STUB_PTC_EDIT === 'unverifiable' && globalThis.__ptcEdited !== undefined
    const extraPassword = process.env.CUA_STUB_PASSWORD === '1'
      ? [{ element_index: 4, element_token: 'tok-4', role: 'Edit', label: 'Password', value: '',
        is_password: true, frame: { x: 160, y: 300, w: 200, h: 30 }, enabled: true,
        actions: ['TextPattern'] }]
      : []
    const baseElements = edited
      ? ELEMENTS.map((e) => (e.element_index === 1 ? { ...e, value: String(globalThis.__ptcEdited) } : e))
      : ELEMENTS
    const elements = baseElements.concat(extraPassword)
    return {
      window: one, elements, element_count: elements.length, total_element_count: elements.length,
      screenshot_png_b64: PNG1x1, screenshot_mime_type: 'image/png',
      screenshot_width: resized ? 640 : one.bounds.width,
      screenshot_height: resized ? 480 : one.bounds.height,
      snapshot_id: 's00000001',
    }
  }
  if (tool === 'launch_app') return { pid: 5151, running: true, windows: [W3] }
  if (tool === 'click' && process.env.CUA_STUB_PTC_CLICK === 'refused') {
    return { ok: false, effect: 'refused', code: 'element_not_visible', error: 'element not visible' }
  }
  if (tool === 'click' && process.env.CUA_STUB_PTC_CLICK === 'unverified') {
    return { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }
  }
  if (tool === 'press_key' && process.env.CUA_STUB_PTC_PRESS === 'advisory') {
    return {
      delivery: { mode: 'background' }, effect: 'unverifiable',
      escalation: { reason: 'delivery_failed', target: 'foreground' }, route: 'synthetic_events',
      hint: 'The key was sent but its effect is not confirmed.',
      summary: 'Sent a via PostMessage (not verified).',
    }
  }
  if (tool === 'set_value' && process.env.CUA_STUB_PTC_EDIT === 'unverifiable') {
    globalThis.__ptcEdited = args.value
    return { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }
  }
  if (tool === 'clipboard_write') return { ok: true, supported: true }
  if (tool === 'clipboard_read') return { ok: true, supported: true, text: '' }
  if (tool === 'get_desktop_state') return {
    screenshot_png_b64: PNG1x1, screenshot_mime_type: 'image/png', screenshot_width: 2560, screenshot_height: 1600,
  }
  if (tool === 'zoom') return { screenshot_png_b64: PNG1x1, width: 200, height: 150 }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver(tool, payload) {
  if (process.env.CUA_STUB_PTC_TIMEOUT === '1') {
    const err = new Error('stub timeout')
    err.kind = 'timeout'
    throw err
  }
  return { value: await cuaCall(tool, payload), note: '' }
}
`)

const plugin = await loadPlugin(work)
const pluginMod = await import(pathToFileURL(join(work, 'index.js')).href)
const snapshotMod = await import(pathToFileURL(join(work, 'lib', 'snapshot.js')).href)
const runtimeMod = await import(pathToFileURL(join(work, 'lib', 'runtimeState.js')).href)
const { check, state } = makeChecks()
const t = await import('@deepseek-ai/dsh-tools')

function session(overrides = {}, { services, agent } = {}) {
  const agentInfo = agent || {
    id: `ptc-${Math.random()}`,
    options: { provider: 'p', model: 'm' },
    session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
  }
  const { reg, ctx, exec, registrations } = makeCtx({
    services: services || makeServices(),
    agent: agentInfo,
  })
  plugin.apply(ctx, {
    ttlMs: 60000,
    maxElements: 120,
    observeDedup: 'off',
    passwordScan: 'off',
    deliveryMode: 'auto',
    ptcBridge: 'off',
    ...overrides,
  })
  return { reg, ctx, exec, registrations }
}

/** 临时环境变量；无论成功/失败都恢复，避免跨 section 污染。 */
async function withEnv(name, value, fn) {
  const prev = process.env[name]
  process.env[name] = value
  try {
    return await fn()
  } finally {
    if (prev === undefined) delete process.env[name]
    else process.env[name] = prev
  }
}

const call = (s, name, args = {}) => {
  const def = s.reg.get(name) || [...s.reg.values()].find((d) => d.name === name)
  if (!def) return Promise.resolve({ ok: false, result: `[not-registered] ${name}` })
  return def.execute(args, s.exec)
}

async function cuaCall(s, method, params = {}) {
  const def = s.reg.get('computer_cua')
  if (!def) throw new Error('computer_cua 未注册')
  try {
    return await def.execute({ method, params }, s.exec)
  } catch (error) {
    return { __error: error }
  }
}

function errorCode(result) {
  return result?.__error?.code || ''
}

// ── A. 默认 off ──────────────────────────────────────────────────────
{
  const s = session()
  check('A1 off：仍只注册 computer_do + screen_observe', [...s.reg.keys()].sort().join(',') === 'computer_do,screen_observe', [...s.reg.keys()].join(','))
  check('A2 off：toolDefinitions 仍是 25', pluginMod.toolDefinitions().length === 25, String(pluginMod.toolDefinitions().length))
  check('A3 off：computer_cua 不存在', !s.reg.has('computer_cua'))
}

// ── B. on：注册与 schema ─────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const cua = s.reg.get('computer_cua')
  check('B1 on：注册 computer_cua', Boolean(cua))
  check('B2 on：直接可见 3 个', s.reg.size === 3, [...s.reg.keys()].join(','))
  check('B3 on：toolDefinitions = 26', pluginMod.toolDefinitions().length === 26, String(pluginMod.toolDefinitions().length))
  let schemaOk = true
  try { t.assertSupportedJsonSchema(cua.output.schema) } catch { schemaOk = false }
  check('B4 on：computer_cua 输出 schema 通过宿主断言', schemaOk)
  const cat = await call(s, 'computer_do', { action: 'catalog' })
  check('B5 on：catalog 仍 23，且不含 computer_cua', (cat.tools || []).length === 23 && !(cat.tools || []).includes('computer_cua'), String((cat.tools || []).length))
  const routed = await call(s, 'computer_do', { action: 'call', tool: 'computer_cua', args: { method: 'getCapabilities', params: {} } })
  check('B6 on：computer_do 不能路由 computer_cua', routed.ok === false && /未知工具/.test(routed.result), String(routed.result).slice(0, 80))
  const caps = await cuaCall(s, 'getCapabilities')
  check('B7 capabilities：methods 含 show/scroll/performAction/selectText', Array.isArray(caps.methods)
    && caps.methods.includes('screenshot') && caps.methods.includes('show')
    && caps.methods.includes('scroll') && caps.methods.includes('performAction')
    && caps.methods.includes('selectText') && !caps.methods.includes('sendKeyEvent'), JSON.stringify(caps.methods))
  check('B8 capabilities：缺口诊断只剩 sendKeyEvent',
    caps.methodSupport?.selectText?.status === 'core'
      && caps.methodSupport?.sendKeyEvent?.status === 'probe'
      && caps.methodSupport?.paste?.status === 'core'
      && caps.methodSupport?.launchApp?.status === 'core'
      && caps.methodSupport?.getActionSchema?.status === 'core'
      && caps.methodSupport?.show?.status === 'core'
      && caps.methodSupport?.scroll?.status === 'core'
      && caps.methodSupport?.performAction?.status === 'core',
    JSON.stringify({ show: caps.methodSupport?.show, scroll: caps.methodSupport?.scroll, performAction: caps.methodSupport?.performAction }))
  check('B9 capabilities：systemInput=true / systemPointer=true / appLevel=false',
    caps.systemInput === true && caps.systemPointer === true
      && caps.systemInputMode === 'foreground' && caps.appLevelAccessibility === false,
    JSON.stringify({ systemInput: caps.systemInput, systemPointer: caps.systemPointer, mode: caps.systemInputMode }))
  const sampleIssues = validateSchema(cua.output.schema, caps)
  check('B10 capabilities 值通过输出 schema', sampleIssues.length === 0, sampleIssues.join(' | '))
}

// ── B2. preset gating（host 只对 PTC Agent 声明 computer_cua）─────────
{
  const presets = { composedPreset: (ctx) => ctx?.preset }
  const s = session({ ptcBridge: 'on' }, { services: makeServices({ agentPresets: presets }) })
  const entry = s.registrations.find((r) => r.def.name === 'computer_cua')
  check('B11 agentPresets：computer_cua 注册带 when', typeof entry?.options?.when === 'function', JSON.stringify(entry?.options))
  check('B12 when：PTC preset 为 true', entry?.options?.when({ agent: { ctx: { preset: 'ptc' } } }) === true)
  check('B13 when：非 PTC preset 为 false', entry?.options?.when({ agent: { ctx: { preset: 'default' } } }) === false)
  check('B14 when：composedPreset 抛错 → false', entry?.options?.when({ agent: {} }) === false)
  const visibleFor = (preset) => s.registrations
    .filter((r) => !r.options?.when || r.options.when({ agent: { ctx: { preset } } }))
    .map((r) => r.def.name)
  check('B15 PTC 可见 / 非 PTC 不可见',
    visibleFor('ptc').includes('computer_cua') && !visibleFor('default').includes('computer_cua'),
    JSON.stringify({ ptc: visibleFor('ptc'), default: visibleFor('default') }))

  const standalone = session({ ptcBridge: 'on' })
  const standaloneEntry = standalone.registrations.find((r) => r.def.name === 'computer_cua')
  check('B16 无 agentPresets → when 恒 true（standalone 全局注册）',
    typeof standaloneEntry?.options?.when === 'function'
      && standaloneEntry.options.when({ agent: { id: 'x' } }) === true)

  const emptyPresets = session({ ptcBridge: 'on' }, { services: makeServices({ agentPresets: {} }) })
  const emptyEntry = emptyPresets.registrations.find((r) => r.def.name === 'computer_cua')
  check('B17 agentPresets 无 composedPreset → when 恒 true',
    typeof emptyEntry?.options?.when === 'function'
      && emptyEntry.options.when({ agent: { id: 'x' } }) === true)

  // Web 组合的加载顺序：apply 时服务还没挂载，when 调用时才出现。
  const lateServices = makeServices()
  const late = session({ ptcBridge: 'on' }, { services: lateServices })
  lateServices.agentPresets = presets
  const lateEntry = late.registrations.find((r) => r.def.name === 'computer_cua')
  check('B18 when 延迟解析 agentPresets（boot order）',
    typeof lateEntry?.options?.when === 'function'
      && lateEntry.options.when({ agent: { ctx: { preset: 'ptc' } } }) === true
      && lateEntry.options.when({ agent: { ctx: { preset: 'standard' } } }) === false)
}

// ── B19-B24. dsh 0.3：register 不再接受 when，改走 AgentToolRegistry ──
{
  const { AgentToolRegistry } = await import('@deepseek-ai/dsh-tools/pipeline')
  if (typeof AgentToolRegistry !== 'function') {
    check('B19 0.3 AgentToolRegistry 可用（当前依赖缺少该导出，B19-B24 未覆盖）', false, 'expected @deepseek-ai/dsh-tools >= 0.3')
  } else {
    const std = { id: 'std', ctx: { preset: 'standard' } }
    const ptc = { id: 'ptc', ctx: { preset: 'ptc' } }
    const agents = [std, ptc]
    const registrations = []
    const handlers = new Map()
    let included = null
    const services = {
      agentPresets: { composedPreset: (c) => c?.preset },
      agents: { list: () => agents, get: (id) => agents.find((a) => a.id === id) },
    }
    const ctx = {
      get: (n) => services[n],
      logger: { info() {}, error() {} },
      tools: {
        register(def, options = {}) { registrations.push({ def, options }); return () => {} },
        include(reg) { included = reg; return () => {} },
      },
      on(ev, fn) { handlers.set(ev, fn); return () => {} },
    }
    plugin.apply(ctx, {
      ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off', deliveryMode: 'auto', ptcBridge: 'on',
    })
    const names = (a) => included.getAll(a).map((d) => d.name)
    check('B19 0.3：computer_cua 走 AgentToolRegistry include', included instanceof AgentToolRegistry)
    check('B20 0.3：Standard agent 不可见 computer_cua', !names(std).includes('computer_cua'), names(std))
    check('B21 0.3：PTC agent 可见 computer_cua', names(ptc).includes('computer_cua'), names(ptc))
    check('B22 0.3：computer_cua 未走全局 register',
      !registrations.some((r) => r.def.name === 'computer_cua'), registrations.map((r) => r.def.name))
    const fresh = { id: 'fresh', ctx: { preset: 'ptc' } }
    agents.push(fresh)
    handlers.get('agent/created')?.({ agent: fresh })
    check('B23 0.3：新 PTC agent 创建后可见', names(fresh).includes('computer_cua'), names(fresh))
    std.ctx.preset = 'ptc'
    handlers.get('session/event')?.({ id: 'std' }, { type: 'agent-preset/selected' })
    check('B24 0.3：preset 切换后可见', names(std).includes('computer_cua'), names(std))
  }
}

// ── C. 应用/窗口/观察 ────────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const apps = await cuaCall(s, 'listApps')
  check('C1 listApps 只返回 running', Array.isArray(apps) && apps.length === 3 && apps.every((a) => a.pid > 0), JSON.stringify(apps))
  const found = await cuaCall(s, 'findApps', { query: 'widget' })
  check('C2 findApps 返回 installed', found.length === 1 && found[0].isRunning === false, JSON.stringify(found))
  const app = await cuaCall(s, 'getApp', { selector: 'Notepad' })
  check('C3 getApp 返回 pid handle', app.appHandle === 'pid:4242' && app.running === true, JSON.stringify(app))
  const ambiguous = await cuaCall(s, 'getApp', { selector: 'Twin' })
  check('C4 getApp 同名多实例 → APP_AMBIGUOUS', errorCode(ambiguous) === 'APP_AMBIGUOUS', errorCode(ambiguous) || JSON.stringify(ambiguous))
  const launched = await cuaCall(s, 'getApp', { selector: 'Widget' })
  check('C5 getApp stopped → launch_app', launched.appHandle === 'pid:5151', JSON.stringify(launched))
  const windows = await cuaCall(s, 'listWindows', { appHandle: 'pid:4242' })
  check('C6 listWindows bounds/isOnScreen', Array.isArray(windows) && windows.length === 2 && windows[0].bounds.width === 800 && windows[0].isOnScreen === true, JSON.stringify(windows))
  const st = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  check('C7 getState snapshotId/tree/windows', st.snapshotId === 's00000001' && /Save/.test(st.tree) && st.windows.length === 2, JSON.stringify({ sid: st.snapshotId, tree: String(st.tree).slice(0, 50) }))
  const stDiff = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, showDiff: true })
  check('C7b getState 返回 elements/changes', Array.isArray(stDiff.elements) && stDiff.elements.length > 0
    && stDiff.changes && typeof stDiff.changes.summary === 'string', JSON.stringify({ elements: stDiff.elements?.length, changes: stDiff.changes }))
  const stNoDiff = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, disableDiffing: true })
  check('C7c getState disableDiffing → changes=null', stNoDiff.changes === null, JSON.stringify(stNoDiff.changes))
  const badOpt = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, details: true })
  check('C8 getState details=true → option 诊断', errorCode(badOpt) === 'CAPABILITY_OPTION_UNAVAILABLE', errorCode(badOpt))
  const actions = await cuaCall(s, 'listActions', { appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0' })
  check('C9 listActions 读到快照 actions', Array.isArray(actions) && actions.includes('Invoke'), JSON.stringify(actions))
  const actionIssues = validateSchema(s.reg.get('computer_cua').output.schema, actions)
  check('C9b listActions 字符串数组通过输出 schema', actionIssues.length === 0, actionIssues.join(' | '))
  const stale = await cuaCall(s, 'invoke', { appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000000:0' })
  check('C10 旧 snapshot 前缀 → STALE_SNAPSHOT', errorCode(stale) === 'STALE_SNAPSHOT', errorCode(stale) || JSON.stringify(stale))
}

// ── C1c. PTC 单次调用内复用窗口列表（不重复 list_windows）────────────
{
  const s = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const state = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const tools = globalThis.__ptcCalls.map((c) => c.tool)
  check('C19 getState 仅一次 list_windows（不调用 list_apps；预取复用）',
    state.snapshotId === 's00000001'
      && tools.filter((t) => t === 'list_windows').length === 1
      && tools.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(tools))
  snapshotMod.clearSnapshot()
  const sEmpty = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const typed = await cuaCall(sEmpty, 'typeText', { appHandle: 'pid:4242', windowId: 77, text: 'hi' })
  const tools2 = globalThis.__ptcCalls.map((c) => c.tool)
  check('C20 无快照 typeText 预取不重复 list_windows（不调用 list_apps）',
    typed.dispatched === true
      && tools2.filter((t) => t === 'list_windows').length === 1
      && tools2.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(tools2))

  // 快照直通：显式 windowId + 新鲜快照时不再重复 list_apps/list_windows
  const sFast = session({ ptcBridge: 'on' })
  await cuaCall(sFast, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  globalThis.__ptcCalls = []
  const typedFast = await cuaCall(sFast, 'typeText', { appHandle: 'pid:4242', windowId: 77, text: 'hi' })
  const toolsFast = globalThis.__ptcCalls.map((c) => c.tool)
  check('C20b 快照直通跳过重复 app/window 解析',
    typedFast.dispatched === true
      && !toolsFast.includes('list_apps') && !toolsFast.includes('list_windows')
      && !toolsFast.includes('get_window_state'),
    JSON.stringify(toolsFast))
}

// ── C1d. 请求作用域：去重、并行、无跨调用缓存 ────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const app = await cuaCall(s, 'getApp', { selector: 'Notepad' })
  const getAppTools = globalThis.__ptcCalls.map((c) => c.tool)
  check('C21 getApp 运行中仅 1 次 list_apps（不再二次 appRecord）',
    app.appHandle === 'pid:4242' && getAppTools.filter((t) => t === 'list_apps').length === 1,
    JSON.stringify(getAppTools))

  // 连续两次调用各自新作用域：不得跨调用缓存
  const s2 = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  await cuaCall(s2, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  await cuaCall(s2, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const twice = globalThis.__ptcCalls.map((c) => c.tool)
  check('C22 连续两次 getState 各自重新取窗口（无跨调用缓存，不调用 list_apps）',
    twice.filter((t) => t === 'list_apps').length === 0 && twice.filter((t) => t === 'list_windows').length === 2,
    JSON.stringify(twice))

  // listWindows 同样走只读窗口解析，不为窗口列表调用 list_apps
  const s3 = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const listed = await cuaCall(s3, 'listWindows', { appHandle: 'pid:4242' })
  const tools3 = globalThis.__ptcCalls.map((c) => c.tool)
  check('C23 listWindows 只拉 list_windows（不调用 list_apps）',
    Array.isArray(listed) && listed.length === 2
      && tools3.filter((t) => t === 'list_windows').length === 1
      && tools3.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(tools3))

  // path:/aumid: 名单触发 observe 身份补齐时仍复用请求内 apps 结果
  const s4 = session({
    ptcBridge: 'on',
    autonomy: { mode: 'auto', blockedApps: ['path:C:\\Tool\\tool.exe'] },
  })
  globalThis.__ptcCalls = []
  const st4 = await cuaCall(s4, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const tools4 = globalThis.__ptcCalls.map((c) => c.tool)
  check('C24 path 名单下 getState 仍只 1 次 list_apps（共享请求 apps）',
    st4.snapshotId === 's00000001'
      && tools4.filter((t) => t === 'list_apps').length === 1
      && tools4.filter((t) => t === 'list_windows').length === 1,
    JSON.stringify(tools4))

  // 坐标路径同样复用预取窗口且只查一次
  const s5 = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const typed = await cuaCall(s5, 'typeText', { appHandle: 'pid:4242', windowId: 77, text: 'x' })
  const tools5 = globalThis.__ptcCalls.map((c) => c.tool)
  check('C25 坐标动作只走 list_windows（不调用 list_apps；请求内共享）',
    typed.dispatched === true
      && tools5.filter((t) => t === 'list_windows').length === 1
      && tools5.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(tools5))

  // 无快照 show/activate 只读 list_windows（原先各触发一次 list_apps）
  const s6 = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const shown6 = await cuaCall(s6, 'show', { appHandle: 'pid:4242', windowId: 77 })
  const toolsShow = globalThis.__ptcCalls.map((c) => c.tool)
  check('C26 无快照 show 只走 list_windows（不调用 list_apps）',
    shown6.dispatched === true
      && toolsShow.filter((t) => t === 'list_windows').length === 1
      && toolsShow.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(toolsShow))
  globalThis.__ptcCalls = []
  const act6 = await cuaCall(s6, 'activate', { appHandle: 'pid:4242', windowId: 77 })
  const toolsAct = globalThis.__ptcCalls.map((c) => c.tool)
  check('C26b 无快照 activate 只走 list_windows（不调用 list_apps）',
    act6.dispatched === true
      && toolsAct.filter((t) => t === 'list_windows').length === 1
      && toolsAct.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify(toolsAct))

  // 身份名单（path:/aumid:/exe）仍补全 bundle/launch 身份，不被快路径误拒
  const s7 = session({
    ptcBridge: 'on',
    autonomy: { mode: 'auto', blockedApps: ['path:C:\\Tool\\tool.exe'] },
  })
  globalThis.__ptcCalls = []
  const shown7 = await cuaCall(s7, 'show', { appHandle: 'pid:4242', windowId: 77 })
  const toolsPolicy = globalThis.__ptcCalls.map((c) => c.tool)
  check('C27 身份名单策略下 show 仍补身份（list_apps 1 且不被误拒）',
    shown7.dispatched === true
      && toolsPolicy.filter((t) => t === 'list_apps').length === 1
      && toolsPolicy.filter((t) => t === 'list_windows').length === 1,
    JSON.stringify(toolsPolicy))

  // getApp(pid) 数值 selector 快路径：窗口行足够，不调用 list_apps；非数值 selector 保持原路径
  const s8 = session({ ptcBridge: 'on' })
  globalThis.__ptcCalls = []
  const byPidFast = await cuaCall(s8, 'getApp', { selector: '4242' })
  const toolsPid = globalThis.__ptcCalls.map((c) => c.tool)
  check('C28 getApp(pid) 窗口行快路径不调用 list_apps',
    byPidFast.appHandle === 'pid:4242' && byPidFast.name === 'Notepad'
      && toolsPid.filter((t) => t === 'list_windows').length === 1
      && toolsPid.filter((t) => t === 'list_apps').length === 0,
    JSON.stringify({ byPidFast, toolsPid }))
  globalThis.__ptcCalls = []
  const byName8 = await cuaCall(s8, 'getApp', { selector: 'Notepad' })
  const toolsName = globalThis.__ptcCalls.map((c) => c.tool)
  check('C28b getApp(name) 仍走 list_apps 解析',
    byName8.appHandle === 'pid:4242' && toolsName.filter((t) => t === 'list_apps').length === 1,
    JSON.stringify(toolsName))
}

// ── C1b. setValue 后 showDiff 必须看到变化（内部回读不消费基线）──────
{
  const s = session({ ptcBridge: 'on' })
  delete globalThis.__ptcEdited
  await withEnv('CUA_STUB_PTC_EDIT', 'unverifiable', async () => {
    const base = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, disableDiffing: true })
    const sv = await cuaCall(s, 'setValue', {
      appHandle: 'pid:4242', snapshotId: base.snapshotId, elementId: `${base.snapshotId}:1`, value: 'DIFF-1',
    })
    const diff = await cuaCall(s, 'getState', {
      appHandle: 'pid:4242', windowId: 77, showDiff: true, disableDiffing: false,
    })
    check('C7d setValue → getState(showDiff) 报告值变化',
      sv.dispatched === true && sv.effect === 'unverifiable'
        && diff.changes?.changed === true
        && (diff.changes.lines || []).some((l) => /hello/.test(l) && /DIFF-1/.test(l)),
      JSON.stringify({ sv, changes: diff.changes }))
    const again = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
    check('C7e 显式 getState 提交基线 → 下一次无变化',
      again.changes?.changed === false, JSON.stringify(again.changes))
  })
  delete globalThis.__ptcEdited
}

// ── C2. getApp selector / getState 默认窗口与截断 ────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const byPid = await cuaCall(s, 'getApp', { selector: '4242' })
  check('C11 getApp(pid) → pid handle', byPid.appHandle === 'pid:4242', JSON.stringify(byPid))
  await withEnv('CUA_STUB_PTC_EXTRA', '1', async () => {
    const found = await cuaCall(s, 'findApps', { query: 'Tool' })
    const byPath = await cuaCall(s, 'getApp', { selector: found?.[0]?.path })
    check('C12 getApp(launch_path) 命中运行中应用', found?.length === 1 && byPath.appHandle === 'pid:7001',
      JSON.stringify({ found, byPath }))
    const byBundle = await cuaCall(s, 'getApp', { selector: found?.[0]?.id })
    check('C12b getApp(bundleId) 命中运行中应用', byBundle.appHandle === 'pid:7001', JSON.stringify(byBundle))
  })
  const missing = await cuaCall(s, 'getApp', { selector: '42429999' })
  check('C13 getApp 未运行 pid → APP_NOT_FOUND', errorCode(missing) === 'APP_NOT_FOUND', errorCode(missing))

  const def = await cuaCall(s, 'getState', { appHandle: 'pid:4242' })
  check('C14 getState 无 windowId → 最高 z 序窗口', def.windowId === 77, JSON.stringify({ windowId: def.windowId }))
  const cut = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, maxElements: 2 })
  check('C15 getState maxElements=2 → truncated', cut.truncated === true, JSON.stringify({ n: cut.elementCount, t: cut.truncated }))
  const full = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, maxElements: 5 })
  check('C16 getState maxElements=5 → 未截断', full.truncated === false, JSON.stringify({ n: full.elementCount, t: full.truncated }))
  const depth = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, maxDepth: 3 })
  check('C17 getState maxDepth → option 诊断', errorCode(depth) === 'CAPABILITY_OPTION_UNAVAILABLE', errorCode(depth))
  const menus = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77, includeMenus: true })
  check('C18 getState includeMenus → option 诊断', errorCode(menus) === 'CAPABILITY_OPTION_UNAVAILABLE', errorCode(menus))
}

// ── D. 动作映射与策略 ────────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const invoked = await cuaCall(s, 'invoke', { appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0' })
  check('D1 invoke → dispatched', invoked.dispatched === true, JSON.stringify(invoked))
  const typed = await cuaCall(s, 'typeText', { appHandle: 'pid:4242', windowId: 77, text: 'hello' })
  check('D2 typeText → dispatched', typed.dispatched === true, JSON.stringify(typed))
  const key = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'return', modifiers: ['control'] })
  check('D3 pressKey → dispatched', key.dispatched === true, JSON.stringify(key))
  const click = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10 })
  check('D4 click 坐标 → dispatched', click.dispatched === true, JSON.stringify(click))
  const middle = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, mouseButton: 'middle' })
  check('D5 middle click → option 诊断', errorCode(middle) === 'CAPABILITY_OPTION_UNAVAILABLE', errorCode(middle))
  const hold = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, holdMs: 100 })
  const holdCall = globalThis.__ptcCalls.filter((c) => c.tool === 'click').pop()
  check('D6 holdMs → driver hold_ms', hold.dispatched === true && holdCall?.args?.hold_ms === 100,
    JSON.stringify(holdCall?.args))
  const drag = await cuaCall(s, 'drag', { appHandle: 'pid:4242', windowId: 77, fromX: 1, fromY: 1, toX: 9, toY: 9 })
  check('D7 drag → dispatched', drag.dispatched === true, JSON.stringify(drag))
  const move = await cuaCall(s, 'mouseMove', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10 })
  check('D8 mouseMove 虚拟光标', move.dispatched === true && move.hoverRoute === 'virtual-overlay' && move.systemPointerMoved === false, JSON.stringify(move))
  const real = await cuaCall(s, 'mouseMove', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, useSystemPointer: true })
  check('D9 useSystemPointer → 真实指针路径', real.dispatched === true
    && real.hoverRoute === 'system-pointer' && real.systemPointerMoved === true, JSON.stringify(real))
}

// ── D2. 无快照时自动观察（typeText/pressKey/click）──────────────────
{
  const auto = async (method, params) => {
    const s = session({ ptcBridge: 'on' })
    snapshotMod.clearSnapshot()
    globalThis.__ptcCalls = []
    const r = await cuaCall(s, method, params)
    const actions = await cuaCall(s, 'listActions', {
      appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0',
    })
    return { r, actions, observed: globalThis.__ptcCalls.some((c) => c.tool === 'get_window_state') }
  }
  const typed = await auto('typeText', { appHandle: 'pid:4242', windowId: 77, text: 'hi' })
  check('D10 typeText 无快照 → 自动观察并建立快照',
    typed.r.dispatched === true && Array.isArray(typed.actions) && typed.observed,
    JSON.stringify({ r: typed.r, actions: typed.actions, observed: typed.observed }))
  const keyed = await auto('pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'return' })
  check('D11 pressKey 无快照 → 自动观察并建立快照',
    keyed.r.dispatched === true && Array.isArray(keyed.actions) && keyed.observed,
    JSON.stringify({ r: keyed.r, observed: keyed.observed }))
  const clicked = await auto('click', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10 })
  check('D12 click 无快照 → 自动观察并建立快照',
    clicked.r.dispatched === true && Array.isArray(clicked.actions) && clicked.observed,
    JSON.stringify({ r: clicked.r, observed: clicked.observed }))
}

// ── D3. pressKey advisory escalation 不抛 DELIVERY_FAILED ────────────
{
  const s = session({ ptcBridge: 'on' })
  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const keyed = await withEnv('CUA_STUB_PTC_PRESS', 'advisory',
    () => cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'a' }))
  check('D13 pressKey advisory → dispatched/possibly_sent 不抛 DELIVERY_FAILED',
    !keyed.__error && keyed.dispatched === true && keyed.actionSent === true
      && keyed.dispatchStatus === 'possibly_sent' && keyed.retry === 'reobserve'
      && keyed.effect === 'unverifiable' && keyed.delivery === 'background',
    JSON.stringify(keyed))
}

// ── E. show / scroll / performAction ────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const shown = await cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 })
  check('E1 show → dispatched/foregroundChanged', shown.dispatched === true && shown.windowId === 77
    && shown.foregroundChanged === false, JSON.stringify(shown))
  check('E1b show 传 pid/hwnd 给 native', globalThis.__ptcShowCall?.pid === 4242
    && globalThis.__ptcShowCall?.hwnd === 77, JSON.stringify(globalThis.__ptcShowCall))

  const scrolled = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -3,
  })
  check('E2 scroll → dispatched', scrolled.dispatched === true, JSON.stringify(scrolled))
  check('E2b scroll 屏幕坐标 = screenOrigin + 窗口坐标', globalThis.__ptcScrollCall?.screenX === 110
    && globalThis.__ptcScrollCall?.screenY === 110 && globalThis.__ptcScrollCall?.deltaY === -3,
  JSON.stringify(globalThis.__ptcScrollCall))

  const scrolledRel = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 500, y: 500, deltaLinesY: -1, relative: true,
  })
  check('E3 scroll relative 换算', scrolledRel.dispatched === true
    && globalThis.__ptcScrollCall?.screenX === 500 && globalThis.__ptcScrollCall?.screenY === 400,
  JSON.stringify(globalThis.__ptcScrollCall))

  process.env.CUA_STUB_SCROLL = 'no_pattern'
  const noPattern = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  })
  delete process.env.CUA_STUB_SCROLL
  check('E4 scroll 无 ScrollPattern → CAPABILITY_UNAVAILABLE + alternatives',
    errorCode(noPattern) === 'CAPABILITY_UNAVAILABLE'
      && Array.isArray(noPattern?.__error?.details?.alternatives)
      && noPattern.__error.details.alternatives.length > 0,
    `${errorCode(noPattern)} ${JSON.stringify(noPattern?.__error?.details?.alternatives)}`)

  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const invoked = await cuaCall(s, 'performAction', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', action: 'Invoke',
  })
  check('E5 performAction(Invoke) → dispatched', invoked.dispatched === true, JSON.stringify(invoked))
  const set = await cuaCall(s, 'performAction', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1',
    action: 'ValuePattern.SetValue', argument: 'new',
  })
  check('E6 performAction(ValuePattern.SetValue) → dispatched', set.dispatched === true, JSON.stringify(set))
  const badArg = await cuaCall(s, 'performAction', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1',
    action: 'ValuePattern.SetValue', argument: { x: 1 },
  })
  check('E7 performAction 对象 argument → INVALID_ARGUMENT', errorCode(badArg) === 'INVALID_ARGUMENT', errorCode(badArg))
  const unsupported = await cuaCall(s, 'performAction', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1',
    action: 'TextPattern',
  })
  check('E8 performAction 未映射 action → CAPABILITY_UNAVAILABLE + alternatives',
    errorCode(unsupported) === 'CAPABILITY_UNAVAILABLE'
      && Array.isArray(unsupported?.__error?.details?.alternatives),
    `${errorCode(unsupported)} ${JSON.stringify(unsupported?.__error?.details?.alternatives)}`)
}

// ── E3. show native 错误矩阵与最小化选择 ────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const cases = [
    ['window_not_found', 'WINDOW_NOT_FOUND'],
    ['uipi', 'CAPABILITY_UNAVAILABLE'],
    ['secure_desktop', 'CAPABILITY_UNAVAILABLE'],
    ['unavailable', 'CAPABILITY_UNAVAILABLE'],
    ['boom', 'OPERATION_FAILED'],
  ]
  for (const [mode, code] of cases) {
    const r = await withEnv('CUA_STUB_SHOW', mode, () => cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 }))
    check(`E9 show native=${mode} → ${code}`, errorCode(r) === code,
      `${errorCode(r)} ${String(r?.__error?.message || '').slice(0, 100)}`)
    if (code === 'CAPABILITY_UNAVAILABLE') {
      check(`E9b show native=${mode} 带 alternatives`, Array.isArray(r?.__error?.details?.alternatives)
        && r.__error.details.alternatives.length > 0)
    }
  }
  const fg = await withEnv('CUA_STUB_SHOW', 'foreground', () => cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 }))
  check('E10 show foregroundChanged 如实透传', fg.foregroundChanged === true && fg.effect === 'confirmed', JSON.stringify(fg))
  const incomplete = await withEnv('CUA_STUB_SHOW', 'incomplete', () => cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 }))
  check('E11 show_incomplete → effect/warningCode 如实返回',
    incomplete.dispatched === true && incomplete.effect === 'unverifiable' && incomplete.warningCode === 'show_incomplete',
    JSON.stringify(incomplete))
  const mini = await withEnv('CUA_STUB_PTC_EXTRA', '1', async () => {
    delete globalThis.__ptcShowCall
    const r = await cuaCall(s, 'show', { appHandle: 'pid:4243' })
    return { r, call: globalThis.__ptcShowCall }
  })
  check('E12 show 无 windowId → 优先最小化窗口', mini.r.windowId === 80 && mini.call?.hwnd === 80,
    JSON.stringify({ r: mini.r, call: mini.call }))
}

// ── E4. scroll native 错误矩阵 ──────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const cases = [
    ['no_pattern', 'CAPABILITY_UNAVAILABLE'],
    ['not_scrollable', 'CAPABILITY_UNAVAILABLE'],
    ['point_not_in_target', 'CAPABILITY_UNAVAILABLE'],
    ['no_element', 'CAPABILITY_UNAVAILABLE'],
    ['window_not_found', 'WINDOW_NOT_FOUND'],
    ['pid_mismatch', 'INVALID_ARGUMENT'],
    ['timeout', 'OPERATION_TIMEOUT'],
    ['unavailable', 'CAPABILITY_UNAVAILABLE'],
    ['scroll_failed', 'OPERATION_FAILED'],
  ]
  for (const [mode, code] of cases) {
    const r = await withEnv('CUA_STUB_SCROLL', mode, () => cuaCall(s, 'scroll', {
      appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
    }))
    check(`E13 scroll native=${mode} → ${code}`, errorCode(r) === code,
      `${errorCode(r)} ${String(r?.__error?.message || '').slice(0, 100)}`)
  }
  const partial = await withEnv('CUA_STUB_SCROLL', 'partial', () => cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  }))
  check('E14 scroll_partial → OPERATION_FAILED + scrolled',
    errorCode(partial) === 'OPERATION_FAILED' && partial.__error.details?.scrolled === 2,
    `${errorCode(partial)} scrolled=${partial?.__error?.details?.scrolled}`)
  const noEffect = await withEnv('CUA_STUB_SCROLL', 'moved_false', () => cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  }))
  check('E14b scroll_no_effect → OPERATION_FAILED + percent/axis',
    errorCode(noEffect) === 'OPERATION_FAILED'
      && noEffect.__error.details?.code === 'scroll_no_effect'
      && noEffect.__error.details?.moved === false
      && noEffect.__error.details?.percentAfter?.v === 0,
    JSON.stringify(noEffect?.__error?.details))
  const unverified = await withEnv('CUA_STUB_SCROLL', 'moved_null', () => cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  }))
  check('E14c scroll_unverified → dispatched + moved null + effect unverified',
    unverified.dispatched === true && unverified.moved === null && unverified.effect === 'unverified',
    JSON.stringify(unverified))
  const moved = await withEnv('CUA_STUB_SCROLL', 'moved_true', () => cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  }))
  check('E14d moved true → percent/axis/role 透传',
    moved.dispatched === true && moved.moved === true
      && moved.percentAfter?.v === 10 && moved.axisMoved?.v === true && moved.role === 'Pane'
      && moved.attempted === 2,
    JSON.stringify(moved))
  const subtree = await withEnv('CUA_STUB_SCROLL', 'subtree', () => cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  }))
  check('E14e subtree 无候选 → CAPABILITY_UNAVAILABLE + diagnostics',
    errorCode(subtree) === 'CAPABILITY_UNAVAILABLE'
      && subtree.__error.details?.code === 'no_scroll_pattern_in_subtree'
      && subtree.__error.details?.diagnostics?.scan?.visited === 10,
    JSON.stringify(subtree?.__error?.details))
}

// ── E5. scroll 参数与 relative 边界 ────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const base = { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1 }
  const missing = await cuaCall(s, 'scroll', { appHandle: 'pid:4242', windowId: 77 })
  check('E15 scroll 缺 x/y → INVALID_ARGUMENT', errorCode(missing) === 'INVALID_ARGUMENT', errorCode(missing))
  const zero = await cuaCall(s, 'scroll', { ...base, deltaLinesY: 0 })
  check('E16 scroll 零 delta → INVALID_ARGUMENT', errorCode(zero) === 'INVALID_ARGUMENT', errorCode(zero))
  const big = await cuaCall(s, 'scroll', { ...base, deltaLinesY: 11 })
  check('E17 scroll delta 越界 → INVALID_ARGUMENT', errorCode(big) === 'INVALID_ARGUMENT', errorCode(big))
  const oob = await cuaCall(s, 'scroll', { ...base, x: 800 })
  check('E18 scroll 绝对坐标越界 → INVALID_ARGUMENT', errorCode(oob) === 'INVALID_ARGUMENT', errorCode(oob))
  const r0 = await cuaCall(s, 'scroll', { ...base, x: 0, y: 0, relative: true })
  check('E19 scroll relative 0 → 屏幕原点', r0.dispatched === true
    && globalThis.__ptcScrollCall?.screenX === 100 && globalThis.__ptcScrollCall?.screenY === 100,
  JSON.stringify(globalThis.__ptcScrollCall))
  const r999 = await cuaCall(s, 'scroll', { ...base, x: 999, y: 999, relative: true })
  check('E20 scroll relative 999 → 窗口右下边界', r999.dispatched === true
    && globalThis.__ptcScrollCall?.screenX === 899 && globalThis.__ptcScrollCall?.screenY === 699,
  JSON.stringify(globalThis.__ptcScrollCall))
  for (const bad of [1000, 1.5]) {
    const r = await cuaCall(s, 'scroll', { ...base, x: bad, y: 10, relative: true })
    check(`E21 scroll relative ${bad} → INVALID_ARGUMENT`, errorCode(r) === 'INVALID_ARGUMENT', errorCode(r))
  }
  const neg = await cuaCall(s, 'scroll', { ...base, x: -1, y: 10, relative: true })
  check('E22 scroll relative -1 → INVALID_ARGUMENT', errorCode(neg) === 'INVALID_ARGUMENT', errorCode(neg))
}

// ── E6. performAction action 列表与值类型 ──────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const ref = (index) => ({ appHandle: 'pid:4242', snapshotId: 's00000001', elementId: `s00000001:${index}` })
  const wrong0 = await cuaCall(s, 'performAction', { ...ref(0), action: 'ValuePattern.SetValue', argument: 'x' })
  check('E23 performAction 元素未声明 action → CAPABILITY_UNAVAILABLE + availableActions',
    errorCode(wrong0) === 'CAPABILITY_UNAVAILABLE'
      && Array.isArray(wrong0?.__error?.details?.availableActions)
      && wrong0.__error.details.availableActions.includes('Invoke'),
    JSON.stringify(wrong0?.__error?.details))
  const wrong1 = await cuaCall(s, 'performAction', { ...ref(1), action: 'Invoke' })
  check('E24 performAction Invoke 未在元素 actions → CAPABILITY_UNAVAILABLE',
    errorCode(wrong1) === 'CAPABILITY_UNAVAILABLE'
      && Array.isArray(wrong1?.__error?.details?.availableActions), errorCode(wrong1))
  const lower = await cuaCall(s, 'performAction', { ...ref(0), action: 'invoke' })
  check('E25 performAction action 大小写归一', lower.dispatched === true, JSON.stringify(lower))
  globalThis.__ptcCalls = []
  const num = await cuaCall(s, 'performAction', { ...ref(1), action: 'ValuePattern.SetValue', argument: 42 })
  const numCall = globalThis.__ptcCalls.find((c) => c.tool === 'set_value')
  check('E26 performAction 数字 argument → set_value 字符串', num.dispatched === true && numCall?.args?.value === '42',
    JSON.stringify(numCall?.args))
  globalThis.__ptcCalls = []
  const bool = await cuaCall(s, 'performAction', { ...ref(1), action: 'ValuePattern.SetValue', argument: true })
  const boolCall = globalThis.__ptcCalls.find((c) => c.tool === 'set_value')
  check('E27 performAction 布尔 argument → set_value 字符串', bool.dispatched === true && boolCall?.args?.value === 'true',
    JSON.stringify(boolCall?.args))
  const empty = await cuaCall(s, 'performAction', { ...ref(2), action: 'Invoke' })
  check('E28 空 actions → Invoke 兜底', empty.dispatched === true, JSON.stringify(empty))
  const driverSet = await cuaCall(s, 'performAction', { ...ref(3), action: 'ValuePattern.SetValue', argument: 'v' })
  check('E29 驱动 set_value action 接受 ValuePattern.SetValue', driverSet.dispatched === true, JSON.stringify(driverSet))
}

// ── E2. 仍为缺口的动作 / selectText 成功矩阵 ───────────────────────
{
  const s = session({ ptcBridge: 'on' })
  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const st = await cuaCall(s, 'selectText', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1', text: 'hello',
    prefix: '>', suffix: '<', selectionType: 'text',
  })
  check('E2-selectText 成功', st.dispatched === true && st.selectedText === 'hello'
    && st.selectionType === 'text' && globalThis.__ptcTextCall?.prefix === '>',
  JSON.stringify(st))
  await withEnv('CUA_STUB_TEXT', 'missing', async () => {
    const miss = await cuaCall(s, 'selectText', {
      appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1', text: 'hello',
    })
    check('E2-selectText 无 TextPattern → CAPABILITY_UNAVAILABLE',
      errorCode(miss) === 'CAPABILITY_UNAVAILABLE', errorCode(miss))
  })
  await withEnv('CUA_STUB_TEXT', 'notfound', async () => {
    const nf = await cuaCall(s, 'selectText', {
      appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1', text: 'hello',
    })
    check('E2-selectText 文本不存在 → OPERATION_FAILED',
      errorCode(nf) === 'OPERATION_FAILED', errorCode(nf))
  })
  for (const [method, params] of [
    ['sendKeyEvent', { appHandle: 'pid:4242', windowId: 77, key: 'a', direction: 'down' }],
  ]) {
    const r = await cuaCall(s, method, params)
    const detail = r?.__error?.details
    check(`E2-${method} → CAPABILITY_UNAVAILABLE + alternatives`,
      errorCode(r) === 'CAPABILITY_UNAVAILABLE' && Array.isArray(detail?.alternatives) && detail.alternatives.length > 0,
      `${errorCode(r)} ${JSON.stringify(detail?.alternatives)}`)
  }
}

// ── E3. 官方兼容：launchApp/getActionSchema/paste/actionSent ────────
{
  const s = session({ ptcBridge: 'on' })
  await withEnv('CUA_STUB_PTC_EXTRA', '1', async () => {
    globalThis.__ptcCalls = []
    const launched = await cuaCall(s, 'launchApp', { appHandle: 'pid:7001' })
    check('E30 launchApp → launched/pid/windowId', launched.launched === true
      && launched.pid === 5151 && launched.windowId === 91 && launched.appHandle === 'pid:5151', JSON.stringify(launched))
    const launchCall = globalThis.__ptcCalls.filter((c) => c.tool === 'launch_app').pop()
    check('E31 launchApp driver payload 传递 name/bundle_id/launch_path 身份',
      /tool\.exe/i.test(String(launchCall?.args?.launch_path || ''))
        && launchCall?.args?.name === 'Tool'
        && /tool\.exe/i.test(String(launchCall?.args?.bundle_id || '')),
      JSON.stringify(launchCall?.args))
  })

  const blocked = session({ ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Widget'] } })
  const denied = await cuaCall(blocked, 'launchApp', { name: 'Widget' })
  check('E32 launchApp 受 blockedApps 约束', errorCode(denied) === 'POLICY_DENIED', errorCode(denied))

  const blockedPath = session({
    ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['path:C:\\Tool\\tool.exe'] },
  })
  const deniedPath = await cuaCall(blockedPath, 'launchApp', {
    name: 'Tool', launchPath: 'C:\\Tool\\tool.exe',
  })
  check('E32b launchApp launchPath 被 path: blockedApps 拦截',
    errorCode(deniedPath) === 'POLICY_DENIED', errorCode(deniedPath))

  const blockedAumid = session({
    ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['aumid:com.widget.App'] },
  })
  const deniedAumid = await cuaCall(blockedAumid, 'launchApp', { name: 'Widget', bundleId: 'com.widget.App' })
  check('E32c launchApp 被 aumid: blockedApps 拦截',
    errorCode(deniedAumid) === 'POLICY_DENIED', errorCode(deniedAumid))

  await withEnv('CUA_STUB_PTC_EXTRA', '1', async () => {
    const blockedAuto = session({
      ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['path:C:\\Widget\\widget.exe'] },
    })
    const deniedAuto = await cuaCall(blockedAuto, 'getApp', { selector: 'Widget' })
    check('E32d getApp 自动启动被 path: blockedApps 拦截',
      errorCode(deniedAuto) === 'POLICY_DENIED', errorCode(deniedAuto))
    const blockedAutoName = session({
      ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Widget'] },
    })
    const deniedAutoName = await cuaCall(blockedAutoName, 'getApp', { selector: 'Widget' })
    check('E32e getApp 自动启动被 name blockedApps 拦截',
      errorCode(deniedAutoName) === 'POLICY_DENIED', errorCode(deniedAutoName))
  })

  const inv = await cuaCall(s, 'getActionSchema', { action: 'Invoke' })
  check('E33 getActionSchema Invoke', inv.supported === true && inv.argument?.required === false, JSON.stringify(inv))
  const setv = await cuaCall(s, 'getActionSchema', { action: 'ValuePattern.SetValue' })
  check('E34 getActionSchema SetValue', setv.supported === true && setv.argument?.required === true, JSON.stringify(setv))
  const unknown = await cuaCall(s, 'getActionSchema', { action: 'TextPattern' })
  check('E35 getActionSchema 未知 → 诊断', errorCode(unknown) === 'CAPABILITY_UNAVAILABLE'
    && Array.isArray(unknown.__error?.details?.availableActions), JSON.stringify(unknown.__error?.details))

  globalThis.__ptcCalls = []
  const pasteT0 = performance.now()
  const pasted = await cuaCall(s, 'paste', { appHandle: 'pid:4242', windowId: 77, text: 'x' })
  const pasteMs = Math.round(performance.now() - pasteT0)
  const tools = globalThis.__ptcCalls.map((c) => c.tool)
  check('E36 paste 覆盖剪贴板 + ctrl+v（先写剪贴板、有界沉降后再发键）', pasted.dispatched === true
    && pasted.clipboardOverwritten === true && tools.includes('clipboard_write') && tools.includes('hotkey')
    && tools.indexOf('clipboard_write') < tools.indexOf('hotkey') && pasteMs >= 350,
  JSON.stringify({ tools, pasted, pasteMs }))
  const html = await cuaCall(s, 'paste', { appHandle: 'pid:4242', windowId: 77, text: 'x', format: 'html' })
  check('E37 paste html → option 诊断', errorCode(html) === 'CAPABILITY_OPTION_UNAVAILABLE', errorCode(html))

  const okClick = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 100, y: 100 })
  check('E38 成功动作 → actionSent accepted', okClick.actionSent === true
    && okClick.dispatchStatus === 'accepted', JSON.stringify(okClick))
  await withEnv('CUA_STUB_PTC_CLICK', 'unverified', async () => {
    const un = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 200, y: 200 })
    check('E39 unverifiable → possibly_sent + reobserve', un.actionSent === true
      && un.dispatchStatus === 'possibly_sent' && un.retry === 'reobserve', JSON.stringify(un))
  })
  await withEnv('CUA_STUB_PTC_CLICK', 'refused', async () => {
    const ref = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 300, y: 300 })
    check('E40 element_not_visible → actionSent null', errorCode(ref) === 'OPERATION_FAILED'
      && ref.__error?.details?.actionSent === null && ref.__error?.details?.retry === 'reobserve',
    JSON.stringify(ref.__error?.details))
  })
  await withEnv('CUA_STUB_PTC_TIMEOUT', '1', async () => {
    const to = await cuaCall(s, 'click', { appHandle: 'pid:4242', windowId: 77, x: 400, y: 400 })
    check('E41 timeout → possibly_sent + actionSent true', errorCode(to) === 'OPERATION_TIMEOUT'
      && to.__error?.details?.actionSent === true && to.__error?.details?.retry === 'reobserve',
    JSON.stringify(to.__error?.details))
  })
}

// ── F. 策略/stop 继承 ────────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Notepad'] } })
  const st = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  check('F1 blockedApps：观察仍允许', st.snapshotId === 's00000001', JSON.stringify(st).slice(0, 80))
  const r = await cuaCall(s, 'invoke', { appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0' })
  check('F2 blockedApps：动作 POLICY_DENIED', errorCode(r) === 'POLICY_DENIED', errorCode(r) || JSON.stringify(r))
  const showDenied = await cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 })
  check('F2b blockedApps：show POLICY_DENIED', errorCode(showDenied) === 'POLICY_DENIED', errorCode(showDenied))
  const scrollDenied = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  })
  check('F2c blockedApps：scroll POLICY_DENIED', errorCode(scrollDenied) === 'POLICY_DENIED', errorCode(scrollDenied))

  const s2 = session({ ptcBridge: 'on' })
  const stopped = await call(s2, 'computer_do', { action: 'call', tool: 'computer_stop', args: {} })
  check('F3 stop 可经 dispatcher', stopped.ok === true, String(stopped.result).slice(0, 60))
  const locked = await cuaCall(s2, 'getCapabilities')
  check('F4 stop 后 computer_cua → OPERATION_LOCKED', errorCode(locked) === 'OPERATION_LOCKED', errorCode(locked))
  await call(s2, 'computer_do', { action: 'call', tool: 'computer_resume', args: {} })
  const resumed = await cuaCall(s2, 'getCapabilities')
  check('F5 resume 后恢复', resumed.platform === process.platform, JSON.stringify(resumed).slice(0, 60))
}

// ── F1b. hostWindowGuard：PTC native 动作授权携带 window/pid（D10）──
{
  const hostWindowMod = await import(pathToFileURL(join(work, 'lib', 'hostWindow.js')).href)
  hostWindowMod.__setHostWindowResolverForTests(() => ({ windows: [{ hwnd: 77, pid: 4242 }], source: 'test' }))
  try {
    const s = session({ ptcBridge: 'on' })
    const st = await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
    const sid = st.snapshotId
    delete globalThis.__ptcShowCall
    delete globalThis.__ptcScrollCall
    delete globalThis.__ptcTextCall
    const showR = await cuaCall(s, 'show', { appHandle: 'pid:4242', windowId: 77 })
    const scrollR = await cuaCall(s, 'scroll', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1 })
    const selectR = await cuaCall(s, 'selectText', {
      appHandle: 'pid:4242', snapshotId: sid, elementId: sid + ':1', text: 'hello',
    })
    const beforePaste = (globalThis.__ptcCalls || []).length
    const pasteR = await cuaCall(s, 'paste', { appHandle: 'pid:4242', windowId: 77, text: 'hi' })
    const pasteTools = (globalThis.__ptcCalls || []).slice(beforePaste).map((c) => c.tool)
    const allDenied = [showR, scrollR, selectR, pasteR].every((r) => errorCode(r) === 'POLICY_DENIED')
    check('F1b 宿主窗口：PTC show/scroll/selectText/paste 被 host guard 拒绝且无 native/剪贴板副作用',
      allDenied && globalThis.__ptcShowCall === undefined && globalThis.__ptcScrollCall === undefined
        && globalThis.__ptcTextCall === undefined && !pasteTools.includes('clipboard_write'),
      JSON.stringify({ codes: [showR, scrollR, selectR, pasteR].map(errorCode), pasteTools }))
  } finally {
    hostWindowMod.__setHostWindowResolverForTests(null)
  }
}

// ── F2. selectText 策略重授权与密码保护（A22）───────────────────────
{
  const selectArgs = {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1', text: 'hello',
  }
  const blocked = session({ ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Notepad'] } })
  await cuaCall(blocked, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  const blockedR = await cuaCall(blocked, 'selectText', selectArgs)
  check('F2d blockedApps：selectText POLICY_DENIED 且不调用 helper',
    errorCode(blockedR) === 'POLICY_DENIED' && globalThis.__ptcTextCall === undefined,
    `${errorCode(blockedR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const sensitive = session({ ptcBridge: 'on', autonomy: { mode: 'auto', sensitiveApps: ['Notepad'] } })
  await cuaCall(sensitive, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  const sensitiveR = await cuaCall(sensitive, 'selectText', selectArgs)
  check('F2e sensitiveApps(auto)：selectText POLICY_DENIED 且不调用 helper',
    errorCode(sensitiveR) === 'POLICY_DENIED' && globalThis.__ptcTextCall === undefined,
    `${errorCode(sensitiveR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const guarded = session({ ptcBridge: 'on', autonomy: { mode: 'guarded', sensitiveApps: ['Notepad'] } })
  await cuaCall(guarded, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  const guardedR = await cuaCall(guarded, 'selectText', selectArgs)
  check('F2f sensitiveApps(guarded 无 userQuestions)：selectText fail-closed',
    errorCode(guardedR) === 'POLICY_APPROVAL_UNAVAILABLE' && globalThis.__ptcTextCall === undefined,
    `${errorCode(guardedR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const timeoutSvc = {
    calls: 0,
    async ask() {
      timeoutSvc.calls++
      const e = new Error('timed out')
      e.code = 'ASK_TIMED_OUT'
      throw e
    },
  }
  const guardedTimeout = session(
    { ptcBridge: 'on', autonomy: { mode: 'guarded', sensitiveApps: ['Notepad'], approvalTimeoutMs: 1234 } },
    { services: makeServices({ userQuestions: timeoutSvc }) },
  )
  await cuaCall(guardedTimeout, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  const guardedTimeoutR = await cuaCall(guardedTimeout, 'selectText', selectArgs)
  check('F2f2 guarded 审批超时：selectText POLICY_APPROVAL_TIMEOUT 且不调用 helper',
    errorCode(guardedTimeoutR) === 'POLICY_APPROVAL_TIMEOUT'
      && timeoutSvc.calls === 1 && globalThis.__ptcTextCall === undefined,
    `${errorCode(guardedTimeoutR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const inputLocked = session({ ptcBridge: 'on', autonomy: { mode: 'auto' } })
  await cuaCall(inputLocked, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  runtimeMod.markInputCleanupSuspect({ source: 'unit', code: 'stuck', reason: 'ptc-direct' })
  delete globalThis.__ptcTextCall
  const inputLockedR = await cuaCall(inputLocked, 'selectText', selectArgs)
  runtimeMod.clearInputCleanupSuspect()
  check('F2f3 输入安全锁存：selectText INPUT_CLEANUP_SUSPECT 且不调用 helper',
    errorCode(inputLockedR) === 'INPUT_CLEANUP_SUSPECT' && globalThis.__ptcTextCall === undefined,
    `${errorCode(inputLockedR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const lockedSession = session({
    ptcBridge: 'on', autonomy: { mode: 'locked' }, allowedApps: ['Calculator'],
  })
  await cuaCall(lockedSession, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  const lockedR = await cuaCall(lockedSession, 'selectText', selectArgs)
  check('F2g locked/allowedApps：selectText POLICY_DENIED 且不调用 helper',
    errorCode(lockedR) === 'POLICY_DENIED' && globalThis.__ptcTextCall === undefined,
    `${errorCode(lockedR)} ${JSON.stringify(globalThis.__ptcTextCall)}`)

  const traj = await import(pathToFileURL(join(work, 'lib', 'trajectory.js')).href)
  const dir = mkdtempSync(join(tmpdir(), 'dsh-cu-ptc-select-policy-'))
  const file = join(dir, 'trajectory.jsonl')
  const audit = session({ ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Notepad'] } })
  await cuaCall(audit, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  delete globalThis.__ptcTextCall
  traj.trajectoryStart({ file, meta: { test: 'ptc-selectText-policy' } })
  try {
    await cuaCall(audit, 'selectText', selectArgs)
  } finally {
    traj.trajectoryStop()
  }
  const policyEvents = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => JSON.parse(l)).filter((e) => e.type === 'policy_decision')
  const selectDecision = policyEvents.find((e) => e.tool === 'computer_key')
  check('F2h selectText 策略审计记录 computer_key 且不调用 helper',
    Boolean(selectDecision && selectDecision.decision === 'deny'
      && selectDecision.rule === 'policy_blocked_app'
      && globalThis.__ptcTextCall === undefined),
    JSON.stringify(policyEvents))
  rmSync(dir, { recursive: true, force: true })

  await withEnv('CUA_STUB_PASSWORD', '1', async () => {
    const pw = session({ ptcBridge: 'on' })
    await cuaCall(pw, 'getState', { appHandle: 'pid:4242', windowId: 77 })
    delete globalThis.__ptcTextCall
    const pwR = await cuaCall(pw, 'selectText', {
      appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:4', text: 'secret',
    })
    check('F2i 密码元素：selectText 拒绝且不调用 helper',
      errorCode(pwR) === 'CAPABILITY_UNAVAILABLE'
        && pwR.__error?.details?.code === 'password_protected'
        && globalThis.__ptcTextCall === undefined,
      `${errorCode(pwR)} ${JSON.stringify(pwR.__error?.details || {})}`)
  })
}

// ── F2j. systemInput 策略继承（deny / ask）───────────────────────────
{
  const denySession = session({ ptcBridge: 'on', autonomy: { systemInput: 'deny' } })
  await cuaCall(denySession, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const capsDeny = await cuaCall(denySession, 'getCapabilities')
  check('F2j capabilities 反映 systemInput=deny',
    capsDeny.systemInput === false && capsDeny.systemPointer === false
      && capsDeny.systemInputMode === 'disabled' && capsDeny.systemInputPolicy === 'deny',
    JSON.stringify({ systemInput: capsDeny.systemInput, systemPointer: capsDeny.systemPointer, mode: capsDeny.systemInputMode }))
  const before = (globalThis.__ptcCalls || []).length
  const sysClick = await cuaCall(denySession, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', useSystemInput: true,
  })
  const bgClick = await cuaCall(denySession, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0',
  })
  const sysMove = await cuaCall(denySession, 'mouseMove', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, useSystemPointer: true,
  })
  const sysType = await cuaCall(denySession, 'typeText', {
    appHandle: 'pid:4242', windowId: 77, text: 'x', useSystemInput: true,
  })
  const sysKey = await cuaCall(denySession, 'pressKey', {
    appHandle: 'pid:4242', windowId: 77, key: 'a', modifiers: ['ctrl'],
  })
  const sysDrag = await cuaCall(denySession, 'drag', {
    appHandle: 'pid:4242', windowId: 77, fromX: 10, fromY: 10, toX: 20, toY: 20, modifiers: ['shift'],
  })
  const sysPaste = await cuaCall(denySession, 'paste', { appHandle: 'pid:4242', windowId: 77, text: 'hi' })
  const denied = [sysClick, sysMove, sysType, sysKey, sysDrag, sysPaste].every((r) => errorCode(r) === 'POLICY_DENIED')
  const afterCalls = (globalThis.__ptcCalls || []).slice(before).map((c) => c.tool)
  const afterToolCounts = afterCalls.reduce((acc, t) => { acc[t] = (acc[t] || 0) + 1; return acc }, {})
  check('F2k deny：PTC 系统输入路径全部 POLICY_DENIED 且零派发；后台 click 仍成功',
    denied && bgClick.dispatched === true && afterToolCounts.click === 1
      && !afterToolCounts.move_cursor && !afterToolCounts.type_text && !afterToolCounts.hotkey
      && !afterToolCounts.press_key && !afterToolCounts.drag && !afterToolCounts.clipboard_write,
    JSON.stringify({ codes: [sysClick, sysMove, sysType, sysKey, sysDrag, sysPaste].map(errorCode), afterToolCounts }))

  // 窗口管理/只读 native 路径不受 systemInput=deny 影响
  delete globalThis.__ptcShowCall
  delete globalThis.__ptcScrollCall
  delete globalThis.__ptcTextCall
  const showOk = await cuaCall(denySession, 'show', { appHandle: 'pid:4242', windowId: 77 })
  const scrollOk = await cuaCall(denySession, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1,
  })
  const textOk = await cuaCall(denySession, 'selectText', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:1', text: 'hello',
  })
  check('F2l deny 不拦截 show/scroll/selectText（UIA 只读/窗口管理）',
    showOk.dispatched === true && scrollOk.dispatched === true && textOk.dispatched === true
      && Boolean(globalThis.__ptcShowCall) && Boolean(globalThis.__ptcScrollCall) && Boolean(globalThis.__ptcTextCall),
    JSON.stringify({ show: showOk.__error?.code || showOk.dispatched, scroll: scrollOk.__error?.code || scrollOk.dispatched, text: textOk.__error?.code || textOk.dispatched }))
}
{
  const asks = []
  const svc = {
    async ask(req) {
      asks.push(req)
      const q = req?.questions?.[0]
      return { answers: [{ id: q?.id, selected: [q?.options?.[0]?.label] }] }
    },
  }
  const askSession = session({ ptcBridge: 'on', autonomy: { systemInput: 'ask' }, actionGuard: 'off' }, { services: makeServices({ userQuestions: svc }) })
  await cuaCall(askSession, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const r1 = await cuaCall(askSession, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', useSystemInput: true,
  })
  const r2 = await cuaCall(askSession, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', useSystemInput: true,
  })
  check('F2m ask：批准后系统输入放行且只问一次',
    r1.dispatched === true && r2.dispatched === true && asks.length === 1
      && asks[0]?.questions?.[0]?.id === 'cua-policy-system-input',
    JSON.stringify({ asks: asks.length, id: asks[0]?.questions?.[0]?.id, codes: [r1.__error?.code, r2.__error?.code] }))

  const subAgent = {
    id: 'ptc-sys-sub',
    options: { provider: 'p', model: 'm' },
    session: {
      requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
      header: { origin: 'subagent' },
    },
  }
  const sub = session({ ptcBridge: 'on', autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: svc }), agent: subAgent })
  await cuaCall(sub, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const subR = await cuaCall(sub, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', useSystemInput: true,
  })
  check('F2n ask：子 Agent 被拒且不询问',
    errorCode(subR) === 'POLICY_DENIED' && asks.length === 1,
    JSON.stringify({ code: errorCode(subR), asks: asks.length }))

  const rejectAsks = []
  const rejectSvc = {
    async ask(req) {
      rejectAsks.push(req)
      const q = req?.questions?.[0]
      return { answers: [{ id: q?.id, selected: [q?.options?.[1]?.label] }] }
    },
  }
  const rej = session({ ptcBridge: 'on', autonomy: { systemInput: 'ask' } }, { services: makeServices({ userQuestions: rejectSvc }) })
  await cuaCall(rej, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const rejR = await cuaCall(rej, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', useSystemInput: true,
  })
  check('F2o ask：拒绝后 PTC 得到 POLICY_DENIED 且不派发',
    errorCode(rejR) === 'POLICY_DENIED' && rejectAsks.length === 1
      && /policy_approval_denied/.test(String(rejR?.__error?.details?.receipt || '')),
    JSON.stringify({ code: errorCode(rejR), asks: rejectAsks.length }))
}

// ── F3. normalized 别名 / moveBy 诊断 / 键名规范化 ────────────────────
{
  const s = session({ ptcBridge: 'on', actionGuard: 'off', supersession: 'off' })
  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const lastCall = (tool) => [...(globalThis.__ptcCalls || [])].reverse().find((c) => c.tool === tool)

  globalThis.__ptcCalls = []
  const clickNorm = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', windowId: 77, snapshotId: 's00000001', x: 500, y: 500, normalized: true,
  })
  check('F3a click normalized:true → relative 换算（500/500 → 400/300）',
    clickNorm.dispatched === true && lastCall('click')?.args?.x === 400 && lastCall('click')?.args?.y === 300,
    JSON.stringify({ r: clickNorm.__error?.code || clickNorm.dispatched, call: lastCall('click')?.args }))

  globalThis.__ptcCalls = []
  const clickPx = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', windowId: 77, snapshotId: 's00000001', x: 10, y: 20, normalized: false,
  })
  check('F3b click normalized:false → 像素坐标原样',
    clickPx.dispatched === true && lastCall('click')?.args?.x === 10 && lastCall('click')?.args?.y === 20
      && lastCall('click')?.args?.relative === undefined,
    JSON.stringify({ call: lastCall('click')?.args, err: clickPx.__error?.code }))

  globalThis.__ptcCalls = []
  const dragNorm = await cuaCall(s, 'drag', {
    appHandle: 'pid:4242', windowId: 77, snapshotId: 's00000001',
    fromX: 500, fromY: 500, toX: 0, toY: 0, normalized: true,
  })
  check('F3c drag normalized:true → 四个坐标换算',
    dragNorm.dispatched === true && lastCall('drag')?.args?.from_x === 400 && lastCall('drag')?.args?.from_y === 300
      && lastCall('drag')?.args?.to_x === 0 && lastCall('drag')?.args?.to_y === 0,
    JSON.stringify({ call: lastCall('drag')?.args, err: dragNorm.__error?.code }))

  const scrollNorm = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 500, y: 500, deltaLinesY: -1, normalized: true,
  })
  check('F3d scroll normalized:true → 相对换算',
    scrollNorm.dispatched === true && globalThis.__ptcScrollCall?.screenX === 500
      && globalThis.__ptcScrollCall?.screenY === 400,
    JSON.stringify({ call: globalThis.__ptcScrollCall, err: scrollNorm.__error?.code }))

  globalThis.__ptcCalls = []
  const moveNorm = await cuaCall(s, 'mouseMove', {
    appHandle: 'pid:4242', windowId: 77, x: 500, y: 500, normalized: true,
  })
  check('F3e mouseMove normalized:true → 相对换算',
    moveNorm.dispatched === true && lastCall('move_cursor')?.args?.x === 400 && lastCall('move_cursor')?.args?.y === 300,
    JSON.stringify({ r: moveNorm.__error?.code || moveNorm.dispatched, call: lastCall('move_cursor')?.args }))

  const conflict1 = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', windowId: 77, x: 500, y: 500, normalized: true, relative: true,
  })
  const conflict2 = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', normalized: true,
  })
  const conflict3 = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0', normalized: false,
  })
  check('F3f normalized 与 relative:true / elementId 互斥 → INVALID_ARGUMENT',
    errorCode(conflict1) === 'INVALID_ARGUMENT' && errorCode(conflict2) === 'INVALID_ARGUMENT'
      && errorCode(conflict3) === 'INVALID_ARGUMENT',
    JSON.stringify([conflict1, conflict2, conflict3].map(errorCode)))

  const outOfRange = await cuaCall(s, 'click', {
    appHandle: 'pid:4242', windowId: 77, x: 1000, y: 5, normalized: true,
  })
  const floatCoord = await cuaCall(s, 'drag', {
    appHandle: 'pid:4242', windowId: 77, fromX: 0.5, fromY: 0, toX: 1, toY: 1, normalized: true,
  })
  const outRangeScroll = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 1000, y: 10, deltaLinesY: -1, normalized: true,
  })
  check('F3g normalized 坐标越界/非整数 → INVALID_ARGUMENT',
    [outOfRange, floatCoord, outRangeScroll].every((r) => errorCode(r) === 'INVALID_ARGUMENT'),
    JSON.stringify([outOfRange, floatCoord, outRangeScroll].map(errorCode)))

  globalThis.__ptcCalls = []
  const moveBy = await cuaCall(s, 'mouseMove', {
    appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, moveBy: true,
  })
  check('F3h moveBy:true → CAPABILITY_OPTION_UNAVAILABLE 且零 move_cursor 派发',
    errorCode(moveBy) === 'CAPABILITY_OPTION_UNAVAILABLE'
      && moveBy.__error?.details?.option === 'moveBy'
      && !(globalThis.__ptcCalls || []).some((c) => c.tool === 'move_cursor'),
    JSON.stringify({ code: errorCode(moveBy), details: moveBy.__error?.details }))

  // 键名规范化（PTC pressKey → computer_key）
  globalThis.__ptcCalls = []
  const keyEnter = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'enter' })
  const keyEsc = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'esc' })
  const keyPage = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'page_up' })
  const keyArrow = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'arrowup' })
  const keyDel = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'delete' })
  const pressKeys = (globalThis.__ptcCalls || []).filter((c) => c.tool === 'press_key').map((c) => c.args.key)
  check('F3i pressKey 键名归一（enter→return / esc→escape / page_up→pageup / arrowup→up / delete 保持）',
    [keyEnter, keyEsc, keyPage, keyArrow, keyDel].every((r) => r.dispatched === true)
      && JSON.stringify(pressKeys) === JSON.stringify(['return', 'escape', 'pageup', 'up', 'delete']),
    JSON.stringify(pressKeys))

  globalThis.__ptcCalls = []
  const badKey = await cuaCall(s, 'pressKey', { appHandle: 'pid:4242', windowId: 77, key: 'bogus_key' })
  check('F3j pressKey 未知键 → INVALID_ARGUMENT 且零派发',
    errorCode(badKey) === 'INVALID_ARGUMENT'
      && !(globalThis.__ptcCalls || []).some((c) => c.tool === 'press_key' || c.tool === 'hotkey'),
    JSON.stringify({ code: errorCode(badKey), calls: (globalThis.__ptcCalls || []).map((c) => c.tool) }))

  // facade 透传 normalized / moveBy
  const cuaDef = s.reg.get('computer_cua')
  const facade = await import(pathToFileURL(join(work, 'lib', 'ptc', 'facade.js')).href)
  const api = facade.connectCua(() => (operation) => cuaDef.execute(operation, s.exec))
  const app = await api.getApp('Notepad')
  const win = await app.getWindow(77)
  globalThis.__ptcCalls = []
  const fClick = await win.click([500, 500], { normalized: true })
  check('F3k facade click 透传 normalized',
    fClick.dispatched === true && lastCall('click')?.args?.x === 400 && lastCall('click')?.args?.y === 300,
    JSON.stringify({ r: fClick, call: lastCall('click')?.args }))
  globalThis.__ptcCalls = []
  const fLeft = await win.mouseMove([10, 10], { moveBy: true }).catch((e) => e)
  check('F3l facade mouseMove 透传 moveBy → CuaError CAPABILITY_OPTION_UNAVAILABLE',
    fLeft instanceof facade.CuaError && fLeft.code === 'CAPABILITY_OPTION_UNAVAILABLE'
      && !(globalThis.__ptcCalls || []).some((c) => c.tool === 'move_cursor'),
    JSON.stringify({ code: fLeft?.code, msg: fLeft?.message }))
  const fScroll = await win.scroll({ x: 500, y: 500, deltaLinesY: -1, normalized: true })
  check('F3m facade scroll 透传 normalized',
    fScroll.dispatched === true && globalThis.__ptcScrollCall?.screenX === 500 && globalThis.__ptcScrollCall?.screenY === 400,
    JSON.stringify({ r: fScroll, call: globalThis.__ptcScrollCall }))
}

// ── G. 截图 ─────────────────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const shot = await cuaCall(s, 'screenshot', { appHandle: 'pid:4242', windowId: 77 })
  check('G1 screenshot 返回 data/attachment/dims', typeof shot.data === 'string' && shot.attachment?.attachmentId
    && shot.pixelWidth === 800 && shot.pixelHeight === 600 && shot.coordinateSpace === 'screenshot-pixels',
  JSON.stringify({ ...shot, data: String(shot.data || '').slice(0, 12) + '…' }))
  const cua = s.reg.get('computer_cua')
  const blocks = cua.output.render({}, shot)
  check('G2 render 含图片块且文本不含 base64', Array.isArray(blocks) && blocks.some((b) => b.type === 'image')
    && !String(blocks[0]?.text || '').includes(String(shot.data).slice(0, 20)), JSON.stringify(blocks.map((b) => b.type)))
  const issues = validateSchema(cua.output.schema, shot)
  check('G3 screenshot 值通过输出 schema', issues.length === 0, issues.join(' | '))
}

// ── G2. screenshot 错误路径与尺寸基准 ──────────────────────────────
{
  const textLlm = {
    async resolveModelInfo() { return { inputModalities: ['text'] } },
    async * stream() { throw new Error('MISSING_CREDENTIAL (stub)') },
  }
  const sText = session({ ptcBridge: 'on' }, { services: makeServices({ llm: textLlm }) })
  const unsupported = await cuaCall(sText, 'screenshot', { appHandle: 'pid:4242', windowId: 77 })
  check('G4 非 image 模型 → IMAGE_UNSUPPORTED', errorCode(unsupported) === 'IMAGE_UNSUPPORTED', errorCode(unsupported))

  const noAttachServices = makeServices()
  delete noAttachServices.attachments
  const sNoAttach = session({ ptcBridge: 'on' }, { services: noAttachServices })
  const noAttach = await cuaCall(sNoAttach, 'screenshot', { appHandle: 'pid:4242', windowId: 77 })
  check('G5 无 attachments → ATTACHMENTS_UNAVAILABLE', errorCode(noAttach) === 'ATTACHMENTS_UNAVAILABLE', errorCode(noAttach))

  const s = session({ ptcBridge: 'on' })
  const noShot = await withEnv('CUA_STUB_CAPTURE', 'none', () => cuaCall(s, 'screenshot', {
    appHandle: 'pid:4242', windowId: 77,
  }))
  check('G6 驱动无截图 → SCREENSHOT_REQUIRED', errorCode(noShot) === 'SCREENSHOT_REQUIRED', errorCode(noShot))

  await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
  const resized = await withEnv('CUA_STUB_CAPTURE', 'dims', () => cuaCall(s, 'screenshot', {
    appHandle: 'pid:4242', windowId: 77,
  }))
  check('G7 screenshot 尺寸来自本次捕获', resized.pixelWidth === 640 && resized.pixelHeight === 480,
    JSON.stringify({ w: resized.pixelWidth, h: resized.pixelHeight }))
  const rel = await cuaCall(s, 'scroll', {
    appHandle: 'pid:4242', windowId: 77, x: 500, y: 500, deltaLinesY: -1, relative: true,
  })
  check('G8 screenshot 后 relative 使用新尺寸基准', rel.dispatched === true
    && globalThis.__ptcScrollCall?.screenX === 420 && globalThis.__ptcScrollCall?.screenY === 340,
  JSON.stringify(globalThis.__ptcScrollCall))
}

// ── H. facade ───────────────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const cuaDef = s.reg.get('computer_cua')
  const facade = await import(pathToFileURL(join(work, 'lib', 'ptc', 'facade.js')).href)
  const emitted = []
  const images = []
  const api = facade.connectCua(
    () => (operation) => cuaDef.execute(operation, s.exec),
    { onText: (text) => emitted.push(text), onImage: (image) => images.push(image) },
  )
  const app = await api.getApp('Notepad')
  check('H1 facade getApp', app.appHandle === 'pid:4242')
  const windows = await app.getWindows({ emit: false })
  check('H2 facade getWindows', windows.length === 2 && windows[0].windowId === 77)
  const win = await app.getWindow(77)
  const tree = await win.getAccessibilityTree({ emit: true })
  check('H3 facade getAccessibilityTree + emit', /Save/.test(tree) && emitted.some((t) => /Save/.test(t)))
  const clicked = await win.click('s00000001:0')
  check('H4 facade element click 自动注入 snapshot', clicked.dispatched === true, JSON.stringify(clicked))
  const shot = await win.getScreenshot({ emit: true })
  check('H5 facade getScreenshot bytes', shot.bytes instanceof Uint8Array && shot.bytes.length > 0 && shot.windowId === 77, `${shot.bytes?.length}`)
  check('H6 facade onImage 收到截图', images.length === 1 && images[0].windowId === 77)
  const stale = await win.click('s00000000:0').catch((e) => e)
  check('H7 facade 旧元素 → CuaError STALE_SNAPSHOT', stale instanceof facade.CuaError && stale.code === 'STALE_SNAPSHOT', stale?.code)
  const shown = await win.show().catch((e) => e)
  check('H8 facade show 成功', shown instanceof facade.CuaError === false && shown.dispatched === true, JSON.stringify(shown))
  const scrolled = await win.scroll({ x: 10, y: 10, deltaLinesY: -1 }).catch((e) => e)
  check('H9 facade scroll 成功', scrolled instanceof facade.CuaError === false && scrolled.dispatched === true, JSON.stringify(scrolled))
  const selected = await win.selectText('s00000001:1', 'hello').catch((e) => e)
  check('H10 facade selectText 成功', selected?.dispatched === true && selected?.selectedText === 'hello', JSON.stringify(selected))
  const actions = await win.listActions('s00000001:0')
  check('H11 facade listActions', Array.isArray(actions) && actions.includes('Invoke'), JSON.stringify(actions))
  const set = await win.setValue('s00000001:1', 'v')
  check('H12 facade setValue', set.dispatched === true, JSON.stringify(set))
  const acted = await win.performAction('s00000001:2', 'Invoke')
  check('H13 facade performAction(Invoke)', acted.dispatched === true, JSON.stringify(acted))
  const badAct = await win.performAction('s00000001:0', 'ValuePattern.SetValue', 'x').catch((e) => e)
  check('H14 facade performAction 未声明 → CuaError CAPABILITY_UNAVAILABLE',
    badAct instanceof facade.CuaError && badAct.code === 'CAPABILITY_UNAVAILABLE', badAct?.code)
  const emittedBefore = emitted.length
  const quietTree = await win.getAccessibilityTree({ emit: false })
  check('H15 facade getAccessibilityTree emit:false 不触发 sink',
    /Save/.test(quietTree) && emitted.length === emittedBefore, `${emittedBefore}->${emitted.length}`)
  const imagesBefore = images.length
  const quietShot = await win.getScreenshot({ emit: false })
  check('H16 facade getScreenshot emit:false 不触发 sink',
    quietShot.bytes instanceof Uint8Array && images.length === imagesBefore, `${imagesBefore}->${images.length}`)
}

// ── I. 配置与 off/on 哨兵 ───────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const status = await call(s, 'computer_do', { action: 'status' })
  check('I1 status 含 PTC 行', /PTC：on/.test(status.result), String(status.result).slice(-120))
}

// ── J. ptc_call 轨迹审计 ────────────────────────────────────────────
{
  const s = session({ ptcBridge: 'on' })
  const traj = await import(pathToFileURL(join(work, 'lib', 'trajectory.js')).href)
  const dir = mkdtempSync(join(tmpdir(), 'dsh-cu-ptc-traj-'))
  const file = join(dir, 'trajectory.jsonl')
  let summary
  let shotData = ''
  traj.trajectoryStart({ file, meta: { test: 'ptc' } })
  try {
    await cuaCall(s, 'getCapabilities')
    await cuaCall(s, 'listApps')
    await cuaCall(s, 'getState', { appHandle: 'pid:4242', windowId: 77 })
    await cuaCall(s, 'invoke', { appHandle: 'pid:4242', snapshotId: 's00000001', elementId: 's00000001:0' })
    const shot = await cuaCall(s, 'screenshot', { appHandle: 'pid:4242', windowId: 77 })
    shotData = String(shot.data || '')
  } finally {
    summary = traj.trajectoryStop()
  }
  const text = readFileSync(file, 'utf8')
  const events = text.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))
  const calls = events.filter((e) => e.type === 'ptc_call')
  const methods = calls.map((e) => e.method)
  check('J1 ptc_call 覆盖 5 个方法', calls.length === 5
    && ['getCapabilities', 'listApps', 'getState', 'invoke', 'screenshot'].every((m) => methods.includes(m)),
  JSON.stringify(methods))
  const allowed = new Set(['t', 'ms', 'seq', 'type', 'parent', 'method', 'app', 'windowId', 'origin'])
  check('J2 ptc_call 不含 params/text/data', calls.every((e) => Object.keys(e).every((k) => allowed.has(k))),
    JSON.stringify(calls.map((e) => Object.keys(e))))
  check('J3 截图 base64 未落轨迹', shotData.length > 20 && !text.includes(shotData), `len=${shotData.length}`)
  check('J4 computer_cua 外壳透明', !events.some((e) => e.type === 'tool_start' && e.name === 'computer_cua')
    && summary?.tools === 2, `tools=${summary?.tools}`)
  const stateCall = calls.find((e) => e.method === 'getState')
  const invokeCall = calls.find((e) => e.method === 'invoke')
  check('J5 ptc_call 记录 app/windowId 目标', stateCall?.app === 'pid:4242' && stateCall?.windowId === 77
    && invokeCall?.app === 'pid:4242' && invokeCall?.windowId === null,
  JSON.stringify({ stateCall, invokeCall }))
  check('J6 默认 origin=main', calls.every((e) => e.origin === 'main'), JSON.stringify(calls.map((e) => e.origin)))
  rmSync(dir, { recursive: true, force: true })

  const subAgent = {
    id: 'ptc-sub',
    options: { provider: 'p', model: 'm' },
    session: {
      requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
      header: { origin: 'subagent' },
    },
  }
  const sub = session({ ptcBridge: 'on' }, { agent: subAgent })
  const dir2 = mkdtempSync(join(tmpdir(), 'dsh-cu-ptc-sub-'))
  const file2 = join(dir2, 'trajectory.jsonl')
  traj.trajectoryStart({ file: file2, meta: { test: 'ptc-sub' } })
  try {
    await cuaCall(sub, 'getCapabilities')
  } finally {
    traj.trajectoryStop()
  }
  const subCalls = readFileSync(file2, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => JSON.parse(l)).filter((e) => e.type === 'ptc_call')
  check('J7 子 Agent origin=subagent', subCalls.length === 1 && subCalls[0].origin === 'subagent',
    JSON.stringify(subCalls))
  rmSync(dir2, { recursive: true, force: true })

  const blocked = session({ ptcBridge: 'on', autonomy: { mode: 'auto', blockedApps: ['Notepad'] } })
  const dir3 = mkdtempSync(join(tmpdir(), 'dsh-cu-ptc-policy-'))
  const file3 = join(dir3, 'trajectory.jsonl')
  snapshotMod.clearSnapshot()
  delete globalThis.__ptcShowCall
  delete globalThis.__ptcScrollCall
  let blockedSummary
  traj.trajectoryStart({ file: file3, meta: { test: 'ptc-policy' } })
  try {
    await cuaCall(blocked, 'show', { appHandle: 'pid:4242', windowId: 77 })
    await cuaCall(blocked, 'scroll', { appHandle: 'pid:4242', windowId: 77, x: 10, y: 10, deltaLinesY: -1 })
  } finally {
    blockedSummary = traj.trajectoryStop()
  }
  const policyEvents = readFileSync(file3, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => JSON.parse(l)).filter((e) => e.type === 'policy_decision')
  const policyTools = policyEvents.map((e) => e.tool)
  check('J8 show/scroll 均 POLICY_DENIED', policyEvents.length >= 2
    && policyTools.includes('computer_activate') && policyTools.includes('computer_scroll'),
  JSON.stringify(policyTools))
  check('J9 策略拒绝不调用 native', globalThis.__ptcShowCall === undefined && globalThis.__ptcScrollCall === undefined)
  check('J10 策略审计不改变工具计数（仅 scroll 的观察）', blockedSummary?.tools === 1, `tools=${blockedSummary?.tools}`)
  rmSync(dir3, { recursive: true, force: true })
}

// ── K. native.js 持久 UIA sidecar（fake spawn，不启 PowerShell）────────
{
  const native = await import(new URL('../lib/ptc/native.js', import.meta.url).href)
  const args = { pid: 4242, hwnd: 77, screenX: 110, screenY: 120, deltaX: 0, deltaY: -2 }
  const textArgs = { pid: 4242, hwnd: 77, screenX: 110, screenY: 120, text: 'hello', prefix: '>', suffix: '<', selectionType: 'text' }
  const fakeChild = ({ respond = (req) => ({ ok: true, echo: req }), ready = true, error = null } = {}) => {
    const c = new EventEmitter()
    c.stdout = new EventEmitter()
    c.stderr = new EventEmitter()
    c.stdout.setEncoding = () => {}
    c.stderr.setEncoding = () => {}
    c.requests = []
    c.killed = false
    let buffer = ''
    let closed = false
    c.stdin = {
      write(chunk) {
        buffer += String(chunk)
        let idx
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 1)
          if (!line.trim()) continue
          let req
          try { req = JSON.parse(line) } catch { continue }
          c.requests.push(req)
          const out = respond(req)
          if (out === undefined) continue
          setImmediate(() => {
            if (closed) return
            if (out && out.__raw !== undefined) c.stdout.emit('data', String(out.__raw) + '\n')
            else c.stdout.emit('data', JSON.stringify(out) + '\n')
          })
        }
      },
      end() {},
    }
    c.kill = () => { closed = true; c.killed = true }
    setImmediate(() => {
      if (error) { c.emit('error', error); return }
      if (ready) c.stdout.emit('data', '{"ready":true}\n')
    })
    return c
  }

  const spawned = []
  const runner = native.createScrollRunner({
    platform: 'win32',
    scriptPath: 'fake-uia-scroll.ps1',
    exists: () => true,
    minTimeoutMs: 1,
    readyTimeoutMs: 60,
    spawnFn: (cmd, argv, opts) => {
      const c = fakeChild({ respond: (req) => ({ ok: true, code: 'ok', moved: true, scrolled: 2, echo: req }) })
      spawned.push({ cmd, argv, opts, child: c })
      return c
    },
  })
  const ok = await runner(args)
  const captured = spawned[0]
  const argv = captured?.argv || []
  check('K1 scroll 固定 argv（无请求参数）/ 无 shell',
    argv.includes('-File') && argv[argv.indexOf('-File') + 1] === 'fake-uia-scroll.ps1'
      && !argv.includes('-Hwnd') && !argv.includes('-TargetPid')
      && captured.opts.shell === false && captured.opts.windowsHide === true,
    JSON.stringify({ argv, opts: captured?.opts }))
  check('K2 成功 JSON 且请求字段正确', ok.ok === true && ok.scrolled === 2
    && ok.echo?.hwnd === 77 && ok.echo?.pid === 4242 && ok.echo?.deltaY === -2, JSON.stringify(ok))
  const ok2 = await runner({ ...args, deltaY: 3 })
  check('K2b 复用同一 helper 进程（不重复 spawn）', ok2.ok === true && spawned.length === 1
    && captured.child.requests.length === 2 && captured.child.requests[1].deltaY === 3,
  `spawns=${spawned.length} reqs=${captured.child.requests.length}`)

  const warmSpawned = []
  const warmRunner = native.createScrollRunner({
    platform: 'win32', scriptPath: 'fake-uia-warm.ps1', exists: () => true,
    minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: () => {
      const c = fakeChild({ respond: (req) => ({ ok: true, code: 'ok', scrolled: 1, echo: req }) })
      warmSpawned.push(c)
      return c
    },
  })
  const warmReady = await warmRunner.warm()
  const warmBeforeReq = warmSpawned[0]?.requests.length
  const warmFirst = await warmRunner(args)
  check('K2c warm 只发送只读 warm 命令并启动 sidecar，首个业务请求复用同一进程',
    warmReady === true && warmSpawned.length === 1 && warmBeforeReq === 1
      && warmSpawned[0].requests[0].cmd === 'warm'
      && warmFirst.ok === true && warmSpawned[0].requests.length === 2
      && warmSpawned[0].requests[1].deltaY === -2
      && typeof native.warmNativeUia === 'function',
    JSON.stringify({ warmReady, spawns: warmSpawned.length, warmBeforeReq, reqs: warmSpawned[0]?.requests.map((r) => r.cmd || 'scroll') }))
  warmRunner.stop?.()

  // K2d 预热跨代取消：ensureReady 期间 stop/apply/dispose 代次变化后，不再向 sidecar 发送 warm 请求
  const raceSpawned = []
  const raceRunner = native.createScrollRunner({
    platform: 'win32', scriptPath: 'fake-uia-warm-race.ps1', exists: () => true,
    minTimeoutMs: 1, readyTimeoutMs: 200,
    spawnFn: () => {
      const c = new EventEmitter()
      c.stdout = new EventEmitter()
      c.stderr = new EventEmitter()
      c.stdout.setEncoding = () => {}
      c.stderr.setEncoding = () => {}
      c.requests = []
      c.killed = false
      c.stdin = {
        write(line) {
          let req = null
          try { req = JSON.parse(line) } catch { return }
          if (req) c.requests.push(req)
        },
        end() {},
      }
      c.kill = () => { c.killed = true }
      raceSpawned.push(c)
      setTimeout(() => c.stdout.emit('data', '{"ready":true}\n'), 30)
      return c
    },
  })
  const runtimeMod = await import(new URL('../lib/runtimeState.js', import.meta.url).href)
  runtimeMod.bumpSessionGeneration('test warm race')
  const raceWarm = raceRunner.warm()
  runtimeMod.bumpSessionGeneration('test warm race stop')
  const raceRes = await raceWarm
  check('K2d warm 跨代取消：ensureReady 期间代次变化后不发送 warm 请求',
    raceRes === false && raceSpawned.length === 1 && raceSpawned[0].requests.length === 0,
    JSON.stringify({ raceRes, spawns: raceSpawned.length, reqs: raceSpawned[0]?.requests }))
  raceRunner.stop?.()

  const bad = native.createScrollRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true, minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: () => fakeChild({ respond: () => ({ __raw: 'oops' }) }),
  })
  const badR = await bad(args)
  check('K3 非 JSON 响应 → scroll_failed', badR.ok === false && badR.code === 'scroll_failed'
    && /oops|non-JSON/i.test(badR.error), JSON.stringify(badR))

  const nul = native.createScrollRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true, minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: () => fakeChild({ respond: () => ({ __raw: 'null' }) }),
  })
  const nulR = await nul(args)
  check('K4 非对象响应 → scroll_failed', nulR.ok === false && nulR.code === 'scroll_failed', JSON.stringify(nulR))

  const slow = native.createScrollRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true, minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: () => fakeChild({ respond: () => undefined }),
  })
  const slowR = await slow(args, { timeoutMs: 5 })
  check('K5 单请求超时 → timeout', slowR.ok === false && slowR.code === 'timeout', JSON.stringify(slowR))

  const thrown = native.createScrollRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true,
    spawnFn: () => { throw new Error('no spawn') },
  })
  const thrownR = await thrown(args)
  check('K6 启动抛错 → unavailable', thrownR.ok === false && thrownR.code === 'unavailable', JSON.stringify(thrownR))

  const errored = native.createScrollRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true,
    spawnFn: () => fakeChild({ ready: false, error: new Error('child failed') }),
  })
  const erroredR = await errored(args)
  check('K7 child error → unavailable', erroredR.ok === false && erroredR.code === 'unavailable', JSON.stringify(erroredR))

  const linux = native.createScrollRunner({ platform: 'linux' })
  const linuxR = await linux(args)
  check('K8 非 Windows → unavailable', linuxR.ok === false && linuxR.code === 'unavailable', JSON.stringify(linuxR))

  const missing = native.createScrollRunner({ platform: 'win32', exists: () => false })
  const missingR = await missing(args)
  check('K9 脚本缺失 → unavailable', missingR.ok === false && missingR.code === 'unavailable', JSON.stringify(missingR))

  const showLinux = native.createShowWindow({ platform: 'linux' })
  const showLinuxR = await showLinux({ pid: 1, hwnd: 2 })
  check('K10 show 非 Windows → unavailable', showLinuxR.ok === false && showLinuxR.code === 'unavailable')

  let seen = null
  const fakeShow = native.createShowWindow({
    platform: 'win32',
    native: async (payload, opts) => {
      seen = { payload, opts }
      return { ok: true, effect: 'unverifiable', warning_code: 'show_incomplete' }
    },
  })
  const shown = await fakeShow({ pid: 1, hwnd: 2 }, { timeoutMs: 7 })
  check('K11 show 原生响应原样透传', shown.effect === 'unverifiable' && shown.warning_code === 'show_incomplete'
    && seen?.payload?.hwnd === 2 && seen?.opts?.timeoutMs === 7, JSON.stringify({ shown, seen }))

  const textSpawned = []
  const textRunner = native.createTextRunner({
    platform: 'win32', scriptPath: 'fake-uia-text.ps1', exists: () => true,
    minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: (cmd, argv, opts) => {
      const c = fakeChild({ respond: (req) => ({ ok: true, selectedText: 'hello', echo: req }) })
      textSpawned.push({ cmd, argv, opts, child: c })
      return c
    },
  })
  const textOk = await textRunner(textArgs)
  const textCaptured = textSpawned[0]
  const textArgv = textCaptured?.argv || []
  check('K12 selectText 固定 argv（无请求参数）/ 无 shell',
    textArgv.includes('-File') && textArgv[textArgv.indexOf('-File') + 1] === 'fake-uia-text.ps1'
      && !textArgv.includes('-Hwnd') && !textArgv.includes('-TextB64')
      && textCaptured.opts.shell === false && textCaptured.opts.windowsHide === true,
    JSON.stringify({ argv: textArgv, opts: textCaptured?.opts }))
  check('K13 selectText 请求字段/base64 正确',
    textOk.ok === true && textOk.selectedText === 'hello'
      && Buffer.from(textOk.echo?.textB64 || '', 'base64').toString('utf8') === 'hello'
      && Buffer.from(textOk.echo?.prefixB64 || '', 'base64').toString('utf8') === '>'
      && Buffer.from(textOk.echo?.suffixB64 || '', 'base64').toString('utf8') === '<'
      && textOk.echo?.selectionType === 'text', JSON.stringify(textOk))
  const textOk2 = await textRunner({ ...textArgs, text: 'again' })
  check('K13b selectText 复用同一 helper 进程', textOk2.ok === true && textSpawned.length === 1
    && textCaptured.child.requests.length === 2
    && Buffer.from(textCaptured.child.requests[1].textB64, 'base64').toString('utf8') === 'again',
  `spawns=${textSpawned.length} reqs=${textCaptured.child.requests.length}`)
  const textLinux = native.createTextRunner({ platform: 'linux' })
  const textLinuxR = await textLinux(textArgs)
  check('K14 selectText 非 Windows → unavailable', textLinuxR.ok === false && textLinuxR.code === 'unavailable', JSON.stringify(textLinuxR))
  const textSlow = native.createTextRunner({
    platform: 'win32', scriptPath: 'x.ps1', exists: () => true, minTimeoutMs: 1, readyTimeoutMs: 60,
    spawnFn: () => fakeChild({ respond: () => undefined }),
  })
  const textSlowR = await textSlow(textArgs, { timeoutMs: 5 })
  check('K15 selectText 超时 → timeout', textSlowR.ok === false && textSlowR.code === 'timeout', JSON.stringify(textSlowR))

  const firstChild = textCaptured.child
  textRunner.stop()
  check('K16 stop 清理 helper 进程', firstChild.killed === true && textRunner.isRunning() === false,
    JSON.stringify({ killed: firstChild.killed, running: textRunner.isRunning() }))
  const restarted = await textRunner({ ...textArgs, text: 'restart' })
  check('K16b stop 后再次调用重新启动', restarted.ok === true && textSpawned.length === 2,
    `spawns=${textSpawned.length}`)
  textRunner.stop()
  runner.stop()
}

if (!state.failures) cleanupWork(work)
console.log(`\n结果：${state.failures ? '❌ ' + state.failures + ' 项失败' : '✅ 全部通过'}`)
process.exit(state.failures ? 1 : 0)
