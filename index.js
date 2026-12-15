/**
 * dsh-win-computer-use —— Windows-first Computer Use 插件：给 harness-desktop 增加"虚拟鼠标真人操作"。
 *
 * 工具集（Hermes 风格，模型友好，共 23 个，按域分三组注册）：
 *   观察组：screen_observe / screen_zoom
 *   动作组：computer_click / double_click / right_click / type / set_value / key / scroll / drag / wait
 *           app_list / app_launch / computer_activate
 *   运营组：computer_verify / wait_for / clipboard / menu / hover / stop / resume
 *
 * 视觉能力（原生接入）：
 *   - mode="native"：截图经 attachments 持久化后以图片块返回，主对话模型
 *     （如 deepseek-flash）直接看图 —— 零外部 API、零额外 key。
 *   - mode="vision"：DeepSeek 视觉观察者（ctx.llm）结构化描述截图（免 ZHIPU key），
 *     默认 deepseek-flash（0.2.2 目录）。
 *     不可用时回退 GLM 免费模型。
 *   - ax：零成本 AX 树；AX 树为空时自动降级 native → vision → ax。
 *
 * 安全姿态（无感自治，0.4.0）：
 *   - 易用无感：动作零审批、零打断；观测/投递能力默认全开。
 *   - 自动提权：投递链自动升级（恢复原前台）、观测失败自动降级桌面级采集。
 *   - 极危敏感警告：extremePatterns 命中 → 注记警告，不阻断；凭据硬保护（密码框）是唯一硬拒绝。
 *   - 基本兜底：观察快照 TTL 过期拒绝（element_token 引擎侧双重校验）、
 *     动作一律要求先 screen_observe（无快照直接拒绝，杜绝盲操作）、
 *     computer_stop 强杀锁存（computer_resume 唯一解锁）。
 */
import { defineTool as rawDefineTool } from '@deepseek-ai/dsh-tools'
import * as dshPipeline from '@deepseek-ai/dsh-tools/pipeline'

/**
 * defineTool 薄包装：仅委托宿主投影。
 * runGuarded 使用每次 apply 从定义派生的 allowedParamNames 拒绝未知参数，避免双源。
 */
const defineTool = (options) => rawDefineTool(options)

/**
 * PTC 桥接的 preset 可见性。
 *
 * dsh 0.2.2 通过 `ctx.tools.register(def, { when })` 在步骤激活时求值；
 * dsh 0.3 移除了该选项，改为 `AgentToolRegistry` 按 Agent 增删工具。
 * 两条路径共用这一个判定，避免行为分叉。
 */
function cuaPresetVisible(ctx, agent) {
  const presets = ctx.get?.('agentPresets')
  if (!presets?.composedPreset) return true
  try { return presets.composedPreset(agent?.ctx) === 'ptc' } catch { return false }
}

/**
 * 宿主是否具备 dsh 0.3 的按 Agent 工具注册能力（AgentToolRegistry +
 * ctx.tools.include + 事件 + agents 服务）。0.2.2 没有 include，走不到这里。
 */
function supportsAgentScopedTools(ctx) {
  return typeof dshPipeline?.AgentToolRegistry === 'function'
    && typeof ctx.tools?.include === 'function'
    && typeof ctx.on === 'function'
}

/**
 * 注册 computer_cua：0.3 走 AgentToolRegistry，0.2.2 走 when 选项。
 *
 * 0.3 的 `ctx.tools.register()` 只接受一个参数，传入的 `{ when }` 会被静默忽略；
 * 若继续走旧路径，Standard Agent 会看到 computer_cua。这里以 `ctx.tools.include`
 * 是否存在区分宿主代际（0.2.2 没有 include）。
 */
function installCuaTool(ctx, cuaDef) {
  if (supportsAgentScopedTools(ctx)) {
    const registry = new dshPipeline.AgentToolRegistry()
    registry.register(cuaDef)
    ctx.tools.include(registry)
    const agents = ctx.get?.('agents')
    const update = (agent) => {
      if (!agent) return
      registry.set(agent, cuaPresetVisible(ctx, agent) ? [cuaDef.name] : [])
    }
    ctx.on('agent/created', ({ agent }) => update(agent))
    // 空白会话切 preset 不会触发 agent/created；与宿主 plan-mode 同一事件路径。
    ctx.on('session/event', (session, event) => {
      if (event?.type !== 'agent-preset/selected') return
      const agent = agents?.get?.(session?.id)
      if (agent) update(agent)
    })
    for (const agent of agents.list()) update(agent)
    return
  }
  ctx.tools.register(cuaDef, { when: (context) => cuaPresetVisible(ctx, context?.agent) })
}

