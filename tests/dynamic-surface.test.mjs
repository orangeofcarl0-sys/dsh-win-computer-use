/**
 * expand 工具面测试（dsh 0.3 opt-in 展开面，2026-12-14）：
 *   - 初始仍只可见 computer_do + screen_observe；23 个隐藏工具按 6 组展开；
 *   - dsh 0.3 用真实 AgentToolRegistry + ToolStep：per-Agent 隔离、下一步生效；
 *   - computer_do({action:"expand"}) 只增不减、幂等；status/catalog/call 随可见集变化；
 *   - 展开工具仍是同一批 defineTool 包装对象（走 wrap/guard/stop/schema）；
 *   - PTC computer_cua 与 expand 两套注册表共存；0.2.2 缺 include 时明确降级。
 *
 * 边界：这是离线宿主契约测试，不包含真实 dsh 进程的 tool-addition/缓存实测；
 * 真机集成探针与缓存测量见 docs/DYNAMIC-SURFACE.md §5（未完成前不写成实测）。
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeWorkCopy, writeStubDriver, loadPlugin, makeChecks, cleanupWork, validateSchema } from './lib/harness.mjs'

const work = makeWorkCopy('dynamic-surface')

writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'dynamic-surface'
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
export async function cuaCall(tool, args = {}) {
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
const dispatcher = await import(pathToFileURL(join(work, 'lib', 'dispatcher.js')).href)
const { AgentToolRegistry, ToolStep } = await import('@deepseek-ai/dsh-tools/pipeline')
const { check, state } = makeChecks()

const baseCfg = (overrides = {}) => ({
  ttlMs: 60000, maxElements: 120, observeDedup: 'off', verboseReceipts: false,
  taskTimeoutMin: 5, maxTaskCalls: 3, supersession: 'note', allowedApps: [], cursorTheme: '',
  nativeImage: 'auto', visionProvider: 'p', visionModel: 'm', extremePatterns: [],
  passwordScan: 'off', deliveryMode: 'background', cursorMotion: 'off', actionGuard: 'off',
  surfaceMode: 'expand', ptcBridge: 'off', ...overrides,
})

/** 假 dsh 0.3 宿主：真实 AgentToolRegistry + 事件/agents 服务；可选 legacy 去掉 include 模拟 0.2.2。 */
function makeHost({ agents = [], services = {}, include = true } = {}) {
  const registered = new Map()
  const globalRegistrations = []
  const included = []
  const handlers = new Map()
  const warnLog = []
  for (const agent of agents) {
    if (!agent.ctx) agent.ctx = { preset: 'standard' }
    if (!agent.session) agent.session = { header: { origin: 'main' }, requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) }
  }
  const agentService = {
    list: () => [...agents],
    get: (id) => agents.find((a) => a.id === id),
  }
  const allServices = { ...services, agents: services.agents || agentService }
  const ctx = {
    get: (n) => (n === 'agents' ? allServices.agents : allServices[n]),
    logger: {
      info() {},
      warn: (m) => warnLog.push(String(m)),
      error: (m) => warnLog.push(String(m)),
    },
    tools: {
      register(def, options = {}) {
        registered.set(def.name, def)
        globalRegistrations.push({ def, options })
        return () => registered.delete(def.name)
      },
      ...(include
        ? {
          include(reg) {
            included.push(reg)
            return () => {
              const i = included.indexOf(reg)
              if (i >= 0) included.splice(i, 1)
            }
          },
        }
        : {}),
    },
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, [])
      handlers.get(event).push(fn)
      return () => {
        const list = handlers.get(event) || []
        const i = list.indexOf(fn)
        if (i >= 0) list.splice(i, 1)
      }
    },
  }
  const fire = (event, ...args) => {
    for (const fn of handlers.get(event) || []) fn(...args)
  }
  const toolNames = (agent) => [...new Set([
    ...registered.keys(),
    ...included.flatMap((r) => r.getAll(agent).map((d) => d.name)),
  ])]
  const findDef = (agent, name) => {
    if (registered.has(name)) return registered.get(name)
    for (const r of included) {
      const d = r.getAll(agent).find((x) => x.name === name)
      if (d) return d
    }
    return undefined
  }
  const execFor = (agent) => ({ agent, signal: new AbortController().signal, get signalSet() { return true } })
  const call = async (agent, name, args = {}) => {
    const def = findDef(agent, name)
    if (!def) return { ok: false, result: `[unresolved] ${name}` }
    return def.execute(args, execFor(agent))
  }
  const captureStep = (agent) => ToolStep.capture({
    getAll: (scope) => included.flatMap((r) => r.getAll(scope)),
  }, agent)
  return { ctx, agents, registered, globalRegistrations, included, handlers, fire, warnLog, toolNames, findDef, execFor, call, captureStep }
}

