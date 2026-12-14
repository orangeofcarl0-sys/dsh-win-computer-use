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
import z from '@deepseek-ai/schemastery'
import { defineTool as rawDefineTool } from '@deepseek-ai/dsh-tools'
import * as dshPipeline from '@deepseek-ai/dsh-tools/pipeline'

/**
 * defineTool 薄包装：登记每个工具的合法参数名。
 *
 * 为什么需要：宿主把参数表编译成 `{type:'object', properties, required}`——**不含**
 * additionalProperties，于是模型传了拼错/外来的参数名时会被静默忽略，工具照常执行。
 * 2026-09-16 实测踩坑：给 screen_observe 传 `app:'Notepad'`（该工具只有 `window`），
 * 参数被丢弃 → 回退"z 序最前窗口" → 观察到了另一个应用的窗口，而不是目标窗口。
 * 桌面自动化里静默选错目标代价很高，因此在 wrap() 里对未知参数直接拒绝并列明可接受参数。
 */
const toolParamNames = new Map()
/** 常见参数误用的通用纠正提示（只在拒绝回执里出现，不改变参数/目标）。 */
const PARAM_HINTS = {
  screen_zoom: 'screen_zoom 只接受 pid/window_id/x1/y1/x2/y2；示例 {window_id,x1:0,y1:0,x2:400,y2:300}；x2-x1 ≤500。',
  computer_activate: 'computer_activate 只接受 window_id/pid；它本身就是前台，不需要 foreground。',
  computer_key: 'computer_key 只接受 key/snapshot_id/foreground；pid/window_id 由当前快照绑定；要换窗口先 screen_observe。',
  computer_click: 'computer_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_double_click: 'computer_double_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_right_click: 'computer_right_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_type: 'computer_type 只接受 text/element/foreground/snapshot_id；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_scroll: 'computer_scroll 只接受 direction/amount/element/foreground/snapshot_id；窗口由当前快照绑定，不要传 window_id/pid。',
  screen_observe: 'screen_observe 只接受 window/window_id/mode/query/maxElements/force；pid 请用 window 或 window_id。',
}
const defineTool = (options) => {
  toolParamNames.set(options.name, Object.keys(options.parameters || {}))
  return rawDefineTool(options)
}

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
 * 注册 computer_cua：0.3 走 AgentToolRegistry，0.2.2 走 when 选项。
 *
 * 0.3 的 `ctx.tools.register()` 只接受一个参数，传入的 `{ when }` 会被静默忽略；
 * 若继续走旧路径，Standard Agent 会看到 computer_cua。这里以 `ctx.tools.include`
 * 是否存在区分宿主代际（0.2.2 没有 include）。
 */
function installCuaTool(ctx, cuaDef) {
  const Registry = dshPipeline?.AgentToolRegistry
  const agents = ctx.get?.('agents')
  if (typeof Registry === 'function' && typeof ctx.tools?.include === 'function'
    && typeof ctx.on === 'function' && agents?.list) {
    const registry = new Registry()
    registry.register(cuaDef)
    ctx.tools.include(registry)
    const update = (agent) => {
      if (!agent) return
      registry.set(agent, cuaPresetVisible(ctx, agent) ? [cuaDef.name] : [])
    }
    ctx.on('agent/created', ({ agent }) => update(agent))
    // 空白会话切 preset 不会触发 agent/created；与宿主 plan-mode 同一事件路径。
    ctx.on('session/event', (session, event) => {
      if (event?.type !== 'agent-preset/selected') return
      const agent = agents.get?.(session?.id)
      if (agent) update(agent)
    })
    for (const agent of agents.list()) update(agent)
    return
  }
  ctx.tools.register(cuaDef, { when: (context) => cuaPresetVisible(ctx, context?.agent) })
}

import { screenObserve, screenZoom, dedupReset } from './lib/observe.js'
import { resetCursorMotion } from './lib/human.js'
import { resetBackgroundInput } from './lib/backgroundInput.js'
import { resetNativeButtonTrigger } from './lib/nativeButtonTrigger.js'
import { resetLoopGuard, checkRepeat, noteObserveChange } from './lib/loopGuard.js'
import { getSnapshot, markConsumed, markSuspect, resetInputGuard } from './lib/snapshot.js'
import { ACTION_META, timeoutReceipt } from './lib/receipt.js'
import { resetWindowMap } from './lib/windowMap.js'
import { trajectoryStart, runTool as runTrajectoryTool, logPolicyDecision } from './lib/trajectory.js'
import { runComputerTask, resetTaskCalls } from './lib/task.js'
import { normalizeAutonomy, evaluatePolicy, resolvePolicyDecision, resetPolicySession, describePolicy } from './lib/policy.js'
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
  SURFACE_MODES, catalogOf, hiddenToolNames, visibleToolsForMode,
} from './lib/dispatcher.js'

export const name = 'dsh-win-computer-use'

export const inject = ['tools']

/** 最近一次 apply 构建的全部工具定义（含 dispatcher 隐藏工具；供测试/诊断，不面向模型）。 */
let lastToolDefs = []
export function toolDefinitions() { return lastToolDefs }

