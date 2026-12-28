/**
 * tool-defs/meta.js —— 元工具 computer_do 定义与路由数据结构。
 */
import { cuaDriverStatus, cuaDriverCapabilities } from '../cua.js'
import { describePolicy } from '../policy.js'
import { inputCleanupSuspect, describeInputCleanupSuspect, generationInfo } from '../runtimeState.js'
import { hostWindowStatus } from '../hostWindow.js'
import { TOOL_NAMES } from '../toolCatalog.js'
import {
  EXPAND_GROUPS, EXPAND_GROUP_NAMES, catalogOf, hiddenToolNames,
  hiddenToolsFor, visibleToolsForMode,
} from '../dispatcher.js'
import { resolveSurfaceQuery, capabilitySummary, capabilityById, applicationsForCapability, routeToolsOf, SURFACE_QUERY_EXAMPLES } from '../capabilityCatalog.js'
import {
  OUT, IMAGE_FIELD, DESKTOP_FALLBACK_FIELDS, SCREEN_ORIGIN_FIELDS,
  VERIFY_RESULT, POST_ACTION_OUTPUT_FIELDS, renderWithImage,
} from './shared.js'

/**
 * computer_do 路由后的结构化数据：旧实现只透传 ok/result/image，screen_zoom 的
 * crop/fromZoom、verify.results、app_list.apps、task.structured 等都会丢。
 * 这里显式声明允许的字段，宿主 additionalProperties:false 校验不会误杀。
 */
const ROUTED_DATA_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    window: DESKTOP_FALLBACK_FIELDS.window,
    snapshotId: { oneOf: [{ type: 'string' }, { type: 'null' }] },
    elementCount: { type: 'integer' },
    imageHash: { type: 'string' },
    imageSkipped: { type: 'boolean' },
    frameInfo: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    totalElementCount: { type: 'integer' },
    shownElementCount: { type: 'integer' },
    truncated: { type: 'boolean' },
    observeDetail: { type: 'string' },
    mode: { type: 'string' },
    visualOnly: { type: 'boolean' },
    coordinateSpace: SCREEN_ORIGIN_FIELDS.coordinateSpace,
    screenOrigin: SCREEN_ORIGIN_FIELDS.screenOrigin,
    crop: {
      type: 'object',
      additionalProperties: false,
      properties: {
        x: { type: 'integer' }, y: { type: 'integer' },
        w: { type: 'integer' }, h: { type: 'integer' },
      },
    },
    fromZoom: { type: 'boolean' },
    apps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' }, pid: { type: 'integer' }, active: { type: 'boolean' },
        },
      },
    },
    status: { type: 'string' },
    stable: { type: 'boolean' },
    results: VERIFY_RESULT.results,
    text: { oneOf: [{ type: 'string' }, { type: 'null' }] },
    pid: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
    window_id: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
    attempts: { type: 'integer' },
    waitedMs: { type: 'integer' },
    structured: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    batch: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    popup: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    ocr: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    annotations: { oneOf: [{ type: 'array', items: { type: 'object', additionalProperties: true } }, { type: 'null' }] },
    visual: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
    ...POST_ACTION_OUTPUT_FIELDS,
  },
}

/** 从隐藏工具返回值里挑出 computer_do.data 的字段；没有则 null。 */
function routedDataOf(r) {
  if (!r || typeof r !== 'object') return null
  const out = {}
  for (const k of Object.keys(ROUTED_DATA_SCHEMA.properties)) {
    if (r[k] !== undefined) out[k] = r[k]
  }
  return Object.keys(out).length ? out : null
}

/** ── 元工具组：computer_do（dispatcher / hybrid；expand 为 dsh 0.3 opt-in 展开面）── */
const ROLE_ORDER = ['primary', 'fallback', 'conditional', 'avoid', 'unverified']
const ROLE_LABELS = { primary: '首选', fallback: '备选', conditional: '条件（需 opt-in/特定条件）', avoid: '避免', unverified: '未验证' }
const CAP_NL = String.fromCharCode(10)

function surfaceRouteLine(route) {
  const cap = capabilityById(route.capability)
  return `- ${cap ? cap.title : route.capability}${route.hint ? `：${route.hint}` : ''}`
}

