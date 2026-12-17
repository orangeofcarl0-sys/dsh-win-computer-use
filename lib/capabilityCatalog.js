/**
 * capabilityCatalog.js —— 能力—应用面单一来源（纯数据，无 I/O / 无状态）。
 *
 * 两层应用面：
 *  - APPLICATION_CONDITIONS：目标/框架与难度条件类（原生 UIA、XAML/WinUI、Electron、
 *    Canvas/自绘、Office、模态、多窗口/脏桌面、系统 shell、多显示器）。
 *  - APPLICATION_TASK_FAMILIES：任务族（表单、文档、文件、Canvas 视觉、对话框流、
 *    多窗口流、剪贴板长文本、批处理、委派/PTC）。
 *
 * 能力条目按“能力”而非工具聚合，tools/features 引用 25 工具面（PTC 专用 computer_cua
 * 作为显式可选工具，不计入 25 工具）；应用条目持有路由（capability + role + hint），
 * 能力→应用关系由 applicationsForCapability() 派生，避免双向重复维护。
 *
 * 本模块只服务文档/校验与 computer_do 的 catalog/status 加性暴露，不改变工具注册面、
 * 默认配置或任何动作语义。规范判据见 docs/DESIGN-PRINCIPLES.md，权威阅读见
 * docs/CAPABILITY-MAP.md。
 */

export const CAPABILITY_SURFACE_VERSION = 1

export const CAPABILITY_FAMILIES = Object.freeze([
  'perceive', 'interface', 'act', 'feedback', 'state', 'safety', 'delegate', 'diagnostics',
])

export const LOOP_STAGES = Object.freeze([
  'observe', 'decide', 'act', 'receipt', 'verify', 'reobserve', 'stop',
])

export const CONTRACT_SURFACES = Object.freeze([
  'information', 'action', 'feedback', 'state', 'safety',
])

export const POSTURES = Object.freeze([
  'default-on', 'param-opt-in', 'config-opt-in', 'additive-metadata', 'not-exposed',
])

export const ROUTE_ROLES = Object.freeze([
  'primary', 'fallback', 'conditional', 'avoid', 'unverified',
])

/** 不在 25 工具面内、但可由能力目录显式引用的可选工具。 */
export const CAPABILITY_EXTRA_TOOLS = Object.freeze(['computer_cua'])

export const SURFACE_QUERY_EXAMPLES = Object.freeze([
  'canvas', 'dialog', 'office', 'multi-window', 'ocr',
])