/** 插件配置。 */
export const Config = z.object({
  /** 观察快照的有效期（毫秒）。 */
  ttlMs: z.number().default(60000),
  /** screen_observe 最多返回多少编号元素（实测常见任务 30-70 个；大树可显式调大）。 */
  maxElements: z.number().default(120),
  /** 重复观察降噪（同一未变窗口）：summary = 极简回执 + 上次元素摘要；brief = 只回一行；off = 每次都全量。 */
  observeDedup: z.union(['brief', 'summary', 'off']).default('summary'),
  /**
   * 工具面模式：
   *   dispatcher（默认）= 只暴露 computer_do + screen_observe；其余工具经 computer_do({action:'call'}) 路由。
   *   hybrid = 常驻 computer_do + screen_observe + 5 个高频原生工具；长尾经 dispatcher 路由。
   * 两种模式的 tools 列表在会话内稳定，避免工具层变化破坏 prompt cache。
   */
  surfaceMode: z.union([...SURFACE_MODES]).default('dispatcher'),
  /** 回执详略：false（默认）动作回执只回一行要点；true 附原始 JSON 明细（排障用）。 */
  verboseReceipts: z.boolean().default(false),
  /** computer_task 默认超时（分钟）；调用方可用 timeout_min 覆盖。实测：设太长会在子 agent 无法收敛时纯浪费（一次超时后父 agent 往往还要自己做一遍）。 */
  taskTimeoutMin: z.number().default(5),
  /** 每会话允许的 computer_task 次数上限（防委托风暴与反复超时重复劳动）。 */
  maxTaskCalls: z.number().default(3),
  /** 区域限制：允许操作的应用名白名单（空 = 不限制）。 */
  allowedApps: z.array(z.string()).default([]),
  /** 虚拟光标主题 id（默认引擎内置 cua.default；自定义主题需先安装）。 */
  cursorTheme: z.string().default('cua.default'),
  /**
   * 虚拟光标滑行动画：
   *   auto 默认：前台最多 1 次 move_cursor（驱动单次移动约 2–3s，5 段弧线会让一次点击多花 10s+）；
   *   human：保留 5 段弧线（演示/需要轨迹感时显式开启）；
   *   off：所有点击都不滑行，直接到目标。
   * background 投递在任何模式下都不滑行。
   */
  cursorMotion: z.union(['off', 'auto', 'human']).default('auto'),
  /**
   * 重复点击抑制（默认 on）：同一窗口 + 同一目标 + 同一投递模式，5s 内重复且期间观察未报告
   * 界面变化 → 直接拒绝并提示先观察。只作用于 click/right_click；double_click 有明确语义不拦。
   */
  actionGuard: z.union(['on', 'off']).default('on'),
  /**
   * 动作后自动复核（实验性，默认 off）：
   * auto = 对 click/double_click/right_click（含坐标）与 key，在 unverifiable/suspected_noop 后
   *        抓一次无截图窗口状态，把差分写进回执；结构性变化清快照，避免旧编号点错。
   *        type/set_value 的输入回读独立于本开关（不可信时总会执行）。
   * 每次复核约 +2s，且会刷新快照 token/TTL；默认关闭，A/B 确认收益后再考虑默认。
   */
  verifyAfterAction: z.union(['off', 'auto']).default('off'),
  /**
   * Computer Use 轨迹监控（默认关闭）：非空路径时把工具/驱动调用写成 JSONL。
   * 文本类只记长度+哈希；驱动结果只记摘要。环境变量 DSH_CU_TRAJECTORY_FILE 可覆盖。
   */
  trajectoryFile: z.string().default(''),
  /**
   * 原生直读截图策略：
   *   auto = 截图超附件限额时回退 ax/vision（cua-driver 0.23.2 的 zoom 不能整窗缩放，不做 compact）；
   *   full = 始终原图 PNG；
   *   compact = 显式要求紧凑图；当前驱动不支持整窗缩放，会返回可执行错误，请改用 screen_zoom。
   */
  nativeImage: z.union(['auto', 'full', 'compact']).default('auto'),
  /** Mode D 观察者 provider 路由。 */
  visionProvider: z.string().default('deepseek-official'),
  /** Mode D 观察者模型（需声明 image 输入）。0.2.2 的 DeepSeek 目录用 deepseek-flash；旧宿主可配回 legacy。 */
  visionModel: z.string().default('deepseek-flash'),
  /**
   * 极危清单（注记警告，不阻断）：正则源字符串数组，命中元素标签时在结果附加
   * 极危警告注记。默认空 = 零差异；按需增补（如 '永久删除|格式化|清空回收站'）。
   * 凭据硬保护（密码框拒绝自动输入）独立于本清单，始终生效。
   */
  extremePatterns: z.array(z.string()).default([]),
  /**
   * 结构性密码扫描（Windows）：screen_observe 时经 UIA sidecar 读取元素 IsPassword/
   * ES_PASSWORD 结构位并标记快照——凭据硬保护的结构性依据（启发式的盲区补齐）。
   * auto 默认开启；off 关闭（零 spawn，凭据保护退回启发式）。macOS/Linux 不适用。
   */
  passwordScan: z.union(['auto', 'off']).default('auto'),
  /**
   * 标准 Win32 模态对话框的原生后端（Windows）：
   *   auto（默认）= UIA 树为空且目标是同 pid 的标准 #32770 模态对话框时，用
   *                 Win32 子控件枚举返回按钮；computer_click(element=编号) 走 BM_CLICK
   *                 （异步/未验证；只支持单次左键；不自动选择 Yes/No）。
   *   off = 零 PowerShell spawn，仅 UIA（模态期间仍会 30s 阻塞）。
   * 这是模态 UIA provider 不响应时的 Windows-only 兜底，不改变普通窗口的 UIA 点击。
   */
  nativeDialogs: z.union(['auto', 'off']).default('auto'),
  /**
   * 经典 Win32 HMENU 菜单兜底（Windows，实验性，默认 off）。
   *   auto = 驱动 invoke_menu 结构化拒绝后，尝试顶层窗口 GetMenu 的精确路径解析 +
   *          PostMessage(WM_COMMAND)；只覆盖标准 HMENU，WinForms MenuStrip/WPF/WinUI 不支持。
   *   只发一次、只叶子命令、不自动选择；结果 effect=unverifiable。
   *   off = 零 PowerShell spawn，保持驱动/UIA 拒绝语义。
   */
  nativeMenus: z.union(['auto', 'off']).default('off'),
  /**
   * 标准 Win32/WinForms Button 的原生触发（Windows，实验性，默认 off）。
   *   auto = computer_click(element=Button) 单次左键时重新枚举同 pid 标准 BUTTON 子 HWND，
   *          严格 class/style/label/屏幕点唯一匹配后 PostMessage(BM_CLICK)；
   *          明确未匹配/未投递回退 driver；owner_disabled 与 helper 超时不回退。
   *   off = 零 spawn，行为与 4596c1b 一致。
   */
  nativeButtonTrigger: z.union(['auto', 'off']).default('off'),
  /**
   * 快照新鲜度（PLAN-snapshot-freshness）：同快照连击的引用作废语义。
   *   note 默认：同一快照被动作消费后，后续动作附一致性注记（不阻断，"确认未变可继续"）；
   *   enforce：同快照第二次动作直接拒绝（[snapshot_consumed]），直至重新 screen_observe
   *            ——ZCode 式每动作一观察，代价 = 每动作约 +10s 观察成本；
   *   off：全关闭（零注记零拒绝）。不可验证动作的状态可疑注记同受此开关约束。
   */
  supersession: z.union(['off', 'note', 'enforce']).default('note'),
  /**
   * 输入投递策略（前后台）：
   *   auto 默认：后台优先；命中 background_unavailable 时自动以前台重试
   *              （驱动短暂交换焦点后恢复原前台）并标注结果——不会"被阻拦"，
   *              也不会"被忽视"（后台静默 no-op 的目标由驱动判定）。
   *   background 全程后台投递（UIA Invoke / PostMessage，不抢用户焦点）；
   *              后台不可用时返回结构化错误并给出 foreground=true 升级指引。
   *   foreground 始终前台投递（短暂焦点交换）。
   * 工具级 foreground=true 可对单次动作强制前台。
   */
  deliveryMode: z.union(['background', 'auto', 'foreground']).default('auto'),
  /** 单次 click 显式按住时长上限（毫秒）；hold_ms 超过此值直接拒绝。默认 5000。 */
  maxClickHoldMs: z.number().min(0).max(5000).default(5000),
  /** 可选输入空隙（毫秒）：>0 时，前台/系统输入动作前等待用户停止键鼠输入。默认 0=off。 */
  inputGapMs: z.number().min(0).max(10000).default(0),
  /**
   * 实验性插件侧后台输入（B0，默认 off）：
   *   auto = 当快照没有可交互 UIA 元素（Button/Edit/MenuItem 等）、目标非 native-dialog 时，
   *          允许插件侧消息/控件通道接管 click/key/type：
   *          - click 走 WM_ACTIVATE + WM_MOUSE*（Button 子控件优先 BM_CLICK）；
   *          - key 走 WM_KEYDOWN/UP；type 走 WM_CHAR。
   *          只对处理窗口消息的目标有效；仅证明消息投递，不证明应用处理。
   *   off = 零 PowerShell spawn，行为与 0.5.8 完全一致。
   * 组合键/modifier/foreground/from_zoom 一律不接管，继续走 driver 规则。
   */
  backgroundInput: z.union(['off', 'auto']).default('off'),
  /**
   * 实验性合成触控（B1，默认 off）：
   *   auto = 对无 UIA 的 pointer/触控目标（Unity/Unreal/RegisterTouchWindow）注入
   *          WM_POINTER 左单击；不移动光标、不改变前台。目标点被遮挡时失败关闭，
   *          不提升窗口、不改透明度。只支持左单击；无滚轮/键盘/右键/双击。
   *   promote = 对无 UIA 的普通 message 窗口注入单点合成触控（无 anchor），
   *          由系统提升为鼠标消息；不移动光标/前台。仅单次左键；应用语义未验证。
   *   需要 allowedApps 显式包含目标应用（安全闸）；off = 零 spawn。
   */
  syntheticPointer: z.union(['off', 'auto', 'promote']).default('off'),
  /**
   * 实验性锚定输入（B2/B3，默认 off）：
   *   cursor = 光标锚定：临时把真实光标移到目标点，BlockInput 保护，post 消息后还原；
   *   cursor-clip = 免 BlockInput 的光标锚定：ClipCursor 把光标限制在目标 5x5 区域，
   *                 post 消息后还原；不阻塞键盘，恢复失败会给 warning；
   *   window = 窗口锚定：光标不动，临时移动目标窗口使目标点落在光标下，post 消息后还原。
   *   仅用于无 UIA 的 cursor-polling 目标；只支持左单击；需要 allowedApps 显式包含目标。
   *   cursor 会短暂抢光标，window 会短暂移动窗口；失败关闭，不自动升级前台。
   */
  anchoredInput: z.union(['off', 'cursor', 'window', 'cursor-clip']).default('off'),
  /**
   * XAML/WinUI 组合键失败后的控件回退（实验性，默认 off）：
   *   off：只返回“改点菜单/控件”的可执行指引；
   *   auto：对白名单组合（ctrl+s/ctrl+shift+s/ctrl+a/c/v/x/z/f/n/o）在严格唯一匹配下
   *         自动“点菜单栏项 → 观察弹出菜单 → 点目标菜单项”；歧义/缺失即停，
   *         不自动处理另存为/覆盖对话框，不猜坐标。
   */
  xamlKeyFallback: z.union(['off', 'auto']).default('off'),
  /**
   * XAML/WinUI 前台按键回退（实验性，默认 off）：
   *   auto = hotkey 的 UIA 加速器不可用时，对 ctrl+a / alt+f 允许一次前台 press_key。
   *          ctrl+a 在 xamlKeyFallback=auto 时仍优先“编辑→全选”菜单路径，仅菜单不可用时兜底；
   *          想让 press 优先，可把 xamlKeyFallback 设为 off。
   *          alt+f 直接前台 press_key 打开“文件”菜单（成功后清空快照）。
   *          不包含 alt+tab：foreground press_key 会真实切走前台，切窗口请用 app_launch/bring_to_front。
   */
  xamlPressFallback: z.union(['off', 'auto']).default('off'),
  /**
   * cua-driver 兼容档：
   *   auto（默认）= 按 `cua-driver --version` 推断，并用真实响应/错误自适应；
   *   legacy = 强制旧请求形态（不发 tree_format）且 drag modifier 走私有 helper；
   *   latest = 强制新形态（tree_format、原生 drag modifier）。
   * 用户装的是未记录版本时保留 auto；只有排障/回退才显式指定。
   */
  driverProfile: z.union(['auto', 'legacy', 'latest']).default('auto'),
  /**
   * drag modifier 引擎：
   *   auto（默认）= 驱动 >=0.39 且探测可用时走原生，否则用私有 SendInput helper；
   *   private = 强制私有 helper（原生 modifier 异常时的回退；from_zoom 不支持）。
   * dwell_ms 始终走私有 helper（驱动没有 dwell 参数）。
   */
  dragEngine: z.union(['auto', 'private']).default('auto'),
  /**
   * 自治策略（默认 auto，零提示）：
   *   auto = blockedApps 拒绝、sensitiveApps 只读、真实指针主 Agent 可用、子 Agent 默认拒绝；
   *   locked = 只允许 allowedApps；禁真实指针/委派；allowedApps 为空时 fail-closed；
   *   guarded = 仅对 sensitiveApps 操作与真实指针做会话级询问；子 Agent 不能询问。
   * blockedApps/sensitiveApps 按快照 appName（app_launch 按 name）精确匹配。
   */
  autonomy: z.object({
    mode: z.union(['auto', 'locked', 'guarded']).default('auto'),
    blockedApps: z.array(z.string()).default([]),
    sensitiveApps: z.array(z.string()).default([]),
    realPointer: z.union(['auto', 'deny']).default('auto'),
    subagents: z.object({
      realPointer: z.union(['deny', 'inherit']).default('deny'),
      delegation: z.union(['allow', 'deny']).default('allow'),
    }).default({}),
  }).default({}),
  /**
   * PTC 对象桥接（实验性，默认 off）：
   *   on = 仅在 PTC preset 的 Agent 上注册 computer_cua（tools 声明多 1 个），
   *        并提供 lib/ptc/facade.js 的 connectCua 对象层。
   *   默认 off，普通 Agent 的工具面与 prompt 完全不变。
   */
  ptcBridge: z.union(['off', 'on']).default('off'),
})

