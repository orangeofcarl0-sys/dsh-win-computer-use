/**
 * 工具面模式测试（surfaceMode，2026-11-10：dispatcher 默认 / hybrid）：
 *   dispatcher：只暴露 computer_do + screen_observe；23 个隐藏工具经 action="call" 路由。
 *   hybrid：再暴露 5 个高频原生工具；长尾经 dispatcher 路由。
 *   dynamic 已废弃移除。
 *
 * 覆盖：注册面、catalog、隐藏工具不可直接调用、guard/stop 锁存、参数校验、未知工具、
 * 图片透传（screen_zoom）、工具列表稳定、宿主 schema 断言。
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks, cleanupWork } from './lib/harness.mjs'

const work = makeWorkCopy('dispatcher')

writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'dispatcher'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified() { return false }

export function deliveryFailure(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  if (/foreground_unavailable|foreground unavailable/i.test(s)) return 'foreground'
  if (/background_unavailable|background unavailable/i.test(s)) return 'background'
  if (/delivery_failed|delivery failed/i.test(s)) return 'delivery_failed'
  return null
}

const PNG1x1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
const WINDOW = { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5 }
const ELEMENTS = [
  { element_index: 0, element_token: 'tok-0', role: 'Edit', label: 'body', value: 'hello', frame: { x: 120, y: 150, w: 300, h: 30 }, enabled: true },
  { element_index: 1, element_token: 'tok-1', role: 'Button', label: 'Save', frame: { x: 120, y: 200, w: 60, h: 24 }, enabled: true },
]
export const calls = []
export async function cuaCall(tool, args = {}) {
  calls.push({ tool, args: { ...args } })
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
  if (tool === 'list_windows') return { windows: [WINDOW] }
  if (tool === 'get_window_state') return {
    window: WINDOW, elements: ELEMENTS, element_count: ELEMENTS.length, total_element_count: ELEMENTS.length,
    screenshot_png_b64: PNG1x1, screenshot_mime_type: 'image/png', screenshot_width: 800, screenshot_height: 600,
    snapshot_id: 's00000001',
  }
  if (tool === 'zoom') return { screenshot_png_b64: PNG1x1, width: 200, height: 150 }
  if (tool === 'get_cursor_position') return { x: 10, y: 20 }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver(tool, payload) { return { value: await cuaCall(tool, payload), note: '' } }
`)

const plugin = await loadPlugin(work)
const pluginMod = await import(pathToFileURL(join(work, 'index.js')).href)
const { check, state } = makeChecks()
const dispatcher = await import(pathToFileURL(join(work, 'lib', 'dispatcher.js')).href)
const driverMod = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)

const cfgOf = (mode) => ({
  ttlMs: 60000, maxElements: 120, observeDedup: 'off', verboseReceipts: false,
  taskTimeoutMin: 5, maxTaskCalls: 3, supersession: 'note', allowedApps: [], cursorTheme: '',
  nativeImage: 'auto', visionProvider: 'p', visionModel: 'm', extremePatterns: [],
  passwordScan: 'off', deliveryMode: 'auto', surfaceMode: mode,
})

function session(mode) {
  const { reg, ctx, exec } = makeCtx({
    services: makeServices(),
    agent: {
      id: `dispatcher-${mode}`,
      options: { provider: 'p', model: 'm' },
      session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
    },
  })
  plugin.apply(ctx, cfgOf(mode))
  const call = (name, args = {}) => {
    const def = reg.get(name)
    if (!def) return Promise.resolve({ ok: false, result: `[not-visible] ${name}` })
    return def.execute(args, exec)
  }
  return { reg, ctx, exec, call }
}

// ── A. dispatcher ───────────────────────────────────────────────────
{
  const s = session('dispatcher')
  const names = [...s.reg.keys()].sort()
  check('A1 只暴露 computer_do + screen_observe', names.join(',') === 'computer_do,screen_observe', names.join(','))
  check('A2 隐藏工具不可直接调用', !s.reg.has('computer_click') && !s.reg.has('computer_menu'))

  const actionEnum = s.reg.get('computer_do').parameters?.properties?.action?.enum || []
  check('A3 computer_do 是 dispatcher 面（call/catalog/status）', actionEnum.includes('call') && actionEnum.includes('catalog') && !actionEnum.includes('enter'), actionEnum.join(','))

  const cat = await s.call('computer_do', { action: 'catalog' })
  check('A4 catalog 列出 23 个隐藏工具', cat.ok === true && (cat.tools || []).length === 23 && /computer_click/.test(cat.result) && /computer_menu/.test(cat.result) && /computer_activate/.test(cat.result) && /computer_batch/.test(cat.result) && /computer_popup/.test(cat.result), `tools=${(cat.tools || []).length}`)
  const defs = new Map(pluginMod.toolDefinitions().map((d) => [d.name, d]))
  const clickProps = defs.get('computer_click')?.parameters?.properties || {}
  const dragProps = defs.get('computer_drag')?.parameters?.properties || {}
  check('A4b click 暴露 modifier', Boolean(clickProps.modifier), Object.keys(clickProps).join(','))
  check('A4c drag 暴露 modifier/button/dwell_ms/from_zoom/steps',
    Boolean(dragProps.modifier) && Boolean(dragProps.button) && Boolean(dragProps.dwell_ms)
      && Boolean(dragProps.from_zoom) && Boolean(dragProps.steps),
    Object.keys(dragProps).join(','))
  check('A5 catalog 不改变注册面', s.reg.size === 2, `reg=${s.reg.size}`)
  check('A6 隐藏 click 不在注册表', !s.reg.has('computer_click'))

  let r = await s.call('computer_do', { action: 'call', tool: 'computer_click', args: { element: 0 } })
  check('A7 无快照时隐藏工具仍被 guard 拒绝', r.ok === false && /观察快照/.test(r.result), String(r.result).slice(0, 70))

  await s.call('screen_observe', { window: 'Stub' })
  r = await s.call('computer_do', { action: 'call', tool: 'computer_click', args: { element: 0 } })
  check('A8 dispatcher 成功调用隐藏 click', r.ok === true && /^\[computer_click\]/.test(r.result), String(r.result).slice(0, 70))

  r = await s.call('computer_do', { action: 'call', tool: 'computer_type', args: { element: 0, text: 'hi' } })
  check('A9 dispatcher 成功调用隐藏 type', r.ok === true && /^\[computer_type\]/.test(r.result), String(r.result).slice(0, 70))

  r = await s.call('computer_do', { action: 'call', tool: 'no_such_tool', args: {} })
  check('A10 未知工具给可用清单', r.ok === false && /未知工具/.test(r.result) && /computer_click/.test(r.result), String(r.result).slice(0, 70))

  const clickCallsBefore = driverMod.calls.filter((c) => c.tool === 'click').length
  r = await s.call('computer_do', { action: 'call', tool: 'computer_click', args: {} })
  const clickCallsAfter = driverMod.calls.filter((c) => c.tool === 'click').length
  check('A11 隐藏工具参数校验生效（零驱动派发）',
    r.ok === false && /computer_click/.test(r.result) && /(必须提供|element|x\/y|参数)/.test(r.result)
      && clickCallsAfter === clickCallsBefore,
    JSON.stringify({ result: String(r.result).slice(0, 100), clickCallsBefore, clickCallsAfter }))

  r = await s.call('computer_do', { action: 'call', tool: 'computer_stop', args: {} })
  check('A12 dispatcher 调用 stop 成功', r.ok === true && /computer_stop/.test(r.result), String(r.result).slice(0, 70))
  r = await s.call('computer_do', { action: 'call', tool: 'computer_click', args: { element: 0 } })
  check('A13 stop 锁存对隐藏工具生效', r.ok === false && /停止/.test(r.result), String(r.result).slice(0, 70))
  r = await s.call('computer_do', { action: 'call', tool: 'computer_resume', args: {} })
  check('A14 dispatcher 仍能调用 resume 解锁', r.ok === true && /computer_resume/.test(r.result), String(r.result).slice(0, 70))

  await s.call('screen_observe', { window: 'Stub' })
  r = await s.call('computer_do', { action: 'call', tool: 'screen_zoom', args: { pid: 42, window_id: 7, x1: 0, y1: 0, x2: 100, y2: 80 } })
  check('A15 screen_zoom 图片经 dispatcher 透传', r.ok === true && r.image && String(r.image.mediaType).startsWith('image/'), `ok=${r.ok} image=${r.image ? r.image.mediaType : 'none'} result=${String(r.result).slice(0, 80)}`)
  check('A15b screen_zoom data 保留 crop/fromZoom/坐标空间', Boolean(r.data && r.data.crop
    && r.data.crop.x === 0 && r.data.crop.y === 0 && r.data.fromZoom === true
    && r.data.coordinateSpace === 'zoom-image-px' && !('scale' in r.data.crop)), JSON.stringify(r.data))
  const apps = await s.call('computer_do', { action: 'call', tool: 'app_list', args: {} })
  check('A15c app_list data 保留 apps', apps.ok === true && Array.isArray(apps.data?.apps), JSON.stringify(apps.data))
  const blocks = s.reg.get('computer_do').output.render({}, r)
  check('A16 computer_do render 输出图片块', Array.isArray(blocks) && blocks.some((b) => b.type === 'image'), JSON.stringify(blocks.map((b) => b.type)))

  check('A17 全程 tools 列表未变化', s.reg.size === 2, `reg=${s.reg.size}`)

  const doDesc = s.reg.get('computer_do').description || ''
  check('A18 computer_do 描述含通用快照前置与干扰层级', /query 只读且会清除旧快照/.test(doDesc)
    && /snapshot_id/.test(doDesc)
    && /干扰层级.*先观察.*后台.*deliveryMode=auto.*foreground=true/.test(doDesc), doDesc.slice(0, 200))
}

// ── B. hybrid ───────────────────────────────────────────────────────
{
  const s = session('hybrid')
  const names = [...s.reg.keys()].sort()
  const hotExpected = [...dispatcher.STABLE_TOOLS, ...dispatcher.HOT_TOOLS].sort()
  check('B1 暴露 computer_do + screen_observe + 5 个热工具', names.join(',') === hotExpected.join(',') && s.reg.size === 7, names.join(','))
  check('B2 长尾工具不可直接调用', !s.reg.has('computer_menu') && !s.reg.has('computer_clipboard'))

  const actionEnum = s.reg.get('computer_do').parameters?.properties?.action?.enum || []
  check('B3 computer_do 是 dispatcher 面', actionEnum.includes('call') && actionEnum.includes('catalog') && !actionEnum.includes('enter'), actionEnum.join(','))

  const cat = await s.call('computer_do', { action: 'catalog' })
  const catNames = cat.tools || []
  check('B4 catalog 只列长尾（不含热工具）', cat.ok === true && catNames.includes('computer_menu') && !catNames.includes('computer_click') && !catNames.includes('computer_type'), catNames.join(','))

  await s.call('screen_observe', { window: 'Stub' })
  let r = await s.call('computer_click', { element: 0 })
  check('B5 热工具可直接调用', r.ok === true && !/not-visible/.test(String(r.result)), String(r.result).slice(0, 70))

  r = await s.call('computer_do', { action: 'call', tool: 'computer_menu', args: { pid: 42, window_id: 7, path: JSON.stringify(['File', 'Save']) } })
  check('B6 长尾菜单经 dispatcher 调用', r.ok === true && /^\[computer_menu\]/.test(r.result), String(r.result).slice(0, 70))

  r = await s.call('computer_do', { action: 'call', tool: 'computer_click', args: { element: 0 } })
  check('B7 已直接可见的热工具不被 dispatcher 重复路由', r.ok === false && /直接可见/.test(r.result), String(r.result).slice(0, 70))

  check('B8 工具列表全程稳定', s.reg.size === 7, `reg=${s.reg.size}`)
}

// ── C. 默认模式是 dispatcher ───────────────────────────────────────
{
  const s = session(undefined)
  check('C1 未指定 surfaceMode 时默认 dispatcher（2 个可见）', s.reg.size === 2 && [...s.reg.keys()].sort().join(',') === 'computer_do,screen_observe', [...s.reg.keys()].join(','))
  const actionEnum = s.reg.get('computer_do').parameters?.properties?.action?.enum || []
  check('C2 默认模式没有 enter/exit', actionEnum.includes('call') && !actionEnum.includes('enter') && !actionEnum.includes('exit'), actionEnum.join(','))
}

// ── D. 清单/宿主 schema 守门 ───────────────────────────────────────
{
  const probe = session('dispatcher')
  const cat = await probe.call('computer_do', { action: 'catalog' })
  const missingHot = dispatcher.HOT_TOOLS.filter((n) => !(cat.tools || []).includes(n))
  check('D1 HOT_TOOLS 都在 dispatcher 隐藏清单', missingHot.length === 0, missingHot.join(',') || dispatcher.HOT_TOOLS.join(','))
  const modes = dispatcher.SURFACE_MODES
  check('D2 surfaceMode 枚举含 dispatcher/hybrid/expand 且无 dynamic',
    modes.includes('dispatcher') && modes.includes('hybrid') && modes.includes('expand') && !modes.includes('dynamic'),
    modes.join(','))

  const t = await import('@deepseek-ai/dsh-tools')
  for (const mode of ['dispatcher', 'hybrid']) {
    const s = session(mode)
    const bad = []
    for (const [name, def] of s.reg) {
      try { t.assertSupportedJsonSchema(def.output.schema) } catch (e) { bad.push(`${name}: ${String(e.message).slice(0, 60)}`) }
    }
    check(`D3 ${mode} 所有输出 schema 通过宿主断言`, bad.length === 0, bad.join(' | '))
  }
}


// ── E. 能力—应用面 catalog 查询 ─────────────────────────────────────
{
  const s = session('dispatcher')
  const plain = await s.call('computer_do', { action: 'catalog' })
  check('E1 无 query catalog 保持 23 个隐藏工具并附能力/应用查询提示',
    plain.ok === true && (plain.tools || []).length === 23
      && /能力\/应用查询：query=/.test(plain.result) && /canvas/.test(plain.result) && /dialog/.test(plain.result),
    String(plain.result).slice(-160))
  const app = await s.call('computer_do', { action: 'catalog', query: 'canvas' })
  check('E2 应用查询返回条件类路由视图与隐藏工具',
    app.ok === true && /能力—应用面：条件类 canvas-self-drawn/.test(app.result)
      && /首选：/.test(app.result) && /避免：/.test(app.result)
      && (app.tools || []).includes('screen_zoom') && (app.tools || []).includes('computer_drag')
      && /screen_zoom\(/.test(app.result),
    `tools=${(app.tools || []).join(',')} result=${String(app.result).slice(0, 90)}`)
  const cap = await s.call('computer_do', { action: 'catalog', query: 'ocr' })
  check('E3 能力查询返回能力目录视图并标注直接可见工具',
    cap.ok === true && /能力—应用面：能力 observe.augment/.test(cap.result)
      && /visualEnhance:auto/.test(cap.result) && /直接可见：screen_observe/.test(cap.result)
      && Array.isArray(cap.tools) && cap.tools.length === 0,
    String(cap.result).slice(0, 120))
  const tool = await s.call('computer_do', { action: 'catalog', query: 'verify' })
  check('E4 工具名查询优先走普通 catalog，不被能力关键词劫持',
    tool.ok === true && (tool.tools || []).includes('computer_verify')
      && /^可用桌面工具/.test(tool.result) && !/能力—应用面/.test(tool.result),
    String(tool.result).slice(0, 100))
  const none = await s.call('computer_do', { action: 'catalog', query: 'zzz_no_surface_match' })
  check('E5 未匹配查询保持空工具结果', none.ok === true && (none.tools || []).length === 0, `tools=${(none.tools || []).length}`)
  const task = await s.call('computer_do', { action: 'catalog', query: 'form' })
  check('E6 任务族查询可返回任务族路由视图',
    task.ok === true && /能力—应用面：任务族 form-entry/.test(task.result) && (task.tools || []).includes('computer_type'),
    String(task.result).slice(0, 100))
}

if (!state.failures) cleanupWork(work)
console.log(`\n结果：${state.failures ? '❌ ' + state.failures + ' 项失败' : '✅ 全部通过'}`)
process.exit(state.failures ? 1 : 0)
