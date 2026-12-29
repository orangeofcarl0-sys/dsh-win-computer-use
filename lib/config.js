/**
 * config.js —— 插件配置 schema 与内部 cfg 归一化。
 */
import z from '@deepseek-ai/schemastery'
import { SURFACE_MODES } from './dispatcher.js'
import { normalizeAutonomy } from './policy.js'

/** 插件配置。 */
export const Config = z.object({
  /** 观察快照的有效期（毫秒）。 */
  ttlMs: z.number().default(60000),
  /** screen_observe 最多返回多少编号元素（实测常见任务 30-70 个；大树可显式调大）。 */
  maxElements: z.number().default(120),
  /** 重复观察降噪（同一未变窗口）：summary = 极简回执 + 上次元素摘要；brief = 只回一行；off = 每次都全量。 */
  observeDedup: z.union(['brief', 'summary', 'off']).default('summary'),
  /**
   * 快速模式（opt-in，默认 off）：
   *   off = 保持当前默认观察行为；
   *   balanced = 默认/ax 观察（非 force/query/annotate/ocr/depth）默认 detail=smart，
   *             小树与大 AX 树都使用紧凑索引（保留全部元素/值/坐标、按约 4200 字符/32–200 节点预算）；
   *             显式 detail/max_nodes 独立覆盖；force/query/annotate/ocr/depth/非 ax 不自动有界。
   */
  fastMode: z.union(['off', 'balanced']).default('off'),
  /** 截图帧去重（默认 off）：auto = 同一 Agent/窗口/模式/crop/mime/尺寸且上一帧相同时跳过重复附件（force_image 可强制重发）。 */
  imageDedup: z.union(['off', 'auto']).default('off'),
  /** 可选隐藏批处理工具 computer_batch（默认 off；on 时才可经 dispatcher 调用，严格逐项确认）。 */
  batchMode: z.union(['off', 'on']).default('off'),
  /** 可选视觉增强模块（默认 off）：auto 时才允许 OCR/像素区域验证/视觉弹窗/SoM 标注/visual_expect，按需懒启动 helper。 */
  visualEnhance: z.union(['off', 'auto']).default('off'),
  /** 宿主自身窗口保护（默认 auto）：auto 时在可确定识别宿主窗口的情况下拒绝向其派发动作（观察仍允许）。 */
  hostWindowGuard: z.union(['auto', 'off']).default('auto'),
  /**
   * 工具面模式：
   *   dispatcher（默认）= 只暴露 computer_do + screen_observe；其余工具经 computer_do({action:'call'}) 路由。
   *   hybrid = 常驻 computer_do + screen_observe + 5 个高频原生工具；长尾经 dispatcher 路由。
   *   expand（实验性，仅 dsh 0.3）= 初始同 dispatcher；computer_do({action:'expand', groups?}) 按组
   *          把隐藏工具追加进当前 Agent 的可见集（只增不减、幂等；下一条模型请求生效）。
   * dispatcher/hybrid 的 tools 列表在会话内稳定，避免工具层变化破坏 prompt cache。
   * 0.2.2 缺少 AgentToolRegistry 时 expand 会明确降级为 dispatcher（status 明示）。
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
   *   auto 默认：仅确定的前台投递最多 1 次 move_cursor（驱动单次移动约 2–3s，
   *              5 段弧线会让一次点击多花 10s+）；background/auto 的非前台路径不滑行；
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
  /**
   * 语义化非独占投递（实验性，默认 off）：
   *   auto = 当驱动 L1 对元素点击明确返回 background_unavailable（未发送）时，
   *          在 L2/L3 前台升级之前尝试插件侧 UIA Pattern sidecar：
   *          CheckBox→Toggle、RadioButton/TabItem/ListItem/TreeItem→SelectionItem.Select、
   *          Button/SplitButton/Hyperlink/MenuItem→Invoke、ComboBox→ExpandCollapse；
   *          目标按 pid/hwnd + role + name + 快照矩形唯一匹配，状态读回确认；
   *          已派发但未确认/超时只返回 unverifiable，不重试、不自动升级前台。
   *   off = 零 PowerShell spawn，投递链与旧版完全一致（25 工具面/默认行为不变）。
   */
  uiaPatterns: z.union(['off', 'auto']).default('off'),
  /**
   * 前台抢占策略（默认 stealth，保持当前让出优先行为）：
   *   stealth  = 尽量无感：等待用户安静后行动；仍活跃则 USER_ACTIVE 让出、不发送；恢复原前台时用户活跃则跳过；任务可能延长。
   *   decisive = 尽量干脆：短暂等待（约 120ms）后即使仍检测到用户活跃也直接前置接管、只执行一次，并尽快 CAS 还原原前台；
   *              只要前台仍是代理目标就恢复（即使用户期间有输入），用户切到别的窗口则让出；用户输入与动作重叠时把结果降为 unverifiable 并标记可疑。
   *   takeover = 直接前置接管：不等待用户安静；动作期间启用短时输入隔离（仅让注入输入通过，保留 Windows 安全注意键 Ctrl+Alt+Del），
   *              前置→动作→CAS 恢复→解除隔离；输入隔离不可用时明确降级为 decisive 并在回执注记。
   */
  preemptionPolicy: z.union(['stealth', 'decisive', 'takeover']).default('stealth'),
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
   * systemInput 管系统键鼠/真实指针/私有与锚定输入（默认 auto 保持现状；ask 会话级询问；
   * deny 拒绝系统输入路径但仍允许后台 UIA/PostMessage 与窗口激活/焦点管理）。
   */
  autonomy: z.object({
    mode: z.union(['auto', 'locked', 'guarded']).default('auto'),
    blockedApps: z.array(z.string()).default([]),
    sensitiveApps: z.array(z.string()).default([]),
    realPointer: z.union(['auto', 'deny']).default('auto'),
    systemInput: z.union(['auto', 'ask', 'deny']).default('auto'),
    subagents: z.object({
      realPointer: z.union(['deny', 'inherit']).default('deny'),
      delegation: z.union(['allow', 'deny']).default('allow'),
    }).default({}),
    /**
     * guarded 询问的可选超时（毫秒；正整数）或 false（默认关闭，保持旧宿主行为）。
     * 仅在配置为正整数时向宿主 userQuestions.ask 传 timeoutMs；超时 fail-closed 且不缓存决定。
     */
    approvalTimeoutMs: z.union([
      z.number().step(1).min(1).max(2147483647),
      z.const(false),
    ]).default(false),
  }).default({}),
  /**
   * PTC 对象桥接（实验性，默认 off）：
   *   on = 仅在 PTC preset 的 Agent 上注册 computer_cua（tools 声明多 1 个），
   *        并提供 lib/ptc/facade.js 的 connectCua 对象层。
   *   默认 off，普通 Agent 的工具面与 prompt 完全不变。
   */
  ptcBridge: z.union(['off', 'on']).default('off'),
})


/**
 * 归一化宿主传入配置为插件内部 cfg（默认值/数组/正则/autonomy 嵌套补齐）。
 * apply() 可传 surfaceMode 覆盖（用于 expand 宿主能力降级）。
 */
export function normalizeConfig(config = {}, { surfaceMode } = {}) {
  const cfg = {
    ttlMs: config.ttlMs,
    maxElements: config.maxElements,
    observeDedup: config.observeDedup || 'summary',
    fastMode: config.fastMode === 'balanced' ? 'balanced' : 'off',
    imageDedup: config.imageDedup || 'off',
    batchMode: config.batchMode || 'off',
    visualEnhance: config.visualEnhance || 'off',
    hostWindowGuard: config.hostWindowGuard || 'auto',
    surfaceMode: surfaceMode || config.surfaceMode || 'dispatcher',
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
    preemptionPolicy: config.preemptionPolicy || 'stealth',
    uiaPatterns: config.uiaPatterns || 'off',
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
  return cfg
}