const sorted = (a) => [...a].sort()
const agentOf = (id, preset = 'standard') => ({
  id, ctx: { preset },
  session: { header: { origin: 'main' }, requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
})

// ── A. 常量、分组与校验 ─────────────────────────────────────────────
{
  check('A1 SURFACE_MODES 含 dispatcher/hybrid/expand 且无 dynamic',
    sorted(dispatcher.SURFACE_MODES).join(',') === 'dispatcher,expand,hybrid', dispatcher.SURFACE_MODES.join(','))
  check('A2 visibleToolsForMode(expand) 仍是 2 个稳定入口',
    sorted(dispatcher.visibleToolsForMode('expand')).join(',') === 'computer_do,screen_observe')
  const groups = dispatcher.EXPAND_GROUPS
  const groupNames = dispatcher.EXPAND_GROUP_NAMES
  check('A3 分组名与数量', groupNames.join(',') === 'observe,actions,apps,verify,ops,task', groupNames.join(','))
  const flat = groupNames.flatMap((g) => [...groups[g]])
  const unique = new Set(flat)
  const counts = Object.fromEntries(groupNames.map((g) => [g, groups[g].length]))
  check('A4 分组覆盖 23 个隐藏工具且互不重复',
    flat.length === 23 && unique.size === 23
      && counts.observe === 2 && counts.actions === 10 && counts.apps === 3
      && counts.verify === 2 && counts.ops === 5 && counts.task === 1, JSON.stringify(counts))

  const all = dispatcher.resolveExpandGroups(undefined)
  check('A5 省略 groups = 全部 23 个工具',
    all.ok === true && all.groups.length === 6 && all.tools.length === 23, JSON.stringify(all.groups))
  const actions = dispatcher.resolveExpandGroups(['actions'])
  check('A6 子集 actions = 10 个工具且保留分组顺序',
    actions.ok === true && actions.groups.join(',') === 'actions'
      && actions.tools.length === 10 && actions.tools[0] === 'computer_click'
      && actions.tools.includes('computer_batch') && actions.tools.includes('computer_wait'), actions.tools.join(','))
  const dup = dispatcher.resolveExpandGroups(['task', 'observe', 'task'])
  check('A7 重复/乱序分组规范化且去重',
    dup.ok === true && dup.groups.join(',') === 'observe,task' && dup.tools.join(',') === 'screen_zoom,computer_popup,computer_task',
    JSON.stringify(dup))

  const unknown = dispatcher.resolveExpandGroups(['actions', 'bogus'])
  check('A8 未知分组明确报错并列出可用分组',
    unknown.ok === false && /bogus/.test(unknown.error) && /observe, actions, apps, verify, ops, task/.test(unknown.error),
    unknown.error)
  const empty = dispatcher.resolveExpandGroups([])
  check('A9 空数组报错且提示省略=全部', empty.ok === false && /不能为空数组/.test(empty.error) && /省略/.test(empty.error), empty.error)
  const nonArr = dispatcher.resolveExpandGroups('actions')
  check('A10 非数组 groups 报错', nonArr.ok === false && /必须是分组名数组/.test(nonArr.error), nonArr.error)
}

// ── B. expand 宿主注册面与基本展开 ───────────────────────────────────
const a1 = agentOf('a1')
const a2 = agentOf('a2')
const host = makeHost({ agents: [a1, a2] })
plugin.apply(host.ctx, baseCfg())
{
  check('B1 expand 使用真实 AgentToolRegistry include',
    host.included.length === 1 && host.included[0] instanceof AgentToolRegistry,
    host.included.map((r) => r.constructor?.name).join(','))
  check('B2 expand 不走全局 ctx.tools.register', host.globalRegistrations.length === 0 && host.registered.size === 0,
    `registered=${host.registered.size}`)
  check('B3 初始两个 Agent 都只可见 2 个稳定入口',
    sorted(host.toolNames(a1)).join(',') === 'computer_do,screen_observe'
      && sorted(host.toolNames(a2)).join(',') === 'computer_do,screen_observe',
    `a1=${host.toolNames(a1)} a2=${host.toolNames(a2)}`)
  check('B4 未展开工具对 Agent 不可解析（host getAll 不含、无定义对象）',
    !host.toolNames(a1).includes('computer_click') && host.findDef(a1, 'computer_click') === undefined)
  const allNative = host.included[0].getAll()
  check('B5 expand 注册表含全部 25 个原生工具（不含 PTC-only）',
    allNative.length === 25 && !allNative.some((d) => d.name === 'computer_cua')
      && pluginMod.toolDefinitions().length === 25,
    `native=${allNative.length} defs=${pluginMod.toolDefinitions().length}`)

  const doDef = host.findDef(a1, 'computer_do')
  const actionEnum = doDef.parameters?.properties?.action?.enum || []
  check('B6 expand 的 computer_do 暴露 action=expand 与 groups',
    actionEnum.includes('expand') && actionEnum.includes('call') && actionEnum.includes('catalog')
      && actionEnum.includes('status') && Array.isArray(doDef.parameters?.properties?.groups?.items?.enum),
    actionEnum.join(','))
  const groupParamEnum = doDef.parameters?.properties?.groups?.items?.enum || []
  check('B7 groups 参数枚举 6 个分组', groupParamEnum.join(',') === 'observe,actions,apps,verify,ops,task', groupParamEnum.join(','))

  const t = await import('@deepseek-ai/dsh-tools')
  const badSchemas = []
  for (const def of allNative) {
    try { t.assertSupportedJsonSchema(def.output.schema) } catch (e) { badSchemas.push(`${def.name}: ${String(e.message).slice(0, 60)}`) }
  }
  check('B8 25 个输出 schema 通过宿主断言', badSchemas.length === 0, badSchemas.join(' | '))
  const outProps = Object.keys(doDef.output.schema.properties)
  check('B9 computer_do 输出声明 groups/addedTools/effective',
    outProps.includes('groups') && outProps.includes('addedTools') && outProps.includes('effective'), outProps.join(','))

  const stepBefore = host.captureStep(a1)
  check('B10 展开前 ToolStep 声明不含 computer_click',
    stepBefore.declarations.length === 2 && !stepBefore.declarations.some((d) => d.name === 'computer_click'),
    stepBefore.declarations.map((d) => d.name).join(','))

  // 非法 expand：未知分组/空数组/非数组都不改变状态
  // 注：defineTool 的参数 schema 会先拒绝未知枚举/非数组（宿主返回 INVALID_ARGS）；
  // 空数组通过 schema 后由 resolveExpandGroups 拒绝。两条路径都必须是明确失败。
  const callSafe = async (agent, name, args) => {
    try { return await host.call(agent, name, args) } catch (err) { return { ok: false, result: `✗ ${String(err?.message || err)}` } }
  }
  let r = await callSafe(a1, 'computer_do', { action: 'expand', groups: ['bogus'] })
  check('B11 未知分组被拒且不改变可见集',
    r.ok === false && (/未知分组|must be one of/.test(r.result)) && host.toolNames(a1).length === 2, String(r.result).slice(0, 100))
  r = await callSafe(a1, 'computer_do', { action: 'expand', groups: [] })
  check('B12 空数组被拒且不改变可见集',
    r.ok === false && /不能为空数组/.test(r.result) && host.toolNames(a1).length === 2, String(r.result).slice(0, 90))
  r = await callSafe(a1, 'computer_do', { action: 'expand', groups: 'actions' })
  check('B13 非数组 groups 被拒', r.ok === false && (/必须是分组名数组|invalid arguments/.test(r.result)), String(r.result).slice(0, 90))
  r = await callSafe(a1, 'computer_do', { action: 'expand', groups: ['computer_cua'] })
  check('B14 不能通过分组展开 PTC-only computer_cua',
    r.ok === false && (/未知分组|must be one of/.test(r.result)) && host.findDef(a1, 'computer_cua') === undefined,
    String(r.result).slice(0, 90))

  // 无 Agent 上下文：拒绝，不落全局状态
  r = await doDef.execute({ action: 'expand', groups: ['actions'] }, { agent: null, signal: new AbortController().signal })
  check('B15 无 Agent 上下文 expand 明确拒绝',
    r.ok === false && /Agent 上下文/.test(r.result) && host.toolNames(a2).length === 2, String(r.result).slice(0, 80))

  // 正常展开 actions（a1）
  r = await host.call(a1, 'computer_do', { action: 'expand', groups: ['actions'] })
  check('B16 expand actions 回执字段完整',
    r.ok === true && r.surface === 'expand' && r.effective === 'next-step'
      && r.groups?.join(',') === 'actions' && r.addedTools?.length === 10
      && r.addedTools.includes('computer_click') && r.addedTools.includes('computer_batch') && r.addedTools.includes('computer_wait'),
    JSON.stringify({ ok: r.ok, surface: r.surface, effective: r.effective, groups: r.groups, added: r.addedTools?.length }))
  check('B17 回执明确下一步生效与 UNKNOWN_TOOL',
    /下一条模型请求/.test(r.result) && /UNKNOWN_TOOL/.test(r.result) && /当前步骤/.test(r.result),
    String(r.result).slice(0, 120))
  const schemaIssues = validateSchema(doDef.output.schema, r)
  check('B18 expand 回执通过输出 schema', schemaIssues.length === 0, schemaIssues.join(' | '))
  check('B19 a1 可见集=2+10；a2 仍=2（per-Agent 隔离）',
    host.toolNames(a1).length === 12 && sorted(host.toolNames(a1)).includes('computer_click')
      && host.toolNames(a2).length === 2 && !host.toolNames(a2).includes('computer_click'),
    `a1=${host.toolNames(a1).length} a2=${host.toolNames(a2).length}`)
  const stepOld = stepBefore
  const stepNew = host.captureStep(a1)
  check('B20 旧 ToolStep 不含新增工具；新捕获含（下一步生效边界）',
    !stepOld.declarations.some((d) => d.name === 'computer_click')
      && stepNew.declarations.some((d) => d.name === 'computer_click'),
    `old=${stepOld.declarations.length} new=${stepNew.declarations.length}`)
  check('B21 展开工具与 toolDefinitions() 是同一定义对象（未绕过 defineTool/wrap）',
    host.included[0].getAll(a1).find((d) => d.name === 'computer_click')
      === pluginMod.toolDefinitions().find((d) => d.name === 'computer_click'))

  // 重复 expand 幂等
  r = await host.call(a1, 'computer_do', { action: 'expand', groups: ['actions'] })
  check('B22 重复 expand 幂等：already-expanded / addedTools 为空',
    r.ok === true && r.effective === 'already-expanded' && r.addedTools?.length === 0
      && /无新增/.test(r.result) && host.toolNames(a1).length === 12,
    JSON.stringify({ effective: r.effective, added: r.addedTools }))

  // 分组累加 + 规范顺序
  r = await host.call(a1, 'computer_do', { action: 'expand', groups: ['observe'] })
  check('B23 追加 observe：新增 screen_zoom/computer_popup，groups 累计按规范顺序',
    r.ok === true && r.effective === 'next-step' && r.addedTools?.join(',') === 'screen_zoom,computer_popup'
      && r.groups?.join(',') === 'observe,actions', JSON.stringify({ groups: r.groups, added: r.addedTools }))

  // status / catalog / call 随可见集变化
  let status = await host.call(a1, 'computer_do', { action: 'status' })
  check('B24 status 显示 surface=expand / 已展开分组 / 直接可见',
    status.ok === true && status.surface === 'expand' && status.groups?.join(',') === 'observe,actions'
      && /surface=expand/.test(status.result) && /已展开分组：observe, actions/.test(status.result)
      && /直接可见：.*computer_click/.test(status.result) && status.tools?.length === 11,
    String(status.result).slice(0, 140))
  const statusIssues = validateSchema(doDef.output.schema, status)
  check('B25 status 回执通过输出 schema', statusIssues.length === 0, statusIssues.join(' | '))
  const statusA2 = await host.call(a2, 'computer_do', { action: 'status' })
  check('B26 a2 的 status 保持折叠态', statusA2.groups?.length === 0 && statusA2.tools?.length === 23,
    JSON.stringify({ groups: statusA2.groups, tools: statusA2.tools?.length }))

  const cat = await host.call(a1, 'computer_do', { action: 'catalog' })
  check('B27 catalog 只列仍隐藏的 11 个工具且提示 expand',
    cat.ok === true && cat.tools?.length === 11 && !cat.tools.includes('computer_click')
      && cat.tools.includes('computer_menu') && /action="expand"/.test(cat.result),
    JSON.stringify({ n: cat.tools?.length, tail: cat.result.slice(-80) }))
  const catIssues = validateSchema(doDef.output.schema, cat)
  check('B28 catalog 回执通过输出 schema', catIssues.length === 0, catIssues.join(' | '))

  r = await host.call(a1, 'computer_do', { action: 'call', tool: 'computer_click', args: { element: 0 } })
  check('B29 已展开工具不再经 dispatcher 路由（提示直接调用）',
    r.ok === false && /已直接可见/.test(r.result), String(r.result).slice(0, 80))

  // 未展开工具仍可经 dispatcher 路由；展开工具直接调用走完整 wrap 管线
  r = await host.call(a1, 'screen_observe', { window: 'Stub' })
  check('B30 直接调用稳定入口 screen_observe 成功', r.ok === true, String(r.result).slice(0, 70))
  r = await host.call(a1, 'computer_click', { element: 0, bogus: 1 })
  check('B31 展开工具直接调用仍拒绝未知参数（wrap 管线）',
    r.ok === false && /未知参数/.test(r.result) && /bogus/.test(r.result), String(r.result).slice(0, 100))
  r = await host.call(a1, 'computer_click', { element: 0 })
  check('B32 展开工具直接调用成功（经 guard/快照/动作）',
    r.ok === true && /点击完成/.test(r.result), String(r.result).slice(0, 90))
  await host.call(a1, 'screen_observe', { window: 'Stub' })
  r = await host.call(a1, 'computer_do', { action: 'call', tool: 'computer_menu', args: { pid: 42, window_id: 7, path: JSON.stringify(['File', 'Save']) } })
  check('B33 未展开工具仍经 computer_do.call 路由',
    r.ok === true && /^\[computer_menu\]/.test(r.result), String(r.result).slice(0, 80))

  // 展开 ops 验证 stop/resume 锁存仍生效；展开全部后隐藏为 0
  r = await host.call(a1, 'computer_do', { action: 'expand', groups: ['ops'] })
  check('B34 追加 ops 分组', r.ok === true && r.addedTools?.length === 5 && r.groups?.join(',') === 'observe,actions,ops')
  r = await host.call(a1, 'computer_stop', {})
  check('B35 展开的 computer_stop 可调用', r.ok === true && /已停止/.test(r.result), String(r.result).slice(0, 60))
  r = await host.call(a1, 'computer_click', { element: 0 })
  check('B36 stop 锁存对展开工具生效', r.ok === false && /已停止/.test(r.result), String(r.result).slice(0, 70))
  r = await host.call(a1, 'computer_resume', {})
  check('B37 展开的 computer_resume 可解锁', r.ok === true, String(r.result).slice(0, 60))

  r = await host.call(a1, 'computer_do', { action: 'expand' })
  check('B38 省略 groups 展开剩余 6 个工具（总共 23 个隐藏全部可见）',
    r.ok === true && r.groups?.length === 6 && r.addedTools?.length === 6
      && r.groups.join(',') === 'observe,actions,apps,verify,ops,task'
      && host.toolNames(a1).length === 25,
    JSON.stringify({ added: r.addedTools?.length, total: host.toolNames(a1).length }))
  const catAll = await host.call(a1, 'computer_do', { action: 'catalog' })
  check('B39 全部展开后 catalog 为空',
    catAll.ok === true && catAll.tools?.length === 0 && /可用桌面工具（0）/.test(catAll.result), String(catAll.result).slice(0, 80))
  r = await host.call(a1, 'computer_do', { action: 'call', tool: 'computer_menu', args: {} })
  check('B40 全部展开后 call 仍拒绝已直接可见工具',
    r.ok === false && /已直接可见/.test(r.result), String(r.result).slice(0, 80))

  // 新 Agent 生命周期：agent/created 初始折叠；互不影响
  const a3 = agentOf('a3')
  host.agents.push(a3)
  host.fire('agent/created', { agent: a3 })
  check('B41 agent/created 新 Agent 初始折叠（2 个）', host.toolNames(a3).length === 2, host.toolNames(a3).join(','))
  r = await host.call(a3, 'computer_do', { action: 'expand', groups: ['task'] })
  check('B42 新 Agent 可独立展开 task',
    r.ok === true && r.addedTools?.join(',') === 'computer_task'
      && host.toolNames(a3).length === 3 && host.toolNames(a3).includes('computer_task'),
    JSON.stringify({ added: r.addedTools, total: host.toolNames(a3).length }))
  check('B43 新 Agent 展开不影响 a1 的可见集', host.toolNames(a1).length === 25 && host.toolNames(a2).length === 2)

  // preset 切换事件：保留已有展开状态，不丢工具
  a1.ctx.preset = 'ptc'
  host.fire('session/event', { id: 'a1' }, { type: 'agent-preset/selected' })
  check('B44 preset 切换事件后 a1 展开状态保留',
    host.toolNames(a1).length === 25 && host.toolNames(a1).includes('computer_click'))
  // 空白会话切 preset 产生的新 Agent（先走 session/event，没有 agent/created）：初始化折叠
  const a4 = agentOf('a4', 'ptc')
  host.agents.push(a4)
  host.fire('session/event', { id: 'a4' }, { type: 'agent-preset/selected' })
  check('B45 session/event 新 Agent 初始化折叠（2 个）',
    host.toolNames(a4).length === 2 && !host.toolNames(a4).includes('computer_click'),
    host.toolNames(a4).join(','))
  host.fire('session/event', { id: 'a1' }, { type: 'some/other-event' })
  check('B46 非 preset 事件不改变可见集', host.toolNames(a3).length === 3 && host.toolNames(a4).length === 2)
}

// ── C. dispatcher 模式下 schema 不暴露 expand；apply 重置展开状态 ─────
{
  const d1 = agentOf('d1')
  const dh = makeHost({ agents: [d1] })
  plugin.apply(dh.ctx, baseCfg({ surfaceMode: 'dispatcher' }))
  const doDef = dh.registered.get('computer_do') || dh.findDef(d1, 'computer_do')
  const actionEnum = doDef?.parameters?.properties?.action?.enum || []
  check('C1 dispatcher 的 computer_do 不暴露 expand/groups',
    actionEnum.join(',') === 'call,catalog,status' && !('groups' in (doDef?.parameters?.properties || {})),
    `${actionEnum.join(',')} keys=${Object.keys(doDef?.parameters?.properties || {})}`)
  let r
  try {
    r = await dh.call(d1, 'computer_do', { action: 'expand', groups: ['actions'] })
  } catch (err) {
    r = { ok: false, result: `✗ ${String(err?.message || err)}` }
  }
  check('C2 dispatcher 直调 action=expand 被拒（schema 枚举拒绝）',
    r.ok === false && /must be one of|只在 surfaceMode=expand/.test(r.result)
      && dh.registered.size === 2 && !dh.registered.has('computer_click'),
    String(r.result).slice(0, 110))

  // 用同一 Agent 对象在新 apply 上验证状态重置
  const resetHost = makeHost({ agents: [a1] })
  plugin.apply(resetHost.ctx, baseCfg())
  const status = await resetHost.call(a1, 'computer_do', { action: 'status' })
  check('C3 重新 apply（插件重载）后展开状态回到折叠态',
    resetHost.included[0] !== host.included[0]
      && resetHost.toolNames(a1).length === 2 && status.groups?.length === 0,
    JSON.stringify({ groups: status.groups, total: resetHost.toolNames(a1).length }))
  check('C4 重载后新 AgentToolRegistry 实例独立', resetHost.included[0] instanceof AgentToolRegistry)
}

// ── D. PTC 共存：两套 AgentToolRegistry 各管各的 ─────────────────────
{
  const std = agentOf('ptc-std', 'standard')
  const ptc = agentOf('ptc-ptc', 'ptc')
  const ph = makeHost({
    agents: [std, ptc],
    services: { agentPresets: { composedPreset: (c) => c?.preset } },
  })
  plugin.apply(ph.ctx, baseCfg({ ptcBridge: 'on' }))
  check('D1 PTC + expand 两套注册表均被 include 且无全局注册',
    ph.included.length === 2 && ph.included.every((r) => r instanceof AgentToolRegistry)
      && ph.globalRegistrations.length === 0,
    `included=${ph.included.length} global=${ph.globalRegistrations.length}`)
  check('D2 Standard 看不到 computer_cua；PTC 看得到',
    !ph.toolNames(std).includes('computer_cua') && ph.toolNames(ptc).includes('computer_cua'),
    JSON.stringify({ std: ph.toolNames(std), ptc: ph.toolNames(ptc) }))
  check('D3 初始两边都只有 2 个桌面入口 + PTC 额外 computer_cua',
    ph.toolNames(std).length === 2 && ph.toolNames(ptc).length === 3, `std=${ph.toolNames(std).length} ptc=${ph.toolNames(ptc).length}`)
  let r = await ph.call(std, 'computer_do', { action: 'expand', groups: ['actions'] })
  check('D4 Standard 展开 actions 成功', r.ok === true && r.addedTools?.length === 10)
  check('D5 Standard 展开不影响 PTC 的可见集',
    ph.toolNames(ptc).length === 3 && !ph.toolNames(ptc).includes('computer_click'))
  r = await ph.call(ptc, 'computer_do', { action: 'expand', groups: ['task'] })
  check('D6 PTC 独立展开 task；computer_cua 仍只对 PTC 可见',
    r.ok === true && ph.toolNames(ptc).length === 4 && ph.toolNames(ptc).includes('computer_task')
      && ph.toolNames(std).length === 12 && !ph.toolNames(std).includes('computer_task')
      && !ph.toolNames(std).includes('computer_cua'),
    JSON.stringify({ std: ph.toolNames(std).length, ptc: ph.toolNames(ptc) }))
}

// ── E. 0.2.2 兼容：缺少 include/AgentToolRegistry → 明确降级 dispatcher ──
{
  const legacyAgent = agentOf('legacy')
  const lh = makeHost({ agents: [legacyAgent], include: false })
  plugin.apply(lh.ctx, baseCfg({ surfaceMode: 'expand' }))
  check('E1 0.2.2 缺 include 时降级为 dispatcher 全局注册',
    lh.registered.size === 2 && sorted(lh.registered.keys()).join(',') === 'computer_do,screen_observe'
      && lh.included.length === 0,
    [...lh.registered.keys()].join(','))
  check('E2 降级记录 warning 日志',
    lh.warnLog.some((m) => /surfaceMode=expand/.test(m) && /降级为 dispatcher/.test(m)), lh.warnLog.join(' | ').slice(0, 160))
  const doDef = lh.registered.get('computer_do')
  const actionEnum = doDef?.parameters?.properties?.action?.enum || []
  check('E3 降级后 computer_do schema 是稳定 dispatcher 面',
    actionEnum.join(',') === 'call,catalog,status' && !('groups' in (doDef?.parameters?.properties || {})), actionEnum.join(','))
  const status = await lh.call(legacyAgent, 'computer_do', { action: 'status' })
  check('E4 status 明示降级且 surface 为 dispatcher',
    status.ok === true && status.surface === 'dispatcher' && /提示：/.test(status.result)
      && /降级为 dispatcher/.test(status.result) && /dispatcher 模式/.test(status.result),
    String(status.result).slice(0, 160))
  let r
  try {
    r = await lh.call(legacyAgent, 'computer_do', { action: 'expand', groups: ['actions'] })
  } catch (err) {
    r = { ok: false, result: `✗ ${String(err?.message || err)}` }
  }
  check('E5 降级后 action=expand 被拒，不落任何全局展开状态',
    r.ok === false && /must be one of|只在 surfaceMode=expand/.test(r.result)
      && lh.registered.size === 2 && !lh.registered.has('computer_click'),
    String(r.result).slice(0, 110))
}

if (!state.failures) cleanupWork(work)
console.log(`\n结果：${state.failures ? '❌ ' + state.failures + ' 项失败' : '✅ 全部通过'}`)
process.exit(state.failures ? 1 : 0)