function renderSurfaceQueryView(resolved, defs, hidden, visible) {
  if (resolved.kind === 'application') {
    const app = resolved.application
    const layer = app.kind === 'condition' ? '条件类' : '任务族'
    const lines = [`能力—应用面：${layer} ${app.id} — ${app.title}`, `说明：${app.description}`]
    if (app.cues.length) lines.push(`识别线索：${app.cues.join('；')}`)
    for (const role of ROLE_ORDER) {
      const routes = app.routes.filter((r) => r.role === role)
      if (!routes.length) continue
      lines.push(`${ROLE_LABELS[role]}：`)
      for (const r of routes) lines.push(surfaceRouteLine(r))
    }
    const found = routeToolsOf(app)
    const hiddenTools = found.filter((name) => hidden.includes(name))
    const visibleTools = found.filter((name) => visible.includes(name))
    const cat = hiddenTools.length ? catalogOf(defs, hiddenTools, '') : { lines: [] }
    lines.push(`可直接路由的隐藏工具（${hiddenTools.length}）：` + (hiddenTools.length ? CAP_NL + cat.lines.join(CAP_NL) : '无'))
    if (visibleTools.length) lines.push(`直接可见：${visibleTools.join(', ')}`)
    return { result: lines.join(CAP_NL), tools: hiddenTools }
  }
  const cap = resolved.capability
  const lines = [
    `能力—应用面：能力 ${cap.id} — ${cap.title}（${cap.family}）`,
    `闭环步骤：${cap.stages.join('/')} · 契约面：${cap.surfaces.join('/')} · 默认姿态：${cap.posture} · 证据：${cap.evidence}`,
    `工具：${cap.tools.length ? cap.tools.join(', ') : '跨工具'}${cap.features.length ? ` · 功能点：${cap.features.join('、')}` : ''}`,
  ]
  const apps = applicationsForCapability(cap.id)
  if (apps.length) {
    lines.push(`适用应用：${apps.map((a) => `${a.kind === 'condition' ? '条件类' : '任务族'} ${a.id}(${a.role})`).join('、')}`)
  }
  if (cap.limitations.length) {
    lines.push('已知限制：' + CAP_NL + cap.limitations.map((x) => `- ${x}`).join(CAP_NL))
  }
  const hiddenTools = cap.tools.filter((name) => hidden.includes(name))
  const visibleTools = cap.tools.filter((name) => visible.includes(name))
  const cat = hiddenTools.length ? catalogOf(defs, hiddenTools, '') : { lines: [] }
  lines.push(`可直接路由的隐藏工具（${hiddenTools.length}）：` + (hiddenTools.length ? CAP_NL + cat.lines.join(CAP_NL) : '无'))
  if (visibleTools.length) lines.push(`直接可见：${visibleTools.join(', ')}`)
  return { result: lines.join(CAP_NL), tools: hiddenTools }
}