const rawCapabilities = [
  {
    id: 'observe.snapshot',
    title: '窗口定界与快照观察',
    family: 'perceive',
    stages: ['observe', 'decide'],
    surfaces: ['information', 'state'],
    posture: 'default-on',
    tools: ['screen_observe'],
    features: ['window', 'window_id', 'mode', 'query', 'maxElements', 'diff', 'force', 'identity', 'is_password'],
    evidence: 'L1+L2+L4',
    limitations: [
      '像素/自绘目标坐标点击为 best-effort（A7）',
      'query 只读且会清除旧动作快照',
      'desktop-visual 回退只可观察、不可直接动作',
    ],
    keywords: ['快照', '观察窗口', 'snapshot'],
  },
  {
    id: 'observe.bounded',
    title: '有界观察、降噪与差分',
    family: 'perceive',
    stages: ['observe', 'decide'],
    surfaces: ['information'],
    posture: 'default-on',
    tools: ['screen_observe'],
    features: ['maxElements', 'observeDedup', 'diff', 'detail', 'depth', 'max_nodes', 'imageHash', 'imageDedup', 'force_image'],
    evidence: 'L1+L3+L4',
    limitations: [
      'detail+max_nodes 为联合臂，总 prompt 仅 −7.6%（固定前缀与缓存占主导）',
      'max_nodes 截断上限外的元素，需按任务调整',
      'imageDedup 尚未做真实模型 A/B，默认 off',
      '默认 maxElements=120 对超大 AX 树仍可能偏大',
    ],
    keywords: ['有界观察', '紧凑观察', '降噪', 'detail', 'depth', 'max_nodes'],
  },
  {
    id: 'observe.visual',
    title: '截图、缩放与像素几何',
    family: 'perceive',
    stages: ['observe', 'decide'],
    surfaces: ['information'],
    posture: 'param-opt-in',
    tools: ['screen_observe', 'screen_zoom'],
    features: ['mode:native', 'mode:vision', 'frame_info', 'from_zoom', 'relative', 'imageHash', 'capturedWidth', 'deliveredWidth'],
    evidence: 'L1+L2',
    limitations: [
      'native/zoom 需当前模型声明 image 输入',
      'zoom 宽 ≤500px 且有损 JPEG；文本优先 native',
      '混合 DPI 像素点击 best-effort（A7）',
      'DWM frame_info 仅诊断，未接入坐标修正',
      '多显示器未验证；nativeImage:compact 当前驱动不可用',
    ],
    keywords: ['截图', '像素', '缩放', 'zoom', 'native', 'vision'],
  },
  {
    id: 'observe.augment',
    title: '视觉增强（OCR / SoM 标注）',
    family: 'perceive',
    stages: ['observe', 'decide'],
    surfaces: ['information'],
    posture: 'config-opt-in',
    tools: ['screen_observe'],
    features: ['ocr', 'annotate', 'visualEnhance'],
    evidence: 'L2+L3+L4',
    limitations: [
      '需 visualEnhance:auto；默认 off 零 spawn',
      'OCR 仅作观察补充，不建编号、不用于自动输入；文本谓词与弹窗走同一敏感矩形脱敏，OCR 截断/脱敏未命中按 fail-closed 返回 unknown',
      'SoM 在 4×4 任务 3/3 vs 3/3、billable +379%、wall +622%，暂不推荐',
      'helper 冷启动约 1.1–1.4s',
    ],
    keywords: ['ocr', 'annotate', 'som', '视觉增强', '文字识别', '图像标注'],
  },
  {
    id: 'observe.popup',
    title: '只读弹窗观察',
    family: 'perceive',
    stages: ['observe', 'decide'],
    surfaces: ['information', 'safety'],
    posture: 'config-opt-in',
    tools: ['computer_popup'],
    features: ['popup', 'list', 'capture'],
    evidence: 'L1+L2',
    limitations: [
      '需 visualEnhance:auto；只读，不点击/输入/建立快照',
      'capture 校验 hwnd 属于目标 pid 且为可见顶层窗口；capture+ocr 只返回状态/行数/截断摘要，不回显原始 OCR 行',
      '可寻址弹窗仍需 screen_observe(window_id=...) 后动作',
    ],
    keywords: ['popup', '弹窗', '弹窗观察'],
  },
  {
    id: 'interface.dispatcher',
    title: '工具面与能力路由',
    family: 'interface',
    stages: ['decide'],
    surfaces: ['information'],
    posture: 'default-on',
    tools: ['computer_do'],
    features: ['call', 'catalog', 'status', 'expand', 'surfaceMode'],
    evidence: 'L1+L2+L4',
    limitations: [
      '默认 dispatcher 2 可见/23 隐藏；hybrid 7/18；expand 为 opt-in 且主路由矩阵未完成',
      '工具列表会话内稳定以保护 prompt cache',
      'catalog 只列隐藏工具；能力/应用查询返回路由视图，不改变 25 工具面',
    ],
    keywords: ['工具面', '路由', 'dispatcher', 'surface', 'surfacemode'],
  },
  {
    id: 'act.pointer',
    title: '指针点击（左/双击/右键）',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_click', 'computer_double_click', 'computer_right_click'],
    features: ['element', 'x/y', 'relative', 'from_zoom', 'modifier', 'count', 'hold_ms', 'foreground', 'post_actions'],
    evidence: 'L1+L2+L4',
    limitations: [
      '像素/混合 DPI 落点 best-effort（A7）；element 路径优先',
      '非标准模态/Button 仍可能受 UIA 30s 阻塞影响（上游 #5012）',
      'Explorer 文件项单选用 foreground=true',
      'native-dialog 快照仅支持 element 单次左键；hold_ms 在 0.52.13 fail-closed',
    ],
    keywords: ['点击', '鼠标点击', '指针操作', 'pointer'],
  },
  {
    id: 'act.text',
    title: '文本输入与值设置',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_type', 'computer_set_value'],
    features: ['text', 'element', 'value', 'readback'],
    evidence: 'L1+L2',
    limitations: [
      'type 为追加语义；预填字段优先 set_value 覆盖',
      '密码框硬拒；坐标输入无法预知密码框',
      '无回读控件不刷新/清空快照；B0 WM_CHAR 为实验 opt-in',
    ],
    keywords: ['文本输入', '输入文本', 'text-input', 'value-set'],
  },
  {
    id: 'act.key-scroll',
    title: '键盘与滚动',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_key', 'computer_scroll'],
    features: ['key', 'foreground', 'direction', 'amount', 'element'],
    evidence: 'L1+L2',
    limitations: [
      '组合键自动前台；win/super/meta 不支持（fail-closed）',
      'XAML/WinUI 组合键可能超时；xamlKeyFallback/xamlPressFallback 默认 off',
      '滚动无 element 时需快照窗口当前焦点',
    ],
    keywords: ['键盘', '滚动', '滚轮'],
  },
  {
    id: 'act.drag',
    title: '拖拽',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_drag'],
    features: ['from_x/from_y', 'to_x/to_y', 'duration_ms', 'steps', 'button', 'dwell_ms', 'modifier', 'from_zoom', 'relative', 'engine'],
    evidence: 'L1+L2',
    limitations: [
      '仅坐标、无元素锚点；A11 手势原语缺失',
      '私有拖拽不支持 from_zoom；Excel/PPT drop 仍 BLOCKED',
      '标题栏拖动会移动窗口并清快照；非幂等不自动重试',
    ],
    keywords: ['拖拽', '拖放', '拖动'],
  },
  {
    id: 'act.batch',
    title: '受控批处理',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'config-opt-in',
    tools: ['computer_batch'],
    features: ['steps', 'dry_run', 'allow_unverified', 'snapshot_id'],
    evidence: 'L4（指导式）',
    limitations: [
      '需 batchMode:on，默认 off；仅白名单动作、1–24 步',
      '真机 set_value/click 常 unverifiable，需显式 allow_unverified',
      '无指导可发现性未测；不用于探索/分支',
      'supersession:enforce 下后续步骤可能被消费而停止',
    ],
    keywords: ['批量动作', 'batch-mode', 'act-batch'],
  },
  {
    id: 'app.window',
    title: '应用与窗口上下文',
    family: 'act',
    stages: ['act', 'decide'],
    surfaces: ['action', 'information'],
    posture: 'default-on',
    tools: ['app_list', 'app_launch', 'computer_activate'],
    features: ['name', 'bundle_id', 'launch_path', 'bring_to_front', 'window_id'],
    evidence: 'L1+L2',
    limitations: [
      'app_launch 子进程完整性取决于驱动/路径；高 IL 残留不按进程名清理',
      '启动/激活后仍需 screen_observe 取快照',
      'computer_activate 不启动/关闭应用、不恢复原前台',
    ],
    keywords: ['应用管理', '窗口激活', '启动应用', 'app-window'],
  },
  {
    id: 'ops.clipboard',
    title: '剪贴板读写与粘贴流',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action', 'safety'],
    posture: 'default-on',
    tools: ['computer_clipboard'],
    features: ['read', 'write', 'text'],
    evidence: 'L1+L2',
    limitations: [
      'read 返回真实剪贴板文本，隐私敏感；locked 策略拒绝',
      'write 覆盖剪贴板；PTC paste 不恢复',
    ],
    keywords: ['剪贴板操作', 'clipboard-ops', '粘贴板'],
  },
  {
    id: 'ops.menu',
    title: '菜单路径调用',
    family: 'act',
    stages: ['act', 'receipt'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_menu'],
    features: ['window_id', 'path'],
    evidence: 'L1+L2',
    limitations: [
      '只对已打开/可实时解析的菜单有效；fail-closed',
      'nativeMenus 默认 off，仅经典 HMENU 支持；MenuStrip/WPF/WinUI 不支持',
      '只有 effect=confirmed 才算成功',
    ],
    keywords: ['菜单', 'menu-invoke', '菜单路径'],
  },
  {
    id: 'ops.hover',
    title: '悬停',
    family: 'act',
    stages: ['act'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_hover'],
    features: ['x/y', 'real', 'relative', 'pid', 'window_id'],
    evidence: 'L1',
    limitations: [
      '默认只移动虚拟覆盖层；tooltip/hover 菜单不保证',
      'real=true 移动真实指针并受策略限制',
      '显式 pid/window_id 受 hostWindowGuard 判定；仅屏幕坐标且无目标身份时保持无法判定边界',
      '实验性，依赖应用响应',
    ],
    keywords: ['悬停', 'hovering', '鼠标悬停'],
  },
  {
    id: 'control.flow',
    title: '等待、停止与恢复控制',
    family: 'act',
    stages: ['act', 'stop'],
    surfaces: ['action', 'state'],
    posture: 'default-on',
    tools: ['computer_wait', 'computer_stop', 'computer_resume'],
    features: ['ms', 'stop', 'resume', 'input_cleanup_suspect'],
    evidence: 'L1+L2',
    limitations: [
      'computer_stop 锁存全部桌面工具并清快照；仅 computer_do 可进入 resume',
      '输入安全锁存需 stop→resume/apply 解锁，不自动释放系统键鼠',
      'computer_wait 仅本地等待，不证明状态达到目标',
    ],
    keywords: ['等待', '停止', 'flow-control', 'wait-stop-resume'],
  },
  {
    id: 'feedback.receipt',
    title: '结构化回执、读回与动作后复核',
    family: 'feedback',
    stages: ['receipt', 'verify'],
    surfaces: ['feedback'],
    posture: 'default-on',
    tools: [
      'computer_click', 'computer_double_click', 'computer_right_click',
      'computer_type', 'computer_set_value', 'computer_key', 'computer_scroll', 'computer_drag',
      'computer_batch',
    ],
    features: [
      'actionSent', 'dispatchStatus', 'retry', 'staleKind', 'readback', 'post_observe',
      'verification', 'pixel_verification', 'settle_ms', 'observe_after', 'expect_effect', 'verifyAfterAction',
    ],
    evidence: 'L1+L2+L4',
    limitations: [
      'verifyAfterAction 默认 off（+2s），未做真实模型 A/B',
      'unverifiable 不是成功；readback 只回状态/长度、不回显正文',
      'trajectory 仅落盘 ACTION_META 白名单标量、安全后置摘要与分布计数，不含原始正文/expect/observed',
    ],
    keywords: ['回执', '读回', '复核', 'receipt', 'readback'],
  },
  {
    id: 'verify.state',
    title: '状态与谓词验证',
    family: 'feedback',
    stages: ['verify'],
    surfaces: ['feedback'],
    posture: 'default-on',
    tools: ['computer_verify', 'computer_wait_for'],
    features: ['expect', 'timeoutMs', 'pollMs', 'include_screenshot'],
    evidence: 'L1+L2',
    limitations: [
      'expect 谓词受驱动 verify_state 能力约束',
      'unknown/unavailable 永不算成功',
      'wait_for 超时返回最后状态且 ok:false',
    ],
    keywords: ['状态验证', '断言', '谓词验证', 'expect-verify'],
  },
  {
    id: 'verify.visual',
    title: '视觉与像素区域验证',
    family: 'feedback',
    stages: ['verify'],
    surfaces: ['feedback'],
    posture: 'config-opt-in',
    tools: [
      'computer_verify', 'computer_wait_for', 'computer_click', 'computer_double_click',
      'computer_right_click', 'computer_type', 'computer_set_value', 'computer_key',
      'computer_scroll', 'computer_drag',
    ],
    features: ['visual_expect', 'verify_region', 'pixelEffect', 'text_contains', 'text_absent', 'region_changed'],
    evidence: 'L1+L2',
    limitations: [
      '需 visualEnhance:auto；off 返回 visual_enhance_disabled 且零 spawn',
      'text_contains/text_absent 共用 observe 敏感矩形脱敏；无法确定敏感区域返回 unavailable，OCR 截断/脱敏未命中返回 unknown（fail-closed）',
      'region_changed 基线含代次/pid/window/区域/TTL，stop/resume 或跨代清理；no_baseline/region_mismatch 自动重抓，不把旧基线报为变化',
      '像素比较不可用只报 unavailable，不改动作回执；零阈值合法且要求 noise_at <= changed_at',
    ],
    keywords: ['视觉验证', '区域验证', '区域变化', 'visual-expect', 'verify-region', 'pixel-verify'],
  },
  {
    id: 'state.recovery',
    title: '状态恢复、代次与过期语义',
    family: 'state',
    stages: ['reobserve', 'stop'],
    surfaces: ['state'],
    posture: 'default-on',
    tools: [],
    features: ['ttlMs', 'supersession', 'generation', 'window_changed', 'staleKind', 'inputUnconfirmed', 'inputCleanupSuspect'],
    evidence: 'L1+L2',
    limitations: [
      '跨代/结构几何变化清快照；必须重新 observe，不能重放',
      '手势类原语缺少对应清理语义（A11）',
      '模态超时后的 UI 变化需等待后重新观察（上游 #5012）',
    ],
    keywords: ['恢复', '代次', '过期', 'stale-recovery', 'generation'],
  },
  {
    id: 'safety.boundary',
    title: '自治策略与安全边界',
    family: 'safety',
    stages: ['act', 'stop'],
    surfaces: ['state', 'safety'],
    posture: 'default-on',
    tools: [],
    features: ['autonomy', 'blockedApps', 'sensitiveApps', 'allowedApps', 'password', 'hostWindowGuard', 'inputGapMs', 'host_window_protected', 'redaction'],
    evidence: 'L1+L2',
    limitations: [
      '默认 auto 零审批；密码硬保护是唯一硬拒绝，坐标输入无法预知密码框',
      'hostWindowGuard 覆盖快照动作与 PTC show/scroll/selectText/paste；显式目标按 pid/window_id 判定；computer_hover(real=true) 仅屏幕坐标且无目标身份时不误阻断（无法判定边界）',
      'passwordScan:off 退化为启发式；observe/visual_expect/popup 共用 OCR 脱敏（popup 不返回原始 OCR 行）',
    ],
    keywords: ['安全', '策略', '密码', '宿主窗口', 'autonomy', 'guard', 'safety-boundary'],
  },
  {
    id: 'delegate.task',
    title: '子 Agent 委派',
    family: 'delegate',
    stages: ['decide', 'act'],
    surfaces: ['action'],
    posture: 'default-on',
    tools: ['computer_task'],
    features: ['goal', 'success_criteria', 'constraints', 'timeout_min', 'maxTaskCalls'],
    evidence: 'L1+L2',
    limitations: [
      '不是沙箱；子 agent 工具集受宿主能力限制',
      '子 agent 默认不能移动真实指针/申请 guarded 询问',
      'maxTaskCalls 预算；宿主无子 agent 时返回配方',
    ],
    keywords: ['任务委派', 'task-delegation', 'delegated-task', '子代理'],
  },
  {
    id: 'delegate.ptc',
    title: 'PTC 对象桥',
    family: 'delegate',
    stages: ['act', 'verify'],
    surfaces: ['action'],
    posture: 'config-opt-in',
    tools: ['computer_cua'],
    features: ['ptcBridge', 'getState', 'invoke', 'typeText', 'paste', 'selectText'],
    evidence: 'L1+L2',
    limitations: [
      'computer_cua 不在 25 工具面/catalog；仅 ptcBridge:on + PTC preset',
      'sendKeyEvent 缺口、performAction 窄子集',
      '无独立授权，复用同一策略',
    ],
    keywords: ['cua-object', 'ptc-bridge', 'run-code', 'ptc对象'],
  },
  {
    id: 'diagnostics.audit',
    title: '状态诊断与审计轨迹',
    family: 'diagnostics',
    stages: ['stop', 'reobserve'],
    surfaces: ['state', 'safety'],
    posture: 'default-on',
    tools: ['computer_do'],
    features: ['status', 'diagnostics', 'verboseReceipts', 'trajectoryFile'],
    evidence: 'L1+L2',
    limitations: [
      'status 文本较长，宿主可能截断；结构化 diagnostics 含能力面摘要',
      'trajectory 默认关闭，文本只记长度/哈希摘要；结构化字段限 ACTION_META 白名单与安全后置摘要，不含原始正文',
      '不能替代真机/模型 A/B 证据',
    ],
    keywords: ['诊断', '轨迹', 'status', 'trajectory', '审计'],
  },
]

const rawConditions = [
  {
    kind: 'condition',
    id: 'native-uia',
    title: '原生 Win32 / WinForms / WPF（标准 UIA）',
    description: '标准 UIA 树可定位控件；元素优先、坐标兜底。',
    cues: ['AX 树含按钮/编辑框/菜单项/列表', 'element token 可定位', '标准 Win32/WinForms/WPF 窗口'],
    aliases: ['win32', 'winforms', 'wpf', 'uia', '原生控件', '原生应用'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: 'screen_observe(mode:"ax")；window_id 精确选窗' },
      { capability: 'observe.bounded', role: 'primary', hint: '大树/长流程用 detail:"compact"、max_nodes、diff' },
      { capability: 'act.pointer', role: 'primary', hint: '点击家族优先 element；坐标兜底' },
      { capability: 'act.text', role: 'primary', hint: '预填字段 set_value；追加文本 type' },
      { capability: 'act.key-scroll', role: 'primary', hint: 'key/scroll 绑定快照窗口；组合键自动前台' },
      { capability: 'verify.state', role: 'primary', hint: 'computer_verify(expect=[...]) 只读断言' },
      { capability: 'safety.boundary', role: 'primary', hint: '密码框硬拒；autonomy/hostWindowGuard 默认生效' },
      { capability: 'ops.menu', role: 'fallback', hint: '精确菜单路径；nativeMenus:auto 仅经典 HMENU（默认 off）' },
      { capability: 'feedback.receipt', role: 'fallback', hint: 'unverifiable 时 expect_effect/observe_after 验证' },
      { capability: 'observe.visual', role: 'avoid', hint: '能用 element 时不要用坐标猜点' },
    ],
    docs: ['WINDOWS.md', 'TOOLS.md'],
  },
  {
    kind: 'condition',
    id: 'xaml-winui',
    title: 'XAML / WinUI 3',
    description: '文本可用 UIA ValuePattern，但组合键/菜单路径常不可达；保存类操作改点控件。',
    cues: ['WinUI3/XAML 应用（如 Win11 记事本、计算器）', 'hotkey 可能 4s 超时/AcceleratorKey 不可达', 'UIA ValuePattern 可用'],
    aliases: ['xaml', 'winui', 'winui3', 'xaml应用'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '先按 element 模式观察' },
      { capability: 'act.text', role: 'primary', hint: '指定 element 走 ValuePattern（set_value/type）' },
      { capability: 'act.pointer', role: 'primary', hint: '菜单栏项→观察弹出菜单→菜单项；保存类操作改点控件' },
      { capability: 'verify.state', role: 'primary', hint: '成功仍可能 unverifiable；用 verify/observe 复核' },
      { capability: 'act.key-scroll', role: 'conditional', hint: 'xamlKeyFallback:auto / xamlPressFallback:auto（默认 off）' },
      { capability: 'ops.menu', role: 'conditional', hint: 'invoke_menu 可能不可用；改点菜单栏项后观察' },
      { capability: 'observe.bounded', role: 'fallback', hint: '对话/菜单树用 detail/max_nodes 控制' },
      { capability: 'act.drag', role: 'avoid', hint: '不要用坐标拖拽替代菜单/ValuePattern' },
    ],
    docs: ['WINDOWS.md', 'TOOLS.md'],
  },
  {
    kind: 'condition',
    id: 'electron-webview',
    title: 'Electron / Chromium / WebView2',
    description: '内容区可能不暴露树；使用 native 截图 + element/像素，后台事件可能被静默丢弃。',
    cues: ['AX 树只有外壳或内容区稀疏', '后台事件可能 background_unavailable', 'Electron/Chromium/WebView2 应用'],
    aliases: ['electron', 'chromium', 'webview2', 'webview', 'electron应用'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: 'window_id 精确选择窗口' },
      { capability: 'observe.visual', role: 'primary', hint: 'native 截图 + element/像素点击；内容区可能无树' },
      { capability: 'act.pointer', role: 'primary', hint: 'element 优先；坐标兜底' },
      { capability: 'act.text', role: 'primary', hint: 'ValuePattern 或前台文本；注意丢字/错字' },
      { capability: 'observe.augment', role: 'conditional', hint: 'visualEnhance:auto 下 OCR 补文字（仅观察补充）' },
      { capability: 'verify.visual', role: 'conditional', hint: 'OCR 文本/区域验证；注意脱敏边界' },
      { capability: 'feedback.receipt', role: 'fallback', hint: '后台静默失败时按回执改前台/重新观察' },
      { capability: 'ops.hover', role: 'conditional', hint: '悬停/tooltip 为实验性，默认虚拟覆盖层' },
      { capability: 'ops.menu', role: 'avoid', hint: '菜单树不保证可解析，不要盲信菜单路径' },
    ],
    docs: ['WINDOWS.md', 'TOOLS.md'],
  },
  {
    kind: 'condition',
    id: 'canvas-self-drawn',
    title: 'Canvas / 游戏 / 自绘目标',
    description: '无 AX 树；native/vision 截图 + zoom + 像素坐标，点击为 best-effort。',
    cues: ['无 AX 树或树稀疏', '目标为像素/图像/自绘控件', 'Canvas/游戏/绘图应用'],
    aliases: ['canvas', '自绘', '画布', '游戏', '游戏画布'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '观察窗口与截图上下文' },
      { capability: 'observe.visual', role: 'primary', hint: 'native/vision 截图 + screen_zoom + from_zoom；zoom 宽≤500px/有损' },
      { capability: 'feedback.receipt', role: 'primary', hint: '每次动作后看回执与画面变化' },
      { capability: 'observe.augment', role: 'conditional', hint: 'OCR 仅补文本；SoM 未证明收益，默认 off' },
      { capability: 'act.pointer', role: 'conditional', hint: '无 element 时坐标点击 best-effort（A7）' },
      { capability: 'act.drag', role: 'conditional', hint: '坐标拖拽；私有引擎不支持 from_zoom' },
      { capability: 'act.key-scroll', role: 'conditional', hint: '无 UIA 时可用 key/scroll；部分应用仅前台有效' },
      { capability: 'verify.visual', role: 'conditional', hint: 'verify_region/region_changed 或 OCR 文本谓词' },
      { capability: 'verify.state', role: 'avoid', hint: '无树目标不要依赖 UIA expect 断言' },
    ],
    docs: ['WINDOWS.md', 'BACKGROUND-INPUT.md'],
  },
  {
    kind: 'condition',
    id: 'office-doc',
    title: 'Excel / Word / PowerPoint 等文档应用',
    description: '网格/画布/文档常需坐标或快捷键；存在保存、格式与拖拽特定限制。',
    cues: ['Office 文档/表格/演示', '单元格/形状/文本可能无逐项 UIA', '保存/另存为/格式/拖拽任务'],
    aliases: ['office', 'excel', 'word', 'powerpoint', 'ppt', '办公软件'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '先确认窗口/文档状态' },
      { capability: 'observe.bounded', role: 'primary', hint: '大表格/长文档用 detail/max_nodes 或范围定位' },
      { capability: 'act.text', role: 'primary', hint: 'set_value 覆盖；连续输入避免每格 observe（A14）' },
      { capability: 'act.key-scroll', role: 'primary', hint: '组合键自动前台；注意 XAML/Office 差异' },
      { capability: 'verify.state', role: 'primary', hint: '保存后核对标题/状态/存在性；OOXML 证据在 eval' },
      { capability: 'act.pointer', role: 'conditional', hint: '网格/画布坐标点击；Excel 单格/形状需 zoom/像素' },
      { capability: 'act.drag', role: 'conditional', hint: 'modifier/dwell 私有拖拽；Excel/PPT drop 仍 BLOCKED' },
      { capability: 'verify.visual', role: 'conditional', hint: '可视区域/区域变化验证（visualEnhance:auto）' },
      { capability: 'observe.augment', role: 'conditional', hint: 'OCR 辅助读文档文字；注意文档区域脱敏' },
      { capability: 'act.batch', role: 'avoid', hint: 'Office 异步保存/对话框多，默认不批处理未确认序列' },
    ],
    docs: ['WINDOWS.md', 'TRAJECTORY-ANALYSIS.md'],
  },
  {
    kind: 'condition',
    id: 'modal-surface',
    title: '模态对话框（标准 #32770 / MessageBox 与非标准模态）',
    description: 'UIA 可能为空或动作阻塞；标准模态有原生兜底，非标准模态仍可能 30s。',
    cues: ['UIA 树为空/按钮为主', '同 pid 的 #32770/MessageBox', '动作期间模态阻塞或 30s 超时'],
    aliases: ['modal', 'dialog', '对话框', '模态', 'messagebox', 'modal-dialog'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '识别 native-dialog 按钮；只读按钮' },
      { capability: 'act.pointer', role: 'primary', hint: 'element 单击（BM_CLICK 异步/未验证）；不要自动选 Yes/No' },
      { capability: 'verify.state', role: 'primary', hint: '点击后观察对话框是否关闭/结果状态' },
      { capability: 'feedback.receipt', role: 'primary', hint: '超时回执为未知：等待后重新观察，不连续重试' },
      { capability: 'state.recovery', role: 'primary', hint: '模态/结构变化后重新 observe' },
      { capability: 'observe.popup', role: 'conditional', hint: 'visualEnhance:auto 只读 list/capture；可寻址弹窗改 screen_observe(window_id)' },
      { capability: 'verify.visual', role: 'conditional', hint: 'OCR 文本/区域变化验证弹窗内容（注意脱敏边界）' },
      { capability: 'act.key-scroll', role: 'avoid', hint: 'native-dialog 不支持键盘/滚动自动选择；需普通窗口重新观察' },
    ],
    docs: ['WINDOWS.md', 'ERRORS.md'],
  },
  {
    kind: 'condition',
    id: 'multi-window-dirty',
    title: '多窗口 / 脏桌面 / 激活切换',
    description: '同 pid 多窗口或桌面已有用户窗口；用 window_id 精确选窗，切窗后重新观察。',
    cues: ['多个同 pid 或不同 pid 窗口', '桌面已有用户窗口/焦点不确定', '需要切换/确认前台'],
    aliases: ['multi-window', 'multi-app', '多窗口', '脏桌面', '切换窗口'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: 'window_id 精确匹配；不要用 window 传 window_id' },
      { capability: 'app.window', role: 'primary', hint: 'app_list/app_launch/computer_activate；优先 activate 而非 Alt+Tab' },
      { capability: 'state.recovery', role: 'primary', hint: '同 Agent 快照单例；切窗后重新 observe；代次变化清快照' },
      { capability: 'feedback.receipt', role: 'primary', hint: '切窗/动作后读结构化回执' },
      { capability: 'safety.boundary', role: 'primary', hint: 'hostWindowGuard、autonomy 策略；不碰宿主窗口' },
      { capability: 'diagnostics.audit', role: 'fallback', hint: 'status/diagnostics 查当前模式与策略' },
      { capability: 'act.key-scroll', role: 'avoid', hint: '不要反复 Alt+Tab/点任务栏切窗' },
    ],
    docs: ['WINDOWS.md', 'TOOLS.md'],
  },
  {
    kind: 'condition',
    id: 'system-shell',
    title: '系统 shell 表面、高完整性 / UAC 限制',
    description: 'shell 表面、高完整性/UAC、外部启动器；不要依赖 Win+R 或绕过安全桌面。',
    cues: ['开始菜单/任务栏/Run/CmdPal/搜索宿主等 shell 表面', 'UAC/安全桌面或高完整性进程', '外部启动器/安装器/系统设置'],
    aliases: ['shell', 'cmdpal', 'uac', 'elevated', '系统外壳', '高完整性', 'win+r'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '无目标观察跳过 shell 表面；显式 target 仍可观察' },
      { capability: 'app.window', role: 'primary', hint: '启动应用用 app_launch/开始菜单，不用 Win+R' },
      { capability: 'safety.boundary', role: 'primary', hint: 'UIPI/高完整性限制；UAC 安全桌面不可绕过' },
      { capability: 'verify.state', role: 'primary', hint: '确认目标窗口与结果状态' },
      { capability: 'control.flow', role: 'fallback', hint: '需要停止/恢复时用 computer_stop/resume' },
      { capability: 'diagnostics.audit', role: 'fallback', hint: 'status/diagnostics 查驱动能力与策略' },
      { capability: 'act.key-scroll', role: 'avoid', hint: '不要依赖 win 组合键；驱动不能可靠发送 win' },
    ],
    docs: ['WINDOWS.md', 'AUTONOMY.md'],
  },
  {
    kind: 'condition',
    id: 'multi-display',
    title: '多显示器',
    description: '多屏/跨屏窗口的枚举、坐标与 DWM 几何尚未验证；当前按主屏语义使用。',
    cues: ['窗口跨屏/副屏', '主屏外坐标、DWM/截图/缩放几何', '当前未验证'],
    aliases: ['multi-monitor', '多显示器', '多屏'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '先确认窗口枚举/坐标空间；多屏几何未验证' },
      { capability: 'observe.visual', role: 'unverified', hint: '多屏下截图/zoom/screenOrigin/DWM 未验证' },
      { capability: 'act.pointer', role: 'unverified', hint: '副屏/混合 DPI 像素落点未验证' },
      { capability: 'verify.state', role: 'fallback', hint: '用状态谓词做独立复核' },
    ],
    docs: ['WINDOWS.md', '../VERIFICATION.md'],
  },
]