import { screenObserve, screenZoom } from './lib/observe.js'
import { resetCursorMotion } from './lib/human.js'
import { resetBackgroundInput } from './lib/backgroundInput.js'
import { stopNativeUia } from './lib/ptc/native.js'
import { resetNativeButtonTrigger } from './lib/nativeButtonTrigger.js'
import { checkRepeat, noteObserveChange } from './lib/loopGuard.js'
import { getSnapshot, clearSnapshot, markConsumed, markSuspect } from './lib/snapshot.js'
import { ACTION_META, timeoutReceipt } from './lib/receipt.js'
import { resetWindowMap } from './lib/windowMap.js'
import { trajectoryStart, runTool as runTrajectoryTool } from './lib/trajectory.js'
import { runComputerTask } from './lib/task.js'
import { normalizeAutonomy, resetPolicySession, describePolicy } from './lib/policy.js'
import { authorizeAction } from './lib/authorize.js'
import { PtcError, receiptToPtcError } from './lib/ptc/protocol.js'
import { createCuaToolDef } from './lib/ptc/tool.js'
import {
  click, doubleClick, rightClick, typeText, key, scroll, drag, wait, listApps, launchApp, activate, setValue,
} from './lib/actions.js'
import { guard } from './lib/guard.js'
import {
  cuaCall, CUA_SESSION, configureDriverProfile, cuaWarmup, cuaDriverStatus,
} from './lib/cua.js'
import {
  createOpsState, gate as opsGate, stop as opsStop, resume as opsResume,
  verifyOnce, waitFor, clipboard as opsClipboard, menu as opsMenu, hover as opsHover,
} from './lib/ops.js'
import {
  SURFACE_MODES, EXPAND_GROUPS, EXPAND_GROUP_NAMES,
  catalogOf, hiddenToolNames, hiddenToolsFor, visibleToolsForMode,
} from './lib/dispatcher.js'
import { createExpandSurface } from './lib/surface-expand.js'
import { resetRuntimeState } from './lib/runtimeState.js'
import { createPipeline } from './lib/pipeline.js'

import { Config, normalizeConfig } from './lib/config.js'
import { observeToolDefs } from './lib/tool-defs/observe.js'
import { actionToolDefs } from './lib/tool-defs/actions.js'
import { taskToolDefs } from './lib/tool-defs/task.js'
import { opsToolDefs } from './lib/tool-defs/ops.js'
import { metaToolDefs } from './lib/tool-defs/meta.js'

export { Config }

export const name = 'dsh-win-computer-use'

export const inject = ['tools']

/** 最近一次 apply 构建的全部工具定义（含 dispatcher 隐藏工具；供测试/诊断，不面向模型）。 */
let lastToolDefs = []
export function toolDefinitions() { return lastToolDefs }