export function metaToolDefs(ctx, cfg, wrap, defsRef, surface) {
  const expandMode = cfg.surfaceMode === 'expand'
  const hiddenCount = hiddenToolsFor(visibleToolsForMode(cfg.surfaceMode), TOOL_NAMES).length
  const expandHint = expandMode
    ? ` action="expand" 按组展开隐藏工具（groups: ${EXPAND_GROUP_NAMES.join('/')}；省略 groups=全部；只增不减、幂等）。`
      + ' 新工具从下一条模型请求起可直接调用；当前步骤调用新增工具会 UNKNOWN_TOOL，必要时先用 action="call" 路由。'
    : ''
  return [
    {
      name: 'computer_do',
      description:
        (expandMode
          ? '桌面工具入口（expand 实验面）：初始只直接可见 computer_do + screen_observe；' + expandHint
            + ' action="catalog" 列出仍隐藏工具签名（query 可按工具/能力/应用，如 canvas/dialog）；action="status" 查看已展开分组与直接可见工具。'
          : cfg.surfaceMode === 'hybrid'
            ? '桌面工具入口（hybrid）：computer_do/screen_observe 与 5 个高频工具直接可见；长尾工具用 action="call" + tool + args 路由。'
            : '桌面工具入口（dispatcher）：tools 列表稳定；所有桌面动作通过 action="call" + tool + args 路由到隐藏实现。')
        + (expandMode ? '' : ' action="catalog" 列出隐藏工具签名（query 可按工具/能力/应用，如 canvas/dialog）；action="status" 查看模式。')
        + ' 常用参数：screen_zoom(window_id,x1,y1,x2,y2;宽≤500) · computer_activate(window_id,pid) · computer_key(key,snapshot_id?,foreground?) · computer_drag(from_x,from_y,to_x,to_y,modifier?,steps?,from_zoom?)。'
        + ' 高频签名：screen_observe(window|window_id) · computer_click(element|x,y) · computer_type(text,element?) · computer_set_value(element,value) · computer_key(key) · app_list() · app_launch(name) · computer_menu(window_id,path)。'
        + '通用前置：坐标/element 动作前先全量 screen_observe（query 只读且会清除旧快照）；任意新观察（含其它窗口）会替换 snapshot_id。'
        + '干扰层级：先观察 → 优先后台 UIA/PostMessage → 后台不可用时按 deliveryMode=auto 前台升级 → 最后才显式 foreground=true/真实指针/系统输入。'
        + `复杂参数（如 verify 的 expect JSON）先 catalog 取签名；首次 catalog 不要带 query（一次列全 ${hiddenCount} 个，最多列出 24 个）。不要把本工具当桌面动作直接执行。`,
      parameters: {
        action: {
          type: 'string',
          enum: expandMode ? ['call', 'catalog', 'status', 'expand'] : ['call', 'catalog', 'status'],
          required: true,
          description: expandMode
            ? 'call = 路由仍隐藏的工具；catalog = 列出仍隐藏工具签名（query 可按工具/能力/应用，如 canvas/dialog）；expand = 按 groups 展开隐藏工具（下一条模型请求生效）；status = 查看模式。'
            : 'call = 路由隐藏工具；catalog = 列出隐藏工具签名；status = 查看模式。',
        },
        tool: { type: 'string', description: 'action=call 时的隐藏工具名（如 computer_click / computer_menu）。' },
        args: { type: 'object', additionalProperties: true, description: 'action=call 时传给隐藏工具的参数对象。' },
        query: { type: 'string', description: 'action=catalog 时的可选关键词过滤（匹配工具名/描述/能力或应用别名）。' },
        ...(expandMode
          ? {
            groups: {
              type: 'array',
              items: { type: 'string', enum: [...EXPAND_GROUP_NAMES] },
              description: `action=expand 时的分组（${EXPAND_GROUP_NAMES.map((g) => `${g}:${EXPAND_GROUPS[g].length}`).join(', ')}）；省略 = 全部分组；空数组/未知分组明确报错，不做部分应用。`,
            },
          }
          : {}),
      },
      output: {
        ...OUT({
          ...IMAGE_FIELD,
          tool: { type: 'string', description: '本次路由的隐藏工具名（非 call 时为空串）。' },
          surface: { type: 'string', description: '当前模式：dispatcher / hybrid / expand。' },
          tools: { type: 'array', items: { type: 'string' }, description: 'catalog/status 的工具名、本次路由的工具名，或 expand 本次新增的工具名。' },
          scope: { type: 'string', description: 'dispatcher。' },
          ...(expandMode
            ? {
              groups: { type: 'array', items: { type: 'string' }, description: 'expand 模式：已展开分组（status）或累计已展开分组（expand）。' },
              addedTools: { type: 'array', items: { type: 'string' }, description: 'expand 模式：本次 expand 新增的直接可见工具（幂等重复时为空数组）。' },
              effective: { type: 'string', description: 'expand 模式：next-step（下一条模型请求生效）或 already-expanded（无新增）。' },
            }
            : {}),
          data: {
            oneOf: [ROUTED_DATA_SCHEMA, { type: 'null' }],
            description: '路由工具的结构化字段（crop/screenOrigin/apps/status/results/structured 等）；没有则为 null。',
          },
          diagnostics: {
            oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }],
            description: 'status 诊断对象（只读缓存：generation/driver caps/配置开关/宿主窗口保护状态等）。',
          },
        }),
        render: renderWithImage,
      },
      execute: wrap('computer_do', async (args, _cfg2, exec) => {
        const action = args.action || 'catalog'
        const allNames = [...defsRef().keys()]
        const visible = expandMode ? surface.visibleForAgent(exec?.agent) : visibleToolsForMode(cfg.surfaceMode)
        const hidden = expandMode ? hiddenToolsFor(visible, allNames) : hiddenToolNames(cfg.surfaceMode, allNames)
        if (action === 'catalog') {
          const query = typeof args.query === 'string' ? args.query : ''
          const exact = query ? resolveSurfaceQuery(query, { exactOnly: true }) : null
          if (exact) {
            const view = renderSurfaceQueryView(exact, defsRef(), hidden, visible)
            return {
              ok: true,
              result: view.result,
              tool: '', surface: cfg.surfaceMode, tools: view.tools, scope: 'dispatcher',
            }
          }
          const cat = catalogOf(defsRef(), hidden, args.query)
          if (query && cat.names.length === 0) {
            const resolved = resolveSurfaceQuery(query)
            if (resolved) {
              const view = renderSurfaceQueryView(resolved, defsRef(), hidden, visible)
              return {
                ok: true,
                result: view.result,
                tool: '', surface: cfg.surfaceMode, tools: view.tools, scope: 'dispatcher',
              }
            }
          }
          const queryHint = query ? '' : CAP_NL + `能力/应用查询：query="${SURFACE_QUERY_EXAMPLES.join('" | "')}"`
          const resultText = `可用桌面工具（${cat.names.length}）：` + CAP_NL + cat.lines.join(CAP_NL)
            + CAP_NL + `直接可见：${visible.join(', ')}`
            + (expandMode ? CAP_NL + `展开：action="expand"（groups: ${EXPAND_GROUP_NAMES.join('/')}；省略 groups=全部）` : '')
            + queryHint
          return {
            ok: true,
            result: resultText,
            tool: '', surface: cfg.surfaceMode, tools: cat.names, scope: 'dispatcher',
          }
        }
        if (action === 'expand') {
          if (!expandMode) {
            return {
              ok: false,
              result: `✗ action=expand 只在 surfaceMode=expand 下可用；当前为 ${cfg.surfaceMode}。`,
              tool: '', surface: cfg.surfaceMode, tools: [], scope: 'dispatcher',
            }
          }
          const r = surface.expand(exec?.agent, args.groups)
          if (!r.ok) {
            return {
              ok: false,
              result: `✗ ${r.error}`,
              tool: '', surface: cfg.surfaceMode, tools: [], scope: 'dispatcher',
              groups: surface.expandedGroupsOf(exec?.agent),
            }
          }
          const visibleNow = surface.visibleForAgent(exec?.agent)
          const groupList = r.groups.length ? r.groups.join(', ') : '无'
          const result = r.addedTools.length
            ? `已展开分组：${groupList}（本次新增 ${r.addedTools.length} 个：${r.addedTools.join(', ')}）。直接可见：${visibleNow.join(', ')}。\n生效：下一条模型请求起可直接调用；当前步骤调用新增工具会 UNKNOWN_TOOL——必要时先用 computer_do({action:"call"}) 路由。`
            : `已展开分组：${groupList}（无新增工具；重复 expand 幂等）。直接可见：${visibleNow.join(', ')}。`
          return {
            ok: true,
            result,
            tool: '', surface: cfg.surfaceMode, tools: r.addedTools, scope: 'dispatcher',
            groups: r.groups, addedTools: r.addedTools, effective: r.effective,
          }
        }
        if (action === 'call') {
          const name = String(args.tool || '').trim()
          if (!name) {
            return { ok: false, result: '✗ action=call 缺少 tool。', tool: '', surface: cfg.surfaceMode, tools: [], scope: 'dispatcher' }
          }
          if (name === 'computer_do') {
            return { ok: false, result: '✗ 不能通过 dispatcher 递归调用 computer_do。', tool: name, surface: cfg.surfaceMode, tools: [], scope: 'dispatcher' }
          }
          if (!hidden.includes(name)) {
            if (visible.includes(name)) {
              return {
                ok: false,
                result: `✗ "${name}" 已直接可见，请直接调用它；dispatcher 只路由隐藏工具。`,
                tool: name, surface: cfg.surfaceMode, tools: [], scope: 'dispatcher',
              }
            }
            return {
              ok: false,
              result: `✗ 未知工具 "${name}"。可用：${hidden.length ? hidden.join(', ') : '无（所有隐藏工具均已展开，可直接调用）'}`,
              tool: name, surface: cfg.surfaceMode, tools: [], scope: 'dispatcher',
            }
          }
          const def = defsRef().get(name)
          if (!def) {
            return { ok: false, result: `✗ 工具 "${name}" 没有实现。`, tool: name, surface: cfg.surfaceMode, tools: [], scope: 'dispatcher' }
          }
          const hiddenArgs = args.args && typeof args.args === 'object' && !Array.isArray(args.args) ? args.args : {}
          try {
            const r = await def.execute(hiddenArgs, exec)
            return {
              ok: r?.ok === true,
              result: `[${name}] ${r?.result ?? ''}`,
              ...(r?.image ? { image: r.image } : {}),
              data: routedDataOf(r),
              tool: name, surface: cfg.surfaceMode, tools: [name], scope: 'dispatcher',
            }
          } catch (err) {
            return {
              ok: false,
              result: `✗ ${name}: ${String(err?.message || err)}`,
              tool: name, surface: cfg.surfaceMode, tools: [name], scope: 'dispatcher',
            }
          }
        }
        const driver = await cuaDriverStatus()
        const caps = await cuaDriverCapabilities().catch(() => null)
        const gen = generationInfo()
        const policyLine = describePolicy(cfg)
        const providerName = ctx?.get?.('computerUse')?.providerName
        const providerLine = providerName
          ? `\nProvider：${providerName}（另一套 CU 已启用；共享同一桌面，建议只启用一套。dsh 0.3.0-rc.3+ 官方自动电脑操作默认开启；0.4.0-alpha.1 起（含 0.4.0-rc.1）官方 CU 默认允许请求系统输入、首次会话需审批，如确需保留官方实现可设 blockSystemInput: true 以降低系统键鼠争用。若继续使用本插件，请在 profile 的 cordis.patch.yml 设置 ui-cua.enabled: false 关闭官方实现；本插件 hostWindowGuard 仅保护宿主自身窗口，不约束官方 CU）。`
          : ''
        const safety = inputCleanupSuspect()
        const safetyLine = safety
          ? `\n输入安全锁存：${describeInputCleanupSuspect(safety)}；后续输入已拒绝，请检查桌面后执行 computer_stop → computer_resume 解锁。`
          : ''
        const ptcLine = cfg.ptcBridge === 'on'
          ? '\nPTC：on（computer_cua；仅 PTC preset 的 Agent 声明）'
          : '\nPTC：off（ptcBridge=on 可启用对象桥接）'
        const degradedLine = surface?.degraded ? `\n提示：${surface.degraded.message}` : ''
        const diagnostics = {
          generation: gen.generation,
          generationReason: gen.reason,
          generationAt: gen.at,
          platform: process.platform,
          node: process.version,
          powershell: process.env.DSH_POWERSHELL || 'powershell.exe',
          driver: {
            version: caps?.version ?? null,
            profile: caps?.profile ?? null,
            contract: caps?.contract ?? null,
            capabilities: caps ? Object.fromEntries(Object.entries(caps).filter(([k]) => !['warnings', 'learned', 'profile', 'version', 'source'].includes(k))) : null,
            warnings: Array.isArray(caps?.warnings) ? caps.warnings : [],
            learned: Array.isArray(caps?.learned) ? caps.learned : [],
          },
          featureFlags: {
            imageDedup: cfg.imageDedup,
            batchMode: cfg.batchMode,
            visualEnhance: cfg.visualEnhance,
            hostWindowGuard: cfg.hostWindowGuard,
            verifyAfterAction: cfg.verifyAfterAction,
          },
          hostWindow: hostWindowStatus(cfg),
          sidecars: {
            passwordScan: cfg.passwordScan,
            nativeDialogs: cfg.nativeDialogs,
            nativeMenus: cfg.nativeMenus,
            nativeButtonTrigger: cfg.nativeButtonTrigger,
            backgroundInput: cfg.backgroundInput,
            syntheticPointer: cfg.syntheticPointer,
            anchoredInput: cfg.anchoredInput,
          },
          capabilitySurface: capabilitySummary(),
        }
        const diagLine = `会话代次=${diagnostics.generation}（${diagnostics.generationReason || 'n/a'}） · imageDedup=${cfg.imageDedup} · batchMode=${cfg.batchMode} · visualEnhance=${cfg.visualEnhance} · hostWindowGuard=${cfg.hostWindowGuard}（${diagnostics.hostWindow}） · PowerShell=${diagnostics.powershell}`
        if (expandMode) {
          const groups = surface.expandedGroupsOf(exec?.agent)
          return {
            ok: true,
            result: `当前：surface=expand（已展开分组：${groups.length ? groups.join(', ') : '无'}；直接可见：${visible.join(', ')}；仍隐藏 ${hidden.length} 个，action="catalog" 查看）。\n${driver}${providerLine}\n${policyLine}${safetyLine}${ptcLine}\n${diagLine}${degradedLine}`,
            tool: '', surface: cfg.surfaceMode, tools: hidden, scope: 'dispatcher', groups,
            diagnostics,
          }
        }
        return {
          ok: true,
          result: `当前：${cfg.surfaceMode} 模式（直接可见：${visible.join(', ')}；隐藏 ${hidden.length} 个，action="catalog" 查看）。\n${driver}${providerLine}\n${policyLine}${safetyLine}${ptcLine}\n${diagLine}${degradedLine}`,
          tool: '', surface: cfg.surfaceMode, tools: hidden, scope: 'dispatcher',
          diagnostics,
        }
      }),
    },
  ]
}