const rawTaskFamilies = [
  {
    kind: 'task',
    id: 'form-entry',
    title: '表单填写与提交',
    description: '输入/选择/勾选/提交，强调读回、去重与一次提交。',
    cues: ['输入框/下拉/勾选/提交', '需要读回/一次提交确认'],
    aliases: ['form', '表单', '表单填写', '录入'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '先观察表单与快照 id' },
      { capability: 'act.text', role: 'primary', hint: '预填字段 set_value；追加文本 type；输入回读' },
      { capability: 'act.pointer', role: 'primary', hint: '勾选/提交用 element 点击' },
      { capability: 'verify.state', role: 'primary', hint: '提交后用 expect/verify 验证状态；不要重复提交' },
      { capability: 'feedback.receipt', role: 'primary', hint: 'readback/expect_effect；unverifiable 不算成功' },
      { capability: 'act.key-scroll', role: 'fallback', hint: 'Tab/Enter 可用，但不要依赖 ctrl+a' },
      { capability: 'act.batch', role: 'conditional', hint: '确定性多步表单可 batchMode:on；allow_unverified 需判断' },
      { capability: 'observe.visual', role: 'avoid', hint: '不要把表单输入降级为坐标猜测' },
    ],
    docs: ['TOOLS.md', 'DESIGN-PRINCIPLES.md'],
  },
  {
    kind: 'task',
    id: 'document-edit',
    title: '文档编辑与保存',
    description: '文本/格式/保存/另存为；注意预填字段覆盖与保存对话框。',
    cues: ['文本/文档编辑、格式、保存/另存为', '需处理预填路径、保存对话框'],
    aliases: ['document', '文档编辑', '文档', '保存', '另存为'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '观察编辑窗口/对话框' },
      { capability: 'act.text', role: 'primary', hint: 'set_value 覆盖预填字段；type 追加/无 element 焦点输入' },
      { capability: 'act.key-scroll', role: 'primary', hint: '组合键前台；XAML/Office 视目标改菜单/回退' },
      { capability: 'app.window', role: 'primary', hint: 'activate/launch 目标窗口' },
      { capability: 'verify.state', role: 'primary', hint: '保存后验证标题/内容/存在性' },
      { capability: 'feedback.receipt', role: 'primary', hint: '保存类动作看 confirmed/unverifiable 并复核' },
      { capability: 'observe.augment', role: 'conditional', hint: 'OCR 读文档文字（注意脱敏边界）' },
      { capability: 'act.batch', role: 'avoid', hint: '含保存/覆盖等不可逆步骤时不要未经确认批处理' },
    ],
    docs: ['TOOLS.md', 'WINDOWS.md'],
  },
  {
    kind: 'task',
    id: 'file-management',
    title: '文件管理与文件选择',
    description: 'Explorer/文件对话框/选择/重命名/拖拽；注意多窗口和单选用 foreground。',
    cues: ['Explorer/文件选择/打开/保存/重命名/拖拽', '同窗口多标签/多窗口'],
    aliases: ['files', 'explorer', '文件管理', '资源管理器', '文件选择'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: 'window_id 精确选窗口；Explorer 多标签注意' },
      { capability: 'app.window', role: 'primary', hint: 'app_list/computer_activate/app_launch' },
      { capability: 'act.pointer', role: 'primary', hint: '文件项单选用 foreground=true；双击/右键按场景' },
      { capability: 'act.text', role: 'primary', hint: '地址栏/文件名 set_value 覆盖' },
      { capability: 'verify.state', role: 'primary', hint: '确认选中/文件存在/对话框状态' },
      { capability: 'feedback.receipt', role: 'primary', hint: '回执确认是否真正选中/提交' },
      { capability: 'act.drag', role: 'conditional', hint: '拖拽移动文件；Explorer Ctrl+drag 已回归，私有路径有限制' },
      { capability: 'observe.popup', role: 'conditional', hint: '文件对话框若为不同窗口先 screen_observe(window_id)' },
      { capability: 'act.key-scroll', role: 'fallback', hint: '键盘导航可用但不要依赖 Alt+Tab' },
    ],
    docs: ['TOOLS.md', 'WINDOWS.md'],
  },
  {
    kind: 'task',
    id: 'canvas-visual',
    title: '视觉定位与画布操作',
    description: '图像/图标/画布/自绘目标；像素定位 + zoom + 视觉验证。',
    cues: ['目标是图像/图标/画布/自绘内容', '需要像素定位/放大/视觉验证'],
    aliases: ['visual-targeting', '视觉定位', '绘图', '图标', '画布定位'],
    routes: [
      { capability: 'observe.visual', role: 'primary', hint: 'native 截图 + screen_zoom + from_zoom' },
      { capability: 'observe.snapshot', role: 'primary', hint: '先建立快照与坐标上下文' },
      { capability: 'verify.visual', role: 'primary', hint: 'verify_region/visual_expect region_changed' },
      { capability: 'feedback.receipt', role: 'primary', hint: '动作后看回执/画面变化' },
      { capability: 'observe.augment', role: 'conditional', hint: 'OCR/SoM 需 visualEnhance:auto；SoM 不推荐' },
      { capability: 'act.pointer', role: 'conditional', hint: '坐标点击 best-effort；element 不可用时使用' },
      { capability: 'act.drag', role: 'conditional', hint: '坐标拖拽/缩放；私有引擎不支持 from_zoom' },
      { capability: 'verify.state', role: 'avoid', hint: '无 AX 树时不要依赖 UIA expect 断言' },
    ],
    docs: ['WINDOWS.md', 'ENHANCEMENTS-AB.md'],
  },
  {
    kind: 'task',
    id: 'dialog-flow',
    title: '对话框流程（确认 / 警告 / 另存为）',
    description: '动作后观察对话框是否关闭、出现新窗口或结果状态。',
    cues: ['确认/警告/另存为/配置模态流', '动作后需观察对话框是否关闭或出现新窗口'],
    aliases: ['对话框流程', '确认框', '另存为对话框', '模态流程'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '观察主窗/对话框；识别 native-dialog 按钮' },
      { capability: 'act.pointer', role: 'primary', hint: 'element 单击确认/取消/保存；不要自动选 Yes/No' },
      { capability: 'verify.state', role: 'primary', hint: '确认对话框关闭或出现预期结果' },
      { capability: 'feedback.receipt', role: 'primary', hint: '超时/未知回执先等待后重观察' },
      { capability: 'state.recovery', role: 'primary', hint: '结构/几何变化清快照，重新 observe' },
      { capability: 'observe.popup', role: 'conditional', hint: 'visualEnhance:auto 只读弹窗检查' },
      { capability: 'verify.visual', role: 'conditional', hint: 'OCR 文本/区域验证（注意脱敏边界）' },
      { capability: 'act.key-scroll', role: 'avoid', hint: '不要用快捷键猜测模态默认按钮' },
    ],
    docs: ['WINDOWS.md', 'ERRORS.md'],
  },
  {
    kind: 'task',
    id: 'multi-window-flow',
    title: '跨窗口 / 跨应用多步流程',
    description: '多窗口切换、跨应用流程；精确选窗、激活与复核。',
    cues: ['跨应用/跨窗口多步任务', '父/子窗口、委派、激活切换'],
    aliases: ['跨窗口', '窗口切换', '多窗口流程'],
    routes: [
      { capability: 'observe.snapshot', role: 'primary', hint: '每次切窗后重新 observe，使用 window_id' },
      { capability: 'app.window', role: 'primary', hint: 'activate/launch/list' },
      { capability: 'state.recovery', role: 'primary', hint: '快照单例/代次/结构变化后重新观察' },
      { capability: 'feedback.receipt', role: 'primary', hint: '动作后核对回执与状态' },
      { capability: 'safety.boundary', role: 'primary', hint: '策略/宿主窗口保护/不碰宿主窗口' },
      { capability: 'interface.dispatcher', role: 'primary', hint: 'dispatcher 下隐藏工具经 computer_do call；catalog 可按能力/应用查询' },
      { capability: 'delegate.task', role: 'conditional', hint: '多步高噪声子任务可 computer_task；非沙箱，结果需复核' },
      { capability: 'act.key-scroll', role: 'avoid', hint: '不要用 Alt+Tab 作为常规切窗方式' },
    ],
    docs: ['TOOLS.md', 'WINDOWS.md'],
  },
  {
    kind: 'task',
    id: 'clipboard-text',
    title: '剪贴板与长文本粘贴',
    description: '长文本/特殊字符/跨应用传输；write + ctrl+v 或直接输入对比。',
    cues: ['长文本/特殊字符/跨应用传输', '剪贴板读写与粘贴流'],
    aliases: ['clipboard', 'paste', '剪贴板', '长文本', '粘贴'],
    routes: [
      { capability: 'ops.clipboard', role: 'primary', hint: 'write + computer_key("ctrl+v")；read 隐私敏感' },
      { capability: 'act.key-scroll', role: 'primary', hint: '组合键自动前台；ctrl+v 粘贴' },
      { capability: 'verify.state', role: 'primary', hint: '粘贴后验证目标控件内容/状态' },
      { capability: 'feedback.receipt', role: 'primary', hint: 'readback/expect_effect 验证输入与状态' },
      { capability: 'act.text', role: 'avoid', hint: '长/特殊字符不要逐字 type 拼接，优先剪贴板' },
    ],
    docs: ['TOOLS.md', 'PTC.md'],
  },
  {
    kind: 'task',
    id: 'batch-sequence',
    title: '确定性多步序列批处理',
    description: '把已经决定的确定性动作序列压进一次调用，严格 fail-fast、每步回执。',
    cues: ['已决定的确定性多步动作序列（3+ 步）', '可接受 unverified 语义与显式快照'],
    aliases: ['batch', '批处理', '批量', '多步序列'],
    routes: [
      { capability: 'act.batch', role: 'primary', hint: 'batchMode:on + snapshot_id + steps(1–24)；dry_run 预检' },
      { capability: 'observe.snapshot', role: 'primary', hint: '先观察建立 snapshot_id' },
      { capability: 'feedback.receipt', role: 'primary', hint: 'batch 汇总每步 actionSent/effect；fail-fast 不重试' },
      { capability: 'verify.state', role: 'primary', hint: '批量后验证最终状态；不确定步骤谨慎 allow_unverified' },
      { capability: 'state.recovery', role: 'primary', hint: '快照变化/代次变化即停止；不跨代重放' },
      { capability: 'delegate.task', role: 'avoid', hint: '确定性序列不要交给子 agent 增加噪声' },
    ],
    docs: ['TOOLS.md', 'ENHANCEMENTS-AB.md'],
  },
  {
    kind: 'task',
    id: 'delegation-ptc',
    title: '委派与 PTC 对象桥',
    description: '高噪声/多步任务委派给子 agent；PTC run_code 中使用 computer_cua。',
    cues: ['高噪声/多步任务委派给子 agent', 'PTC run_code 中使用对象桥'],
    aliases: ['delegation', 'delegate', 'ptc', '委派', '子agent', '对象桥'],
    routes: [
      { capability: 'delegate.task', role: 'primary', hint: 'computer_task 一次性子 agent；主上下文只收 ok/summary/evidence' },
      { capability: 'observe.snapshot', role: 'primary', hint: '复核子 agent 结果前先观察真实状态' },
      { capability: 'feedback.receipt', role: 'primary', hint: '看结构化回执与证据' },
      { capability: 'verify.state', role: 'primary', hint: '用 verify/observe 复核子 agent 结果' },
      { capability: 'safety.boundary', role: 'primary', hint: '委派/策略/真实指针限制；子 agent 不能询问' },
      { capability: 'delegate.ptc', role: 'conditional', hint: 'ptcBridge:on + PTC preset；computer_cua 不在 catalog/25 工具' },
      { capability: 'diagnostics.audit', role: 'fallback', hint: 'status/diagnostics/trajectory 审计' },
    ],
    docs: ['PTC.md', 'AUTONOMY.md'],
  },
]