/** 统一输出 schema：ok + result 文本。 */
const OUT = (extra = {}) => ({
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      ok: { type: 'boolean', required: true },
      result: { type: 'string', required: true },
      ...extra,
    },
  },
  render: (_args, value) => [{ type: 'text', text: value.result }],
})

/** 图片块输出 schema 段（native 直读工具共用）。 */
const IMAGE_FIELD = {
  image: {
    type: 'object',
    additionalProperties: false,
    properties: {
      attachmentId: { type: 'string', required: true },
      mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], required: true },
      bytes: { type: 'integer', required: true },
      width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      name: { type: 'string' },
    },
  },
}

/**
 * 坐标换算基准字段（2026-09-16 实测）：截图 = 窗口 bounds 的 1:1 物理像素裁剪
 * （同窗口 bounds 1906×1166 == screenshot 1906×1166）→ 屏幕原点即 bounds.x/y。
 * 观察类工具对外声明这两项，模型才能把"图内像素"换算成"屏幕物理像素"。
 */
const SCREEN_ORIGIN_FIELDS = {
  screenOrigin: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
          height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        },
      },
      { type: 'null' },
    ],
    description: '窗口在屏幕上的物理像素原点（= list_windows bounds）；null = 未取到，坐标换算不可用。',
  },
  coordinateSpace: { type: 'string', enum: ['window-screenshot-px', 'screen-physical-px', 'zoom-image-px'], description: '本次观察各坐标所处的空间：window-screenshot-px = 窗口截图坐标（computer_click 输入空间）；screen-physical-px = 屏幕物理坐标（缺少 bounds，不能直接点击）；zoom-image-px = screen_zoom 返回图坐标（点击时传 from_zoom=true，由驱动换算）。' },
}

/**
 * 观测降级形态的公共字段：窗口级观测被拒时 desktopFallback() 返回这一组字段
 * （window/elementCount/mode/elements/visualOnly/driverAccess）。观察类工具的
 * output schema 必须同时声明它们——dsh 0.1.5 起对工具输出做严格校验
 * （additionalProperties:false），未声明的降级回执会被判为非法输出而让整次调用失败
 * （2026-09-16 实测：screen_zoom 降级路径直接报 invalid output）。
 */
const DESKTOP_FALLBACK_FIELDS = {
  window: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          pid: { type: 'integer' }, windowId: { type: 'integer' },
          app: { type: 'string' }, title: { type: 'string' },
          bundleId: { type: 'string' }, launchPath: { type: 'string' },
        },
      },
      { type: 'null' },
    ],
  },
  elementCount: { type: 'integer' },
  mode: { type: 'string' },
  elements: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        index: { type: 'integer' }, role: { type: 'string' },
        label: { type: 'string' },
        value: { type: 'string', description: '输入类控件的当前值（密码/文档正文不外显）。' },
        x: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        y: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      },
    },
  },
  visualOnly: { type: 'boolean', description: 'true = 无可用 AX 树或已桌面级降级，仅视觉信息（不可直接用于坐标动作）。' },
  driverAccess: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          elevated: { type: 'boolean' },
          integrityLevel: { oneOf: [{ type: 'string' }, { type: 'null' }] },
          uia: { type: 'boolean' },
          postMessage: { type: 'boolean' },
        },
      },
      { type: 'null' },
    ],
  },
}

/**
 * 视觉断言协议（原 S3a；模型侧验证器，PLAN-s3-model-verifier §4）。
 * 依据（A5 实证，2026-09-06）：可读 PNG 证据上数字转述噪声≈0（93 位零错误）；
 * zoom JPEG 对 ~13px 小字不可读（模型 2/2 诚实拒答）；同会话历史回声风险真实。
 */
const S3_ASSERT_PROTOCOL =
  '视觉断言协议：只以本次调用返回的截图为证据，跨轮读数不得复用。' +
  '文字断言用模糊子串匹配（容忍大小写/空白/标点；同义 UI 词按常见对照，如 返回=后退、确定=OK）。' +
  '数字断言逐字双向校验、不做编辑距离放宽——读不出或对不上时换裁剪或换通道重读一次，两次不一致按 unknown 上报；' +
  '证据不可读时如实报 unknown，不得编造。'

/** render：值含 image 时追加图片块（主模型原生直读）。 */
function renderWithImage(_args, value) {
  if (!value.image) return [{ type: 'text', text: value.result }]
  return [
    { type: 'text', text: value.result },
    {
      type: 'image',
      attachment: {
        attachmentId: value.image.attachmentId,
        mediaType: value.image.mediaType,
        bytes: value.image.bytes,
        width: value.image.width,
        height: value.image.height,
        ...value.image.name === undefined ? {} : { name: value.image.name },
      },
    },
  ]
}

/** 前后台投递的单次覆盖参数（点击/输入/按键/滚动/拖拽共用）。 */
const FOREGROUND_PARAM = {
  foreground: {
    type: 'boolean',
    description: '可选：强制前台投递（用后自动恢复原前台；更慢：会移动指针并短暂切换焦点）。仅当后台确认未生效或对话框需要真实焦点时使用，不要默认开启。',
  },
}

/**
 * from_zoom：坐标是否来自最近一次 screen_zoom 返回图。
 * 驱动会按 zoom 的 padding/缩放把图内坐标换算回窗口坐标；插件不再手算 scale。
 * click/double/right 与 drag 都开放；type 没有坐标输入。
 */
const FROM_ZOOM_PARAM = {
  from_zoom: {
    type: 'boolean',
    description: '可选：坐标是最近一次 screen_zoom 返回图的像素坐标（不是窗口截图坐标）。true 时由驱动换算；click 家族必须与 element 互斥，且 zoom 必须晚于当前观察、同 pid/window。',
  },
}

/**
 * relative：坐标用窗口宽高的 0–999 千分比，而不是截图物理像素。
 * 适合模型只看到缩放预览/无法可靠估像素时；与 from_zoom 互斥。
 */
const RELATIVE_PARAM = {
  relative: {
    type: 'boolean',
    description: '可选：true = x/y（drag 为四个坐标）是窗口宽高的 0–999 整数千分比；与 from_zoom 互斥。需要当前快照带窗口截图尺寸。',
  },
}

/**
 * modifier：按住修饰键的手势。Windows 上 driver 的 click 家族要求前台 SendInput；
 * 插件在 modifier 非空时自动前台投递并恢复原前台。
 * 注意：0.23.2 的 drag 虽在 schema 声明 modifier，但真机探针显示目标收不到修饰键
 * 状态；带 modifier 的 drag 改走私有 SendInput helper（tools/private-drag.ps1）。
 */
const MODIFIER_PARAM = {
  modifier: {
    type: 'array',
    items: { type: 'string' },
    description: '可选：按住修饰键（ctrl/shift/alt/win 数组，如 ["ctrl"]）。Windows 修饰键点击必须前台注入；插件会自动前台投递并恢复原前台（即使配置为 background）。',
  },
}

/** drag 私有路径：modifier 与 from_zoom 互斥（私有 helper 不复刻驱动 zoom 映射）。 */
const DRAG_MODIFIER_PARAM = {
  modifier: {
    type: 'array',
    items: { type: 'string' },
    description: '可选：拖拽期间按住的修饰键（ctrl/shift/alt/win）。非空时走私有 SendInput 前台拖拽（原子手势，修饰键持有到 drop），不支持 from_zoom；无 modifier 仍走 driver。',
  },
}