export function apply(ctx, config) {
  resetRuntimeState()  // per-Agent 快照/降噪/差分/zoom/身份缓存/loopGuard/委派预算全部换代
  resetWindowMap()
  resetCursorMotion()
  resetBackgroundInput()  // 实验性后台输入 helper 按会话重置（无 helper 时零开销）
  stopNativeUia()  // 持久 UIA text/scroll sidecar 按会话重置，避免残留 PowerShell
  resetNativeButtonTrigger()  // 原生按钮 10s latch 按会话重置
  resetPolicySession()  // guarded 会话级批准按会话重置

  const warn = (msg) => {
    if (typeof ctx.logger?.warn === 'function') ctx.logger.warn(msg)
    else if (typeof ctx.logger?.info === 'function') ctx.logger.info(msg)
  }

  // expand 是 dsh 0.3 的 per-Agent 注册面；0.2.2 没有 AgentToolRegistry/include，
  // 明确降级为 dispatcher 稳定面（不复活旧 surface.js 的全局兜底）。
  const requestedSurface = config.surfaceMode || 'dispatcher'
  let effectiveSurface = requestedSurface
  let surfaceDegraded = null
  if (requestedSurface === 'expand' && !supportsAgentScopedTools(ctx)) {
    effectiveSurface = 'dispatcher'
    surfaceDegraded = {
      requested: 'expand',
      message: 'surfaceMode=expand 需要 dsh 0.3 的 AgentToolRegistry + ctx.tools.include + ctx.on 事件；当前宿主缺少这些能力，已降级为 dispatcher 稳定面。',
    }
  }

  const cfg = normalizeConfig(config, { surfaceMode: effectiveSurface })

  // 能力探测按 profile 重置；异步预热，不阻塞插件加载（失败退 unknown 自适应）。
  configureDriverProfile(cfg.driverProfile)
  cuaWarmup().catch(() => undefined)

  // 初始化虚拟光标：声明统一会话 + 应用主题（异步，不阻塞插件加载）
  cuaCall('start_session', { session: CUA_SESSION }).catch(() => undefined)
  if (cfg.cursorTheme) {
    const setTheme = (themeId) => cuaCall('set_agent_cursor_theme', {
      session: CUA_SESSION, theme_id: themeId,
    })
    const fallback = () => (cfg.cursorTheme === 'cua.default'
      ? undefined
      : setTheme('cua.default').catch(() => undefined))
    setTheme(cfg.cursorTheme)
      .then((v) => {
        const refused = v && typeof v === 'object'
          && (v.code || v.error || v.refusal || v.ok === false || v.supported === false)
        return refused ? fallback() : undefined
      })
      .catch(() => fallback())
  }

  /** 强杀锁存状态（PLAN-tools-v0.5 §6-D2=B）：stop 后全工具拒绝，resume 唯一解锁。 */
  const opsState = createOpsState()

  /** expand 模式的 per-Agent 展开状态机（独立模块；只增不减、幂等、非 Agent 拒绝）。 */
  const expandSurface = createExpandSurface({ mode: cfg.surfaceMode, degraded: surfaceDegraded })
  const surfaceRuntime = {
    expand: expandSurface.expand,
    expandedGroupsOf: expandSurface.expandedGroupsOf,
    visibleForAgent: expandSurface.visibleForAgent,
    degraded: surfaceDegraded,
  }
  /** 本次 apply 的参数白名单（按工具名）；避免多实例/不同 surfaceMode 共存时全局 map 互相覆盖。 */
  let allowedParamNames = new Map()

  // 轨迹监控只写本地 JSONL；未配置时 runTrajectoryTool 退化为直接执行，零额外开销。
  trajectoryStart({
    file: process.env.DSH_CU_TRAJECTORY_FILE || cfg.trajectoryFile,
    meta: { plugin: name, pid: process.pid, surfaceMode: cfg.surfaceMode },
  })

  const pipeline = createPipeline({
    ctx, cfg, opsState, getAllowedParamNames: () => allowedParamNames,
  })
  const { wrap, wrapPtc } = pipeline

  // 工具面 = 数据：各组返回定义数组。surfaceMode 决定 apply 时直接注册哪些工具：
  //   dispatcher（默认）= 2 个；其余经 computer_do({action:'call'}) 路由
  //   hybrid = 2 + HOT_TOOLS 5 个；长尾经 dispatcher 路由
  // 新增工具 = 在对应组数组里加一项 + 加进 lib/dispatcher.js 的清单（有测试守住）。
  // 必须用 defineTool 的**返回值**注册：它会把"作者面 schema"投影成宿主强制子集
  // （属性级 required:true → object 级 required 数组；隐式开放参数根）。直接注册原始字面量会被
  // dsh-tools 的 assertSupportedJsonSchema 拒掉——整棵插件树加载失败（2026-09-17 真机探针实测：
  // P1-7 重构时把这个投影丢了，离线测试的假注册表没有校验所以没发现）。
  const allDefs = [
    ...observeToolDefs(ctx, cfg, wrap),
    ...actionToolDefs(ctx, cfg, wrap),
    ...opsToolDefs(ctx, cfg, wrap, opsState),
    ...taskToolDefs(ctx, cfg, wrap),
    ...metaToolDefs(ctx, cfg, wrap, () => defsByName, surfaceRuntime),
  ].map((raw) => defineTool(raw))
  const defsByName = new Map(allDefs.map((d) => [d.name, d]))
  // 原生 23 工具快照（PTC-only computer_cua 在需要时才追加，不进入 expand 注册表）
  const nativeDefs = [...allDefs]

  // PTC 对象桥接：默认不进入 allDefs，静态工具面仍是 23；
  // 开启时才追加 computer_cua，并只对 PTC preset 的 Agent 声明。
  if (cfg.ptcBridge === 'on') {
    const cuaDef = defineTool(createCuaToolDef({
      cfg, ctx, defsRef: () => defsByName, wrap: wrapPtc,
    }))
    allDefs.push(cuaDef)
    defsByName.set(cuaDef.name, cuaDef)
    // 0.2.2 的 when 在步骤激活时求值；0.3 的 register 不再接受 options，
    // 走 AgentToolRegistry 按 Agent 增删（见 installCuaTool）。
    installCuaTool(ctx, cuaDef)
    const sp = ctx.get?.('systemPrompt')
    if (sp?.section) {
      const bridgeUrl = new URL('./lib/ptc/facade.js', import.meta.url).href
      sp.section({
        name: 'ptc-cua',
        order: sp.getSectionOrder?.('TOOL_COMPUTER_USE') ?? 0,
        text:
          'PTC 对象桥接已启用（实验性）。如果当前工具列表有 tools.computer_cua，可用以下方式获得对象层；'
          + '否则普通工具面不受影响。\n'
          + '```ts\n'
          + `var { connectCua } = await import(${JSON.stringify(bridgeUrl)});\n`
          + 'var cua = connectCua(() => tools.computer_cua);\n'
          + 'var app = await cua.getApp("Notepad");\n'
          + 'var windows = await app.getWindows({ emit: false });\n'
          + 'var win = await app.getWindow(windows[0].windowId);\n'
          + 'var tree = await win.getAccessibilityTree({ emit: false });\n'
          + 'await win.typeText("hello");\n'
          + '```\n'
          + 'dsh 0.3 的 run_code 不支持顶层 return、没有 console：用 inspect(...) 查看返回值；0.2.2 可用 console.log。\n'
          + '核心方法：getCapabilities/listApps/findApps/getApp/launchApp/listWindows/getState/activate/listActions/'
          + 'getActionSchema/invoke/setValue/typeText/pressKey/mouseMove/click/drag/screenshot/show/scroll/selectText/performAction/paste。'
          + 'getAccessibilityTree() 返回树文本；元素 ID 由树头 "快照 <id>" 与行首 "[index]" 组合为 <id>:<index>。'
          + 'selectText 依赖 UIA TextPattern；paste 为 text-only 且覆盖剪贴板；sendKeyEvent 返回 CAPABILITY_UNAVAILABLE 与替代路径，不要用坐标点击/输入去猜。'
          + '所有动作仍受 autonomy 策略、stop 锁存与 Windows 投递阶梯约束；'
          + '不要绕过 facade 直接调 cuaCall 或驱动。',
      })
    }
  }
  lastToolDefs = allDefs
  allowedParamNames = new Map(allDefs.map((d) => [d.name, Object.keys(d.parameters?.properties || {})]))

  const visibleAtStart = visibleToolsForMode(cfg.surfaceMode)
  if (cfg.surfaceMode === 'expand') {
    // dsh 0.3：全部原生工具进 AgentToolRegistry；每个 Agent 的可见集由
    // computer_do({action:"expand"}) 按组追加（新工具从下一条模型请求起生效）。
    const registry = new dshPipeline.AgentToolRegistry()
    for (const def of nativeDefs) registry.register(def)
    ctx.tools.include(registry)
    expandSurface.attachRegistry(registry)
    const sync = (agent) => {
      try {
        expandSurface.syncAgent(agent)
      } catch (err) {
        warn(`dsh-win-computer-use: expand 同步 Agent 可见集失败（${String(err?.message || err)}）`)
      }
    }
    ctx.on('agent/created', ({ agent }) => sync(agent))
    // 空白会话切 preset 不会触发 agent/created；与宿主 plan-mode 同一事件路径。
    ctx.on('session/event', (session, event) => {
      if (event?.type !== 'agent-preset/selected') return
      const agent = ctx.get?.('agents')?.get?.(session?.id)
      if (agent) sync(agent)
    })
    const agents = ctx.get?.('agents')
    for (const agent of agents?.list?.() || []) sync(agent)
  } else {
    for (const def of allDefs) {
      if (visibleAtStart.includes(def.name)) ctx.tools.register(def)
    }
  }
  if (surfaceDegraded) warn(`dsh-win-computer-use: ${surfaceDegraded.message}`)

  ctx.logger?.info(
    `dsh-win-computer-use: ${cfg.surfaceMode} 工具面就绪（直接可见 ${visibleAtStart.length} 个；`
      + (cfg.surfaceMode === 'expand'
        ? '其余按组经 computer_do({action:"expand"}) 展开'
        : '其余经 computer_do dispatcher 路由')
      + `${cfg.ptcBridge === 'on' ? '；PTC 桥接 computer_cua 已启用' : ''}）`,
  )
}

export default { name, inject, Config, apply }