function deepFreeze(value) {
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item)
    return Object.freeze(value)
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) deepFreeze(item)
    return Object.freeze(value)
  }
  return value
}

function normalizeCapability(c) {
  return {
    ...c,
    tools: Array.isArray(c.tools) ? c.tools : [],
    features: Array.isArray(c.features) ? c.features : [],
    limitations: Array.isArray(c.limitations) ? c.limitations : [],
    keywords: Array.isArray(c.keywords) ? c.keywords : [],
  }
}

function normalizeApplication(a, kind) {
  return {
    ...a,
    kind,
    aliases: Array.isArray(a.aliases) ? a.aliases : [],
    cues: Array.isArray(a.cues) ? a.cues : [],
    routes: (Array.isArray(a.routes) ? a.routes : []).map((r) => ({
      capability: r.capability, role: r.role, hint: r.hint || '',
    })),
    docs: Array.isArray(a.docs) ? a.docs : [],
  }
}

export const CAPABILITIES = deepFreeze(rawCapabilities.map(normalizeCapability))
export const APPLICATION_CONDITIONS = deepFreeze(
  rawConditions.map((a) => normalizeApplication(a, 'condition')),
)
export const APPLICATION_TASK_FAMILIES = deepFreeze(
  rawTaskFamilies.map((a) => normalizeApplication(a, 'task')),
)
export const APPLICATIONS = deepFreeze([...APPLICATION_CONDITIONS, ...APPLICATION_TASK_FAMILIES])