/** 统一的坐标/编号参数块（坐标 = 窗口本地截图像素）。 */
const TARGET_PARAMS = {
  element: {
    type: 'integer',
    description: '元素编号（screen_observe 输出）；与 x/y 二选一，优先。',
  },
  x: {
    type: 'integer',
    description: '截图物理像素 x（与 element 二选一）。',
  },
  y: {
    type: 'integer',
    description: '截图物理像素 y。',
  },
}

/** 显式证据基线（PLAN-snapshot-freshness §3.4）：动作声明它基于哪次观察。 */
const SNAPSHOT_ID_PARAM = {
  snapshot_id: {
    type: 'string',
    description: '可选：本动作基于的快照 id（observe 的 snapshotId）；不一致则拒（[snapshot_mismatch]）。',
  },
}

const VERIFY_RESULT = {
  status: { type: 'string', description: 'satisfied / unsatisfied / unknown（unknown = 无法证明，不是失败也不是成功）' },
  stable: { type: 'boolean' },
  results: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        index: { type: 'integer' },
        status: { type: 'string' },
        unknownReason: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        expect: { type: 'string' },
        observed: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      },
    },
  },
}

const VERIFY_PARAMS = {
  pid: { type: 'integer', description: '目标进程 pid（screen_observe 输出）。' },
  window_id: { type: 'integer', required: true, description: '目标窗口 id。' },
  expect: {
    type: 'string',
    required: true,
    description: '谓词数组 JSON（1-8 条，AND）。元素谓词：{"element":{"selector":{"role":"按钮","label_contains":"确定"},"exists":true}}（exists 仅接受 true；缺失返回 unknown）或 {"element":{"selector":{…},"enabled":true,"selected":null,"value_equals":null}}；窗口谓词：{"window":{"exists":true,"bounds":{"x":0,"y":0,"width":100,"height":50,"tolerance_px":10}}}。',
  },
}

/** ── 观察组：screen_observe / screen_zoom ── */
function observeToolDefs(ctx, cfg, wrap) {
  return [
  {
    name: 'screen_observe',
    // 精简版（PLAN-meta-tool 拍板：折叠态常驻工具必须轻）——prose 190 字符 + 视觉断言协议（协议内容归全局常量）。
    // 成本阶梯等细节靠 mode 参数说明与视觉断言协议承载；输出 schema 不动（dsh 严格校验要求返回字段必须声明）。
    description:
      '观察屏幕：目标窗口的"编号 + 控件 + 坐标"界面树（AX，零视觉成本），文本里的 @(x,y) 与 computer_click 同空间可直接传。' +
      '动作前必须先观察取快照（60s 过期）；同一快照可连续动作，界面没变不必反复观察。' +
      '成本：ax（文本）< screen_zoom 小裁剪 < native 整窗 PNG 直读——native 同时返回 AX 编号，读字+定位可一次完成；' +
      '快照为全局单例：任意新观察（含其它窗口、ax→native）都会替换 id，旧 snapshot_id 失效；不要同轮先 ax 再 native。' +
      '标准 Win32 模态对话框（#32770）在 UIA 树为空时返回 native-dialog 模式的原生按钮；这些按钮用 computer_click(element=编号) 点击，走 BM_CLICK（异步/未验证），只支持单次左键。' + S3_ASSERT_PROTOCOL,
    parameters: {
      window: { type: 'string', description: '目标窗口：pid 或标题子串；window_id 用独立的 window_id 参数。' },
      window_id: { type: 'integer', description: '目标窗口 id（精确匹配；多窗口同 pid 时优先用它，避免选错辅助窗口）。' },
      mode: {
        type: 'string',
        enum: ['ax', 'vision', 'native'],
        description: 'ax（默认，纯文本）/ vision（观察者描述）/ native（截图直读）；树不可解析时自动降级 native→vision→ax。',
      },
      query: { type: 'string', description: '只读过滤视图：按控件标签过滤界面树，不建立动作快照，并清除旧动作快照；动作前请不带 query 重新观察。' },
      maxElements: { type: 'integer', description: '最多返回的编号元素数（默认 120）。' },
      diff: {
        oneOf: [
          { type: 'string', enum: ['summary', 'full'] },
          { type: 'boolean' },
        ],
        description: '自上次观察的变化形态：summary（默认，一行摘要）/ full（附加变化元素行）/ false（关闭差分但仍更新基线）。',
      },
      force: { type: 'boolean', description: '强制完整界面树（界面未变时默认只回极简回执以省上下文）；只跳过降噪，不取消 query；需要全量快照时不要传 query。' },
    },
    output: { ...OUT({
      ...DESKTOP_FALLBACK_FIELDS,
      screenshotFile: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      snapshotId: { oneOf: [{ type: 'string' }, { type: 'null' }], description: '本次观察的快照 id（动作可携带 snapshot_id 声明证据基线）。' },
      changedSinceLast: {
        oneOf: [{ type: 'boolean' }, { type: 'null' }],
        description: '自上次观察同一窗口以来内容是否变化；null = 首次观察（无基线）。',
      },
      changes: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              changed: { type: 'boolean' },
              titleChanged: { type: 'boolean' },
              added: { type: 'integer' },
              removed: { type: 'integer' },
              changedCount: { type: 'integer' },
              summary: { type: 'string' },
              lines: { type: 'array', items: { type: 'string' } },
              truncated: { type: 'boolean' },
            },
          },
          { type: 'null' },
        ],
        description: '状态差分摘要（标题/输入值/状态栏/元素增删）；用于确认上一步动作是否生效。diff=full 时 lines 带变化元素行。',
      },
      ...SCREEN_ORIGIN_FIELDS,
      ...IMAGE_FIELD,
    }), render: renderWithImage },
    execute: wrap('screen_observe', (args, cfg2, exec) => screenObserve(ctx, args, cfg2, exec)),
  },

  {
    name: 'screen_zoom',
    description:
      '区域截图直读：把窗口某块区域（宽 ≤500px）裁成 JPEG 交给模型看图（~200 tok，远低于整窗 PNG）。' +
      '用法：①放大细看（小字/图标/图表）；②定位：图内坐标直接作为 computer_click(x=,y=, from_zoom=true)，由驱动换算回窗口截图坐标。' +
      '驱动会自动加约 20% padding 并可能缩放，所以不要用 crop 自己算比例；screenOrigin 只用于屏幕绝对坐标，点击时不要再加。' +
      '若目标不在前台/可能被遮挡，zoom 图可能混入其他窗口像素；先 computer_activate 或改用 native observe。' +
      '实证：整窗裸定位误差 median>300px 不可依赖，目标主导的小裁剪误差 13-80px——务必让目标占画面主导。' +
      '视觉断言通道提示：本工具是有损 JPEG，小字号数字常不可读（不可读即如实报 unknown）；读文字请用 screen_observe native（无损 PNG）。'
      + '只接受 x1/y1/x2/y2（示例：{window_id,x1:0,y1:0,x2:400,y2:300}）；x2-x1 ≤500。'
      + S3_ASSERT_PROTOCOL,
    parameters: {
      pid: { type: 'integer', description: '可选：目标窗口所属进程 pid（screen_observe 输出）；缺省按 window_id 解析。' },
      window_id: { type: 'integer', required: true, description: '目标窗口 id（screen_observe 或 app_list 输出）。' },
      x1: { type: 'integer', description: '可选：区域左边界（整窗截图像素），默认 0。' },
      y1: { type: 'integer', description: '可选：区域上边界，默认 0。' },
      x2: { type: 'integer', description: '可选：区域右边界，默认窗口截图宽；x2-x1 必须 ≤500。' },
      y2: { type: 'integer', description: '可选：区域下边界，默认窗口截图高。' },
    },
    output: { ...OUT({
      crop: {
        type: 'object',
        additionalProperties: false,
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          w: { type: 'integer' }, h: { type: 'integer' },
        },
        description: '本次请求的整窗截图区域（信息用途；返回图含驱动 padding，真实映射由 from_zoom 完成）。',
      },
      fromZoom: {
        type: 'boolean',
        description: 'true = 本图坐标必须用 computer_click/drag(..., from_zoom=true)；false = 整窗回退图，坐标就是窗口截图坐标。',
      },
      ...SCREEN_ORIGIN_FIELDS,
      // 降级路径（窗口级观测被拒 → desktopFallback）会回本组字段，schema 必须容纳
      ...DESKTOP_FALLBACK_FIELDS,
      ...IMAGE_FIELD,
    }), render: renderWithImage },
    execute: wrap('screen_zoom', (args, cfg2, exec) => screenZoom(ctx, args, cfg2, exec)),
  },
  ]
}

/** ── 动作组：computer_* + app_* ── */
function actionToolDefs(ctx, cfg, wrap) {
  return [
  {
    name: 'computer_click',
    description: '点击：传入 screen_observe 输出的元素编号（element），或窗口截图像素坐标（x,y）。图内坐标来自 screen_zoom 时加 from_zoom=true，由驱动换算。modifier 用于 Ctrl+click 多选等手势（Windows 必须前台注入，插件自动升级并恢复原前台）。点击的是 cua-driver 的虚拟光标，不抢真实鼠标。默认后台投递（后台/最小化/隐藏窗口也可点，不抢焦点）；后台不可用时按 deliveryMode（默认 auto）自动升级投递并恢复原前台。Explorer 文件项的单选请用 foreground=true：后台点击可能走 UIA Invoke 直接打开文件。不要无条件加 foreground=true（前台点击更慢且会移动指针）。native-dialog 快照的按钮只支持单次左键（BM_CLICK，异步/未验证）；不支持 modifier/count>1/from_zoom；不要自动选择 Yes/No。实验性 backgroundInput/syntheticPointer/anchoredInput（默认 off）可在无 UIA 目标上走插件侧消息/合成触控/光标或窗口锚定；syntheticPointer:promote 对普通 message 窗口用无 anchor 单点合成触控（系统提升为鼠标消息，应用语义未验证）；失败不自动前台，先观察。实验性 nativeButtonTrigger（默认 off）只对能唯一匹配的标准 Win32/WinForms Button 发 BM_CLICK（未验证）；明确未匹配会回退 driver，owner_disabled/超时不回退。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM, count: { type: 'integer', description: '可选：点击次数（1-3），默认 1。' }, hold_ms: { type: 'integer', description: '可选：按住时长毫秒（0-5000）；仅标准 driver click 路径，native-dialog/后台输入路径不支持。' } },
    output: OUT(),
    execute: wrap('computer_click', (args, cfg2) => click(args, cfg2)),
  },

  {
    name: 'computer_double_click',
    description: '双击：element 编号 或 x/y 坐标（后台投递，不抢焦点）；来自 screen_zoom 的坐标加 from_zoom=true；modifier 非空时自动前台注入。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM },
    output: OUT(),
    execute: wrap('computer_double_click', (args, cfg2) => doubleClick(args, cfg2)),
  },

  {
    name: 'computer_right_click',
    description: '右键点击：element 编号 或 x/y 坐标（后台投递，不抢焦点）；来自 screen_zoom 的坐标加 from_zoom=true；modifier 非空时自动前台注入。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM },
    output: OUT(),
    execute: wrap('computer_right_click', (args, cfg2) => rightClick(args, cfg2)),
  },

  {
    name: 'computer_type',
    description: '文本输入：向快照窗口当前焦点（或指定元素）输入一段文本。调用前必须先 screen_observe；指定 element 时可走 UIA ValuePattern（XAML/WinUI 主机必需）。预填字段（如“另存为”文件名）优先 computer_set_value(element=编号, value=完整内容) 覆盖；computer_type 是追加输入，可能把新文本接在旧值后面。文档/输入框优先 element + 默认 background；foreground 会走全局输入，WinUI 可能丢字/错字；UIA 注入可能不置“未保存”标记，不要据此判断失败，也不要用 SPACE/BACKSPACE/重复输入强制置脏。注意：不要在密码框使用——密码必须由用户本人输入。from_zoom 不适用于输入；需要先定位时，用 computer_click(x=,y=,from_zoom=true) 点输入框再 type。实验性 backgroundInput:auto 时，无 UIA 目标可走 WM_CHAR（仅简单文本；无 IME/组合键；未验证）。',
    parameters: {
      text: { type: 'string', required: true, description: '要输入的文本。' },
      element: TARGET_PARAMS.element,
      ...SNAPSHOT_ID_PARAM,
      ...FOREGROUND_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_type', (args, cfg2) => typeText(args, cfg2)),
  },

  {
    name: 'computer_set_value',
    description: '直接设值（UIA ValuePattern）：适用于可设置控件（文本框/滑块/下拉）。预填字段（如“另存为”文件名）优先用它覆盖；驱动确认写入，失败/未验证时才按完全相等回读，不是追加。Web/自绘控件可能忽略；失败改用 computer_type 或点击后输入。调用前必须先 screen_observe。',
    parameters: {
      element: { ...TARGET_PARAMS.element, required: true, description: '观察编号（必须来自最新 screen_observe）。' },
      value: { type: 'string', required: true, description: '新值。' },
      ...SNAPSHOT_ID_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_set_value', (args, cfg2) => setValue(args, cfg2)),
  },

  {
    name: 'computer_key',
    description: '按键 / 快捷键：如 return、tab、escape、cmd+c、shift+tab（绑定快照窗口；普通按键默认后台 PostMessage 投递，目标窗口无需前台）。调用前必须先 screen_observe。'
      + '只接受 key/snapshot_id/foreground；pid/window_id 由当前快照绑定，不要传。'
      + '带修饰键的组合键需要 OS 级修饰键状态：插件会自动前台投递并恢复原前台（即使配置为 background），避免后台只落末键。'
      + 'XAML/WinUI 目标（Win11 记事本等）的组合键常因命令在关闭菜单里而失败；失败回执会给“点菜单栏项→点菜单项”的指引。'
      + 'ctrl+a 在 WinUI 对话框/无菜单栏窗口可能不可用；替换预填字段优先 computer_set_value，而不是 ctrl+a 后 type。'
      + 'Ctrl+L 后直接 computer_type 完整路径再 Enter；不要先按 Enter 接受地址栏建议列表。'
      + 'win/super/meta 组合键暂不支持（会静默只发 win，打开开始菜单）；启动应用用 app_launch，不要用 Win+R。'
      + '开启 xamlKeyFallback=auto 可实验性自动完成这一步（默认关闭；歧义/缺失即停）。'
      + '实验性 backgroundInput:auto 时，无 UIA 目标的普通键可走 WM_KEYDOWN/UP；组合键仍一律前台。',
    parameters: {
      key: { type: 'string', required: true, description: '按键名或组合（示例: return / cmd+c / shift+tab / cmd+shift+p）。' },
      ...SNAPSHOT_ID_PARAM,
      ...FOREGROUND_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_key', (args, cfg2) => key(args, cfg2)),
  },

  {
    name: 'computer_scroll',
    description: '滚动：在目标窗口内向上/下/左/右滚动。',
    parameters: {
      direction: { type: 'string', enum: ['up', 'down', 'left', 'right'], description: '滚动方向，默认 down。' },
      amount: { type: 'integer', description: '可选：滚动格数，默认 3。' },
      element: TARGET_PARAMS.element,
      ...SNAPSHOT_ID_PARAM,
      ...FOREGROUND_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_scroll', (args, cfg2) => scroll(args, cfg2)),
  },

  {
    name: 'computer_drag',
    description: '拖拽：在快照窗口内从 (from_x,from_y) 拖到 (to_x,to_y)，坐标为窗口本地截图像素。来自 screen_zoom 的起终点都加 from_zoom=true，由驱动换算。steps 控制中间移动事件数（1-200，默认 20）。modifier 在驱动支持 dragModifier 时走 driver 原生；旧驱动/显式 dragEngine=private 时走私有 SendInput（原子手势、修饰键持有到 drop、失败路径释放）。dwell_ms>0 强制私有，且私有路径不支持 from_zoom。button 支持 left/right/middle；dwell_ms 用于 Explorer 弹簧文件夹/拖放悬停。从标题栏拖动会移动窗口（改变 window origin），不是点击/落点证明；需要点击效果时不要用 drag 代替 click。',
    parameters: {
      from_x: { type: 'integer', required: true, description: '起点 x（截图像素；from_zoom=true 时为 zoom 图坐标）。' },
      from_y: { type: 'integer', required: true, description: '起点 y。' },
      to_x: { type: 'integer', required: true, description: '终点 x。' },
      to_y: { type: 'integer', required: true, description: '终点 y。' },
      duration_ms: { type: 'integer', description: '可选：拖拽耗时毫秒（0-10000），默认 500。' },
      steps: { type: 'integer', description: '可选：中间移动事件数（1-200），默认 20；越大轨迹越平滑。' },
      button: { type: 'string', enum: ['left', 'right', 'middle'], description: '可选：鼠标按钮，默认 left。' },
      dwell_ms: { type: 'integer', description: '可选：到达终点后按住悬停毫秒（0-2000），Explorer 弹簧文件夹可用 500-1000。' },
      ...DRAG_MODIFIER_PARAM,
      ...FROM_ZOOM_PARAM,
      ...RELATIVE_PARAM,
      ...SNAPSHOT_ID_PARAM,
      ...FOREGROUND_PARAM,
    },
    output: OUT({ engine: { type: 'string' } }),
    execute: wrap('computer_drag', (args, cfg2) => drag(args, cfg2)),
  },

  {
    name: 'computer_wait',
    description: '等待：暂停一段时间（如等待界面加载/动画完成），不调用引擎。',
    parameters: {
      ms: { type: 'integer', required: true, description: '等待毫秒数（1-60000）。' },
    },
    output: OUT(),
    execute: wrap('computer_wait', (args) => wait(args)),
  },

  {
    name: 'app_list',
    description: '列出当前正在运行的应用（名称 + pid），用于选择要操作的目标。',
    parameters: {},
    output: OUT({ apps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' }, pid: { type: 'integer' }, active: { type: 'boolean' },
        },
      },
    } }),
    execute: wrap('app_list', () => listApps()),
  },

  {
    name: 'app_launch',
    description: '启动一个应用（后台启动，不抢焦点；可选 bring_to_front 前置到前台）。用于"打开应用"这一步。'
      + '注意：子进程的完整性级别取决于驱动版本与启动路径；驱动以管理员权限运行时，部分启动路径会让子进程继承**提升后的权限（高完整性级别）**。'
      + '若为高完整性，这类窗口在非提权客户端侧可能无法被关闭/终止（UIPI 拒绝 taskkill/Stop-Process/WM_CLOSE），可能残留并干扰后续观察。'
      + '2026-11-20 实测 cua-driver 0.52.13（daemon High）启动 powershell.exe 为 Medium，不能假定子进程一律 High；以实际进程为准。'
      + '优先直接操作已在运行的普通应用；确需新启动时，先看子进程 IL，任务结束后按实际能力关闭或提示用户手动关闭。',
    parameters: {
      name: {
        type: 'string',
        description: '应用显示名（如 "备忘录"）。与 bundle_id 二选一。',
      },
      bundle_id: {
        type: 'string',
        description: '应用 bundle id（如 com.apple.Notes）。优先于 name。',
      },
      bring_to_front: {
        type: 'boolean',
        description: '可选：启动后是否前置到前台（默认 false，后台启动）。',
      },
      creates_new_instance: {
        type: 'boolean',
        description: '可选：请求新实例。Windows 驱动当前为 no-op（ShellExecuteEx/激活通常总是新进程），不能保证复用已有实例。',
      },
    },
    output: OUT({
      pid: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      window_id: { oneOf: [{ type: 'integer' }, { type: 'null' }], description: '启动后找到的可见主窗 window_id；没有窗口时为 null。' },
    }),
    execute: wrap('app_launch', (args) => launchApp(args)),
  },

  {
    name: 'computer_activate',
    description: '激活已存在的窗口到前台：按 window_id（可带 pid）调用驱动 bring_to_front。只接受 window_id/pid；它本身就是前台，不需要 foreground。'
      + '用于脏桌面/多窗口切换，避免点任务栏或反复 Alt+Tab。不会启动/关闭应用，也不会恢复原前台；'
      + 'window_id 来自 screen_observe 或 app_list。需要操作窗口内容时，激活后仍要先 screen_observe 取快照。',
    parameters: {
      window_id: { type: 'integer', required: true, description: '目标窗口 id（screen_observe 或 app_list 输出）。' },
      pid: { type: 'integer', description: '可选：窗口所属 pid；缺省根据 window_id 从最近窗口列表解析。' },
    },
    output: OUT({
      window_id: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      pid: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
    }),
    execute: wrap('computer_activate', (args, cfg2) => activate(args, cfg2)),
  },
  ]
}

/** ── 委派组：computer_task（把一段桌面操作交给一次性子 agent，主上下文只吃一条结果） ── */
function taskToolDefs(ctx, cfg, wrap) {
  return [
  {
    name: 'computer_task',
    description:
      '把一段桌面操作委派给一次性子 agent：主上下文只收到一条紧凑结果（≤300 字 + 证据列表），'
      + '中间的观察树/截图/回执都留在子上下文里随运行结束丢弃。适合"多步、过程噪声大"的操作'
      + '（如"打开记事本把三行文字存到 X 路径""在资源管理器里把 A 移到 B"）。\n'
      + '子 agent 应只通过桌面工具完成任务，且必须以 JSON 收尾（{ok, summary, evidence}），宿主按 schema 校验。'
      + '工具集能否限制取决于宿主：0.1.5 的 toolFilter 可限定；0.2.2 的 subagents 没有该参数，子 agent 可能拥有与父会话同级的能力（回执会写明）。'
      + '默认继承当前模型与推理档，可用 model / model_effort 降档。\n'
      + '拿到结果后建议用 computer_verify 或 screen_observe 做一次廉价复核。'
      + '宿主未提供子 agent 能力时本工具会返回委派配方（不执行操作）。',
    parameters: {
      goal: { type: 'string', required: true, description: '要完成的操作目标（含具体路径/名称等要素）。' },
      success_criteria: { type: 'string', description: '可选：完成判据（子 agent 据此自评，并作为证据要求）。' },
      constraints: { type: 'string', description: '可选：附加约束（如"不要改动其它文件""保留原窗口"）。' },
      timeout_min: { type: 'integer', description: '可选：超时分钟数（默认取 taskTimeoutMin，默认 5；1-60）；到点取消子任务并返回失败。' },
      model: { type: 'string', description: '可选：子 agent 使用的模型 id（默认继承当前）。' },
      model_effort: { type: 'string', description: '可选：子 agent 推理档（如 low/medium/high；默认继承当前）。' },
    },
    output: OUT({
      structured: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              ok: { type: 'boolean' },
              summary: { type: 'string' },
              evidence: { type: 'array', items: { type: 'string' } },
            },
          },
          { type: 'null' },
        ],
      },
    }),
    execute: wrap('computer_task', (args, cfg2, exec) => runComputerTask(ctx, args, cfg2, exec)),
  },
  ]
}