const CAPABILITY_BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]))
const APPLICATION_BY_ID = new Map(APPLICATIONS.map((a) => [a.id, a]))

function normalizeQuery(value) {
  return String(value ?? '').trim().toLowerCase()
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasToken(hay, token) {
  if (/^[a-z0-9_.-]+$/.test(token)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}([^a-z0-9]|$)`).test(hay)
  }
  return hay.includes(token)
}

const EXACT_INDEX = (() => {
  const map = new Map()
  const add = (key, target) => {
    const k = normalizeQuery(key)
    if (k && !map.has(k)) map.set(k, target)
  }
  for (const app of APPLICATIONS) {
    const target = { kind: 'application', layer: app.kind, application: app }
    add(app.id, target)
    for (const alias of app.aliases) add(alias, target)
  }
  for (const cap of CAPABILITIES) {
    const target = { kind: 'capability', capability: cap }
    add(cap.id, target)
    for (const kw of cap.keywords) add(kw, target)
  }
  return map
})()

const APP_SEARCH_TEXT = new Map(APPLICATIONS.map((app) => [
  app.id,
  normalizeQuery([app.title, app.description, ...app.cues, ...app.aliases].join(' ')),
]))
const CAP_SEARCH_TEXT = new Map(CAPABILITIES.map((cap) => [
  cap.id,
  normalizeQuery([cap.title, ...cap.keywords, ...cap.features].join(' ')),
]))

export function capabilityById(id) {
  return CAPABILITY_BY_ID.get(id) || null
}

export function applicationById(id) {
  return APPLICATION_BY_ID.get(id) || null
}

/** 应用路由中正向（primary/fallback/conditional）引用到的工具，按路由顺序去重。 */
export function routeToolsOf(application) {
  if (!application) return []
  const out = []
  const positive = new Set(['primary', 'fallback', 'conditional'])
  for (const route of application.routes || []) {
    if (!positive.has(route.role)) continue
    const cap = CAPABILITY_BY_ID.get(route.capability)
    if (!cap) continue
    for (const tool of cap.tools) if (!out.includes(tool)) out.push(tool)
  }
  return out
}

/** 某能力被哪些应用（条件类/任务族）引用及角色。 */
export function applicationsForCapability(capabilityId) {
  const out = []
  for (const app of APPLICATIONS) {
    const route = (app.routes || []).find((r) => r.capability === capabilityId)
    if (route) out.push({ kind: app.kind, id: app.id, title: app.title, role: route.role })
  }
  return out
}

/**
 * 按能力/应用 ID 或别名解析查询。
 * 顺序：精确 ID/别名 → 关键词 token（全部匹配）→ 无匹配返回 null。
 * 普通工具名查询（如 click/drag/verify）不注册为能力关键词，由 catalogOf 处理。
 * @returns {{kind:'application', layer:'condition'|'task', application:object} | {kind:'capability', capability:object} | null}
 */
export function resolveSurfaceQuery(query, { exactOnly = false } = {}) {
  const q = normalizeQuery(query)
  if (!q) return null
  const exact = EXACT_INDEX.get(q)
  if (exact) return exact
  if (exactOnly) return null
  const tokens = q.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return null
  for (const app of APPLICATIONS) {
    const hay = APP_SEARCH_TEXT.get(app.id) || ''
    if (tokens.every((t) => hasToken(hay, t))) {
      return { kind: 'application', layer: app.kind, application: app }
    }
  }
  for (const cap of CAPABILITIES) {
    const hay = CAP_SEARCH_TEXT.get(cap.id) || ''
    if (tokens.every((t) => hasToken(hay, t))) {
      return { kind: 'capability', capability: cap }
    }
  }
  return null
}

/** status.diagnostics 的紧凑能力面摘要。 */
export function capabilitySummary() {
  return Object.freeze({
    version: CAPABILITY_SURFACE_VERSION,
    capabilityCount: CAPABILITIES.length,
    conditionCount: APPLICATION_CONDITIONS.length,
    taskFamilyCount: APPLICATION_TASK_FAMILIES.length,
    conditions: Object.freeze(APPLICATION_CONDITIONS.map((a) => a.id)),
    taskFamilies: Object.freeze(APPLICATION_TASK_FAMILIES.map((a) => a.id)),
  })
}