/** ── 运营组：确定性验证 / 轮询 / 剪贴板 / 菜单 / 悬停 / 强杀 ── */
function opsToolDefs(ctx, cfg, wrap, opsState) {
  return [
  {
    name: 'computer_verify',
    description:
      '确定性验证：对目标窗口求值 1-8 条结构化谓词（AND），驱动走 UIA 判定 satisfied/unsatisfied/unknown；unknown 永不算成功（fail-closed）。' +
      '动作后用它断言状态变化（对话框已出现/按钮已选中/值=…），代替再截图猜。canvas/自绘表面改用视觉断言（按 screen_observe 的视觉断言协议，unknown 永不视为成功）。',
    parameters: { ...VERIFY_PARAMS, include_screenshot: { type: 'boolean', description: '可选：附最终窗口截图作为视觉证据（不参与判定）。' } },
    output: { ...OUT({ ...VERIFY_RESULT, image: IMAGE_FIELD.image }), render: renderWithImage },
    execute: wrap('computer_verify', (args) => verifyOnce(ctx, args)),
  },

  {
    name: 'computer_wait_for',
    description:
      '谓词轮询等待：反复求值 computer_verify 同款谓词，全部满足即返回（含等待时长与验证次数），超时返回最后一次状态（结构化失败，不伪装成功）。' +
    '用于等待加载/弹窗/状态变化的确定性收敛，替代盲等 computer_wait。',
    parameters: {
      ...VERIFY_PARAMS,
      timeoutMs: { type: 'integer', description: '可选：总超时毫秒，默认 10000，上限 60000。' },
      pollMs: { type: 'integer', description: '可选：轮询间隔下限毫秒，默认 1000（每次验证本身秒级）。' },
    },
    output: { ...OUT({ ...VERIFY_RESULT, attempts: { type: 'integer' }, waitedMs: { type: 'integer' } }) },
    execute: wrap('computer_wait_for', (args) => waitFor(ctx, args)),
  },

  {
    name: 'computer_clipboard',
    description:
      '系统剪贴板读写。action="write" 写入文本（配合 computer_key ctrl+v 组成"粘贴流"——特殊字符/长文本最可靠的输入路径）；' +
      'action="read" 读取当前剪贴板文本（隐私敏感：结果为系统剪贴板真实内容，用后不要转述）。',
    parameters: {
      action: { type: 'string', enum: ['read', 'write'], required: true, description: 'read = 读取文本；write = 写入文本。' },
      text: { type: 'string', description: 'write 必填：要写入的文本。' },
    },
    output: OUT({ text: { oneOf: [{ type: 'string' }, { type: 'null' }] } }),
    execute: wrap('computer_clipboard', (args) => opsClipboard(args)),
  },

  {
    name: 'computer_menu',
    description:
      '菜单路径直调：按精确逐级菜单路径（如 ["文件","另存为"]）经无障碍 API 解析并调用最终项。' +
      '只对已打开/可实时解析的菜单有效；关闭的菜单先用 computer_click 点菜单栏项，再观察弹出菜单并点具体项。' +
      '失败关闭：缺失/歧义/禁用/结构不匹配即报错，绝不回退像素；effect=unverifiable 会明确报“未确认”，不要重复调用。' +
      'nativeMenus:auto 时，驱动结构化拒绝后会对经典 Win32 HMENU 尝试精确路径 + WM_COMMAND（未验证）；' +
      'WinForms MenuStrip/WPF/WinUI 不支持，不要改用坐标点击。',
    parameters: {
      pid: { type: 'integer', description: '目标进程 pid。' },
      window_id: { type: 'integer', required: true, description: '目标窗口 id。' },
      path: {
        oneOf: [
          { type: 'string' },
          { type: 'array', items: { type: 'string' } },
        ],
        required: true,
        description: '菜单路径：JSON 字符串数组（逐级、精确、区分大小写）、字符串数组，或 "文件/保存"、"文件->保存"、"文件→保存" 这种分隔字符串（/、›、>、->、→），如 ["文件","另存为"]。',
      },
    },
    output: OUT(),
    execute: wrap('computer_menu', (args, cfg2) => opsMenu(args, cfg2)),
  },

  {
    name: 'computer_hover',
    description:
      '悬停（实验性）：移动虚拟光标到窗口本地截图像素 (x,y)。默认仅移动 agent 覆盖层；' +
      'real=true 移动真实 OS 指针（此时 x/y 为屏幕坐标）。WinForms 按钮 MouseEnter 已在 probe-ops 窄验证；工具提示/悬停菜单是否触发仍取决于应用，未验证。',
    parameters: {
      pid: { type: 'integer', description: '目标进程 pid（默认覆盖层模式需要）。' },
      window_id: { type: 'integer', description: '目标窗口 id（默认覆盖层模式需要）。' },
      x: { type: 'integer', required: true, description: '横坐标（默认=窗口本地截图像素；real=true 时=屏幕坐标）。' },
      y: { type: 'integer', required: true, description: '纵坐标。' },
      real: { type: 'boolean', description: '可选：true = 移动真实 OS 指针（scope=desktop），默认 false 仅移动覆盖层。' },
      ...RELATIVE_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_hover', (args) => opsHover(args)),
  },

  {
    name: 'computer_stop',
    description:
      '强杀开关：立即结束驱动会话（清理虚拟光标/录制）并锁存——之后所有桌面工具（观察/动作/应用）一律拒绝，直至调用 computer_resume。' +
      '用于"立即停止操作桌面"（任务收尾或用户叫停）。锁存期间观察快照清空，解锁后需重新观察。',
    parameters: {},
    output: OUT(),
    execute: wrap('computer_stop', () => opsStop(opsState)),
  },

  {
    name: 'computer_resume',
    description: '解锁 computer_stop 锁存并预热会话（唯一解锁路径）。解锁后观察快照为空，必须先 screen_observe 再操作。',
    parameters: {},
    output: OUT(),
    execute: wrap('computer_resume', () => opsResume(opsState)),
  },
  ]
}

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

/** ── 元工具组：computer_do（dispatcher / hybrid；dynamic 已废弃，2026-11-10）── */
function metaToolDefs(ctx, cfg, wrap, defsRef) {
  return [
    {
      name: 'computer_do',
      description:
        (cfg.surfaceMode === 'hybrid'
          ? '桌面工具入口（hybrid）：computer_do/screen_observe 与 5 个高频工具直接可见；长尾工具用 action="call" + tool + args 路由。'
          : '桌面工具入口（dispatcher）：tools 列表稳定；所有桌面动作通过 action="call" + tool + args 路由到隐藏实现。')
        + ' action="catalog" 列出隐藏工具签名；action="status" 查看模式。'
        + ' 常用参数：screen_zoom(window_id,x1,y1,x2,y2;宽≤500) · computer_activate(window_id,pid) · computer_key(key,snapshot_id?,foreground?) · computer_drag(from_x,from_y,to_x,to_y,modifier?,steps?,from_zoom?)。'
        + ' 高频签名：screen_observe(window|window_id) · computer_click(element|x,y) · computer_type(text,element?) · computer_set_value(element,value) · computer_key(key) · app_list() · app_launch(name) · computer_menu(window_id,path)。'
        + '通用前置：坐标/element 动作前先全量 screen_observe（query 只读且会清除旧快照）；任意新观察（含其它窗口）会替换 snapshot_id。'
        + '复杂参数（如 verify 的 expect JSON）先 catalog 取签名；首次 catalog 不要带 query（一次列全 21 个）。不要把本工具当桌面动作直接执行。',
      parameters: {
        action: { type: 'string', enum: ['call', 'catalog', 'status'], required: true, description: 'call = 路由隐藏工具；catalog = 列出隐藏工具签名；status = 查看模式。' },
        tool: { type: 'string', description: 'action=call 时的隐藏工具名（如 computer_click / computer_menu）。' },
        args: { type: 'object', additionalProperties: true, description: 'action=call 时传给隐藏工具的参数对象。' },
        query: { type: 'string', description: 'action=catalog 时的可选关键词过滤（匹配工具名/描述）。' },
      },
      output: {
        ...OUT({
          ...IMAGE_FIELD,
          tool: { type: 'string', description: '本次路由的隐藏工具名（非 call 时为空串）。' },
          surface: { type: 'string', description: '当前模式：dispatcher / hybrid。' },
          tools: { type: 'array', items: { type: 'string' }, description: 'catalog/status 的工具名或本次路由的工具名。' },
          scope: { type: 'string', description: 'dispatcher。' },
          data: {
            oneOf: [ROUTED_DATA_SCHEMA, { type: 'null' }],
            description: '路由工具的结构化字段（crop/screenOrigin/apps/status/results/structured 等）；没有则为 null。',
          },
        }),
        render: renderWithImage,
      },
      execute: wrap('computer_do', async (args, _cfg2, exec) => {
        const action = args.action || 'catalog'
        const allNames = [...defsRef().keys()]
        const hidden = hiddenToolNames(cfg.surfaceMode, allNames)
        const visible = visibleToolsForMode(cfg.surfaceMode)
        if (action === 'catalog') {
          const cat = catalogOf(defsRef(), hidden, args.query)
          return {
            ok: true,
            result: `可用桌面工具（${cat.names.length}）：\n${cat.lines.join('\n')}\n直接可见：${visible.join(', ')}`,
            tool: '', surface: cfg.surfaceMode, tools: cat.names, scope: 'dispatcher',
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
              result: `✗ 未知工具 "${name}"。可用：${hidden.join(', ')}`,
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
        const policyLine = describePolicy(cfg)
        const providerName = ctx?.get?.('computerUse')?.providerName
        const providerLine = providerName
          ? `\nProvider：${providerName}（另一套 CU 已启用；共享同一桌面，建议只启用一套）。`
          : ''
        const ptcLine = cfg.ptcBridge === 'on'
          ? '\nPTC：on（computer_cua；仅 PTC preset 的 Agent 声明）'
          : '\nPTC：off（ptcBridge=on 可启用对象桥接）'
        return {
          ok: true,
          result: `当前：${cfg.surfaceMode} 模式（直接可见：${visible.join(', ')}；隐藏 ${hidden.length} 个，action="catalog" 查看）。\n${driver}\n${policyLine}${ptcLine}${providerLine}`,
          tool: '', surface: cfg.surfaceMode, tools: hidden, scope: 'dispatcher',
        }
      }),
    },
  ]
}

export function apply(ctx, config) {
  dedupReset()   // 每次 apply 视为全新会话状态（降噪/差分/权限缓存随会话走）
  resetWindowMap()
  resetLoopGuard()
  resetCursorMotion()
  resetBackgroundInput()  // 实验性后台输入 helper 按会话重置（无 helper 时零开销）
  resetNativeButtonTrigger()  // 原生按钮 10s latch 按会话重置
  resetTaskCalls()   // 委派预算按会话重置
  resetInputGuard()  // 输入未确认门禁按会话重置
  resetPolicySession()  // guarded 会话级批准按会话重置
  const cfg = {
    ttlMs: config.ttlMs,
    maxElements: config.maxElements,
    observeDedup: config.observeDedup || 'summary',
    surfaceMode: config.surfaceMode || 'dispatcher',
    verboseReceipts: config.verboseReceipts === true,
    taskTimeoutMin: config.taskTimeoutMin,
    maxTaskCalls: config.maxTaskCalls,
    supersession: config.supersession || 'note',
    allowedApps: Array.isArray(config.allowedApps) ? config.allowedApps : [],
    cursorTheme: config.cursorTheme,
    cursorMotion: config.cursorMotion || 'auto',
    actionGuard: config.actionGuard || 'on',
    verifyAfterAction: config.verifyAfterAction || 'off',
    trajectoryFile: config.trajectoryFile || '',
    nativeImage: config.nativeImage || 'auto',
    visionProvider: config.visionProvider || 'deepseek-official',
    visionModel: config.visionModel || 'deepseek-flash',
    extremeRes: (Array.isArray(config.extremePatterns) ? config.extremePatterns : [])
      .map((p) => new RegExp(p)),
    passwordScan: config.passwordScan || 'auto',
    nativeDialogs: config.nativeDialogs || 'auto',
    nativeMenus: config.nativeMenus || 'off',
    nativeButtonTrigger: config.nativeButtonTrigger || 'off',
    deliveryMode: config.deliveryMode || 'auto',
    maxClickHoldMs: config.maxClickHoldMs ?? 5000,
    inputGapMs: config.inputGapMs ?? 0,
    backgroundInput: config.backgroundInput || 'off',
    syntheticPointer: config.syntheticPointer || 'off',
    anchoredInput: config.anchoredInput || 'off',
    xamlKeyFallback: config.xamlKeyFallback || 'off',
    xamlPressFallback: config.xamlPressFallback || 'off',
    driverProfile: config.driverProfile || 'auto',
    dragEngine: config.dragEngine || 'auto',
    autonomy: normalizeAutonomy(config.autonomy),
    ptcBridge: config.ptcBridge || 'off',
  }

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

  // 轨迹监控只写本地 JSONL；未配置时 runTrajectoryTool 退化为直接执行，零额外开销。
  trajectoryStart({
    file: process.env.DSH_CU_TRAJECTORY_FILE || cfg.trajectoryFile,
    meta: { plugin: name, pid: process.pid, surfaceMode: cfg.surfaceMode },
  })

  /**
   * 超时后的廉价上下文：等 500ms 让“延迟生效”的模态有机会关闭，再用 2s 上限
   * list_windows 判断目标是否已消失、同 pid 是否出现新对话框。
   * 驱动整体挂死时 list_windows 也会失败；失败就退回通用文案，不阻塞回执。
   */
  async function timeoutContextFor() {
    const snap = getSnapshot()
    await new Promise((resolve) => setTimeout(resolve, 500))
    const list = await cuaCall('list_windows', {}, { timeoutMs: 2000 }).catch(() => null)
    const wins = Array.isArray(list?.windows) ? list.windows : []
    const targetGone = Boolean(snap && wins.length > 0
      && !wins.some((w) => Number(w.window_id) === Number(snap.windowId)))
    const candidates = snap && !targetGone ? wins
      .filter((w) => Number(w.pid) === Number(snap.pid)
        && Number(w.window_id) !== Number(snap.windowId)
        && String(w.title || '').trim()
        && w.is_on_screen !== false)
      .sort((a, b) => (Number(b.z_index) || 0) - (Number(a.z_index) || 0))
      .slice(0, 3)
      .map((w) => ({ window_id: w.window_id, title: w.title })) : []
    return { targetGone, candidates }
  }

  /**
   * 统一守卫/策略/重复抑制管线。
   * rethrow=false：现有工具的回执语义（错误 → {ok:false,result}）。
   * rethrow=true：PTC 外壳用（错误 → PtcError），让 PTC 里的 tools.computer_cua reject。
   */
  const runGuarded = async (toolName, args, exec, impl, { rethrow = false } = {}) => {
    const failureMeta = (code) => ({
      actionSent: false,
      dispatchStatus: 'not_sent',
      retry: /REPEAT|SNAPSHOT|OBSERVE/i.test(String(code)) ? 'reobserve' : 'never',
      code,
    })
    const fail = (code, message, details = undefined) => {
      const meta = failureMeta(code)
      if (rethrow) {
        throw new PtcError(code, String(message || code), {
          ...(details && typeof details === 'object' ? details : {}),
          ...meta,
        })
      }
      const out = { ok: false, result: `✗ ${message}` }
      out[ACTION_META] = meta
      return out
    }
    try {
      // computer_do 本身只是路由壳：stop 锁存必须由被路由的隐藏工具自己判定
      // （否则 stop 后连 computer_resume 都进不来）。
      const gateName = toolName === 'computer_do' ? null : toolName
      const denied = gateName ? opsGate(opsState, gateName) : null
      if (denied) return fail('OPERATION_LOCKED', denied)
      // 未知参数拒发（宿主参数表不含 additionalProperties，写错的键会被静默忽略，
      // 进而可能回退到非目标窗口/默认值——在桌面自动化里这是不可接受的静默错目标）
      const allowed = toolParamNames.get(toolName) || []
      const unknown = Object.keys(args || {}).filter((k) => !allowed.includes(k) && !k.startsWith('_'))
      if (unknown.length) {
        const hint = PARAM_HINTS[toolName] ? ` ${PARAM_HINTS[toolName]}` : ''
        return fail('INVALID_ARGUMENT',
          `未知参数 ${unknown.join(', ')}（本工具接受：${allowed.length ? allowed.join(', ') : '无参数'}）。`
            + '参数名不符的键会被静默丢弃并可能回退到默认目标，因此此处直接拒绝——请按上面列出的参数名重发。'
            + hint,
          { unknown, allowed })
      }
      const g = guard(cfg, toolName, args)
      if (!g.ok) return fail('GUARD_DENIED', g.reason)
      // 自治策略：在 guard 之后、重复抑制之前判定；拒绝不消费快照、不进入 repeat 状态。
      // computer_do 只是路由壳，策略由被路由的内层工具在各自的 wrap 中执行。
      const policyOrigin = exec?.agent?.session?.header?.origin || 'main'
      const policy = toolName === 'computer_do' ? null : evaluatePolicy(cfg, {
        tool: toolName,
        args,
        snapshot: getSnapshot(),
        origin: policyOrigin,
      })
      if (policy) logPolicyDecision({ tool: toolName, origin: policyOrigin, ...policy })
      let policyNote = ''
      if (policy?.decision === 'deny') {
        return fail('POLICY_DENIED', policy.reason, { rule: policy.rule, code: policy.code })
      }
      if (policy?.decision === 'ask') {
        const approved = await resolvePolicyDecision(ctx, exec, policy)
        if (!approved.ok) {
          return fail(approved.code ? String(approved.code).toUpperCase() : 'APPROVAL_DENIED',
            approved.reason, { rule: policy.rule, code: approved.code })
        }
        policyNote = approved.note || ''
      }
      // 重复点击抑制：不消耗快照、不落动作；只打断“同一目标连续点击且界面未变”的循环。
      const repeat = checkRepeat(toolName, args, getSnapshot(), cfg)
      if (repeat) {
        return fail('REPEAT_SUPPRESSED', String(repeat.result || '重复动作被抑制').replace(/^✗\s*/, ''))
      }
      const v = await impl(args, cfg, exec)
      if (toolName === 'screen_observe' && v && v.window && typeof v.changedSinceLast === 'boolean') {
        noteObserveChange(`${v.window.pid}:${v.window.windowId}`, v.changedSinceLast)
      }
      const mergedNote = [g.note, policyNote].filter(Boolean).join('')
      return mergedNote && v && typeof v.result === 'string' ? { ...v, result: `${v.result}${mergedNote}` } : v
    } catch (err) {
      if (err?.kind === 'timeout') {
        // 超时 = 结果未知：标记快照已消费 + 可疑；等 500ms 后廉价查窗口，
        // 区分“目标已消失(很可能已成功)”与“出现新对话框”。
        markSuspect(toolName)
        markConsumed(toolName)
        const timeoutCtx = await timeoutContextFor()
        const receipt = timeoutReceipt(toolName, err, timeoutCtx)
        const meta = {
          actionSent: true,
          dispatchStatus: 'possibly_sent',
          retry: 'reobserve',
          code: 'OPERATION_TIMEOUT',
          effect: null,
          delivery: null,
          suspectedNoop: false,
          foregroundChanged: null,
        }
        if (rethrow) throw new PtcError('OPERATION_TIMEOUT', receipt, { kind: 'timeout', ...meta })
        const out = { ok: false, result: receipt }
        out[ACTION_META] = meta
        return out
      }
      if (rethrow) {
        if (err instanceof PtcError) throw err
        throw receiptToPtcError(err?.message || String(err), {
          actionSent: null,
          dispatchStatus: 'possibly_sent',
          retry: 'reobserve',
          code: 'OPERATION_FAILED',
        })
      }
      const out = { ok: false, result: `✗ ${err.message}` }
      out[ACTION_META] = {
        actionSent: null,
        dispatchStatus: 'possibly_sent',
        retry: 'reobserve',
        code: 'OPERATION_FAILED',
      }
      return out
    }
  }

  const wrap = (toolName, impl) => async (args, exec) =>
    runTrajectoryTool(toolName, args, () => runGuarded(toolName, args, exec, impl))

  /** PTC 专用：错误必须 reject，而不是变成 ok:false 回执。 */
  const wrapPtc = (toolName, impl) => async (args, exec) =>
    runTrajectoryTool(toolName, args, () => runGuarded(toolName, args, exec, impl, { rethrow: true }))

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
    ...metaToolDefs(ctx, cfg, wrap, () => defsByName),
  ].map((raw) => defineTool(raw))
  const defsByName = new Map(allDefs.map((d) => [d.name, d]))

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

  const visibleAtStart = visibleToolsForMode(cfg.surfaceMode)
  for (const def of allDefs) {
    if (visibleAtStart.includes(def.name)) ctx.tools.register(def)
  }

  ctx.logger?.info(
    `dsh-win-computer-use: ${cfg.surfaceMode} 工具面就绪（直接可见 ${visibleAtStart.length} 个；`
      + `其余经 computer_do dispatcher 路由${cfg.ptcBridge === 'on' ? '；PTC 桥接 computer_cua 已启用' : ''}）`,
  )
}

export default { name, inject, Config, apply }
