/**
 * tool-defs/actions.js —— 动作组工具定义（computer_* / app_*）。
 */
import {
  click, doubleClick, rightClick, typeText, setValue, key, scroll, drag,
  wait, listApps, launchApp, activate,
} from '../actions.js'
import {
  OUT, TARGET_PARAMS, SNAPSHOT_ID_PARAM, FOREGROUND_PARAM, FROM_ZOOM_PARAM,
  RELATIVE_PARAM, MODIFIER_PARAM, DRAG_MODIFIER_PARAM,
  POST_ACTION_PARAMS, POST_ACTION_OUTPUT_FIELDS,
} from './shared.js'
import { runBatch, BATCH_TOOLS } from '../batch.js'

/** ── 动作组：computer_* + app_* ── */
export function actionToolDefs(ctx, cfg, wrap, defsRef = () => new Map(), getAllowedParamNames = () => new Map()) {
  return [
  {
    name: 'computer_click',
    description: '点击：传入 screen_observe 输出的元素编号（element），或窗口截图像素坐标（x,y）。图内坐标来自 screen_zoom 时加 from_zoom=true，由驱动换算。modifier 用于 Ctrl+click 多选等手势（Windows 必须前台注入，插件自动升级并恢复原前台）。默认后台投递（UIA/消息）不移动真实鼠标、不抢焦点；前台投递（foreground=true、modifier、deliveryMode=foreground，或后台不可用时按 deliveryMode=auto 的自动升级）才进入真实输入面（SendInput，可能移动真实指针），并受用户活动准入约束：用户键鼠活跃/安全桌面/活动不可信时返回 USER_ACTIVE/FOREGROUND_CONTENDED 且不发送，前台恢复采用 CAS（用户已切走时绝不抢回，回执 userPreempted/foregroundBefore/After）。Explorer 文件项的单选请用 foreground=true：后台点击可能走 UIA Invoke 直接打开文件。不要无条件加 foreground=true（前台点击更慢且会移动指针）。native-dialog 快照的按钮只支持单次左键（BM_CLICK，异步/未验证）；不支持 modifier/count>1/from_zoom；不要自动选择 Yes/No。实验性 backgroundInput/syntheticPointer/anchoredInput（默认 off）可在无 UIA 目标上走插件侧消息/合成触控/光标或窗口锚定；syntheticPointer:promote 对普通 message 窗口用无 anchor 单点合成触控（系统提升为鼠标消息，应用语义未验证）；失败不自动前台，先观察。实验性 nativeButtonTrigger（默认 off）只对能唯一匹配的标准 Win32/WinForms Button 发 BM_CLICK（未验证）；明确未匹配会回退 driver，owner_disabled/超时不回退。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM, ...POST_ACTION_PARAMS, count: { type: 'integer', description: '可选：点击次数（1-3），默认 1。' }, hold_ms: { type: 'integer', description: '可选：按住时长毫秒（0-5000）；仅标准 driver click 路径，native-dialog/后台输入路径不支持。' } },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
    execute: wrap('computer_click', (args, cfg2) => click(args, cfg2)),
  },

  {
    name: 'computer_double_click',
    description: '双击：element 编号 或 x/y 坐标（后台投递，不抢焦点）；来自 screen_zoom 的坐标加 from_zoom=true；modifier 非空时自动前台注入。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM, ...POST_ACTION_PARAMS },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
    execute: wrap('computer_double_click', (args, cfg2) => doubleClick(args, cfg2)),
  },

  {
    name: 'computer_right_click',
    description: '右键点击：element 编号 或 x/y 坐标（后台投递，不抢焦点）；来自 screen_zoom 的坐标加 from_zoom=true；modifier 非空时自动前台注入。',
    parameters: { ...TARGET_PARAMS, ...SNAPSHOT_ID_PARAM, ...FOREGROUND_PARAM, ...FROM_ZOOM_PARAM, ...RELATIVE_PARAM, ...MODIFIER_PARAM, ...POST_ACTION_PARAMS },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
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
      ...POST_ACTION_PARAMS,
    },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
    execute: wrap('computer_type', (args, cfg2) => typeText(args, cfg2)),
  },

  {
    name: 'computer_set_value',
    description: '直接设值（UIA ValuePattern）：适用于可设置控件（文本框/滑块/下拉）。预填字段（如“另存为”文件名）优先用它覆盖；驱动确认写入，失败/未验证时才按完全相等回读，不是追加。Web/自绘控件可能忽略；失败改用 computer_type 或点击后输入。调用前必须先 screen_observe。',
    parameters: {
      element: { ...TARGET_PARAMS.element, required: true, description: '观察编号（必须来自最新 screen_observe）。' },
      value: { type: 'string', required: true, description: '新值。' },
      ...SNAPSHOT_ID_PARAM,
      ...POST_ACTION_PARAMS,
    },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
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
      ...POST_ACTION_PARAMS,
    },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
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
      ...POST_ACTION_PARAMS,
    },
    output: OUT({ ...POST_ACTION_OUTPUT_FIELDS }),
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
      ...POST_ACTION_PARAMS,
    },
    output: OUT({ engine: { type: 'string' }, ...POST_ACTION_OUTPUT_FIELDS }),
    execute: wrap('computer_drag', (args, cfg2) => drag(args, cfg2)),
  },

  {
    name: 'computer_batch',
    description: '可选隐藏批处理（默认关闭，需配置 batchMode:"on"）：按顺序执行 1-24 个动作步骤（仅允许 click 家族/type/set_value/key/scroll/drag/wait；不接受 observe/verify/task/stop 等）。每步走完整守卫/策略/快照/回执管线；必须显式 snapshot_id，默认 fail-fast：任一步 ok!==true、effect!==confirmed、actionSent!==true 或快照被清/替换/标记过期即停止，不重试非幂等动作。allow_unverified=true 仅额外允许 effect=unverifiable（仍需快照有效）；dry_run=true 完整校验白名单/后置参数/元素/相对坐标与拖拽选项并返回计划（零驱动调用/零快照消费）。返回逐步安全回执摘要（actionSent/effect/dispatchStatus/code/readback/post_observe/verification/pixel_verification，不含原始 expect/observed 正文）。',
    parameters: {
      snapshot_id: { type: 'string', required: true, description: '当前观察快照 id（必须与当前 Agent 快照一致）。' },
      steps: {
        type: 'array', required: true,
        description: '1-24 个顺序步骤：{tool,args}。内层工具只能是 click/double/right/type/set_value/key/scroll/drag/wait；各步自动绑定同一 snapshot_id。',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            tool: { type: 'string', required: true, enum: [...BATCH_TOOLS] },
            args: { type: 'object', required: true, additionalProperties: true },
          },
        },
      },
      dry_run: { type: 'boolean', description: '可选：只校验白名单/参数/后置选项/快照/元素编号/坐标范围并返回计划，不调用驱动、不消费快照（默认 false）。' },
      allow_unverified: { type: 'boolean', description: '可选：允许 ok:true + effect:unverifiable + actionSent:true 且快照仍有效时继续（默认 false 严格只允许 confirmed）。' },
    },
    output: OUT({
      batch: {
        description: '批次状态与逐步安全回执摘要；steps[].readback/post_observe/verification/pixel_verification 只含状态/长度/计数/像素统计，不含原始正文、expect 或 observed。',
        oneOf: [
          {
            type: 'object',
            additionalProperties: true,
            properties: {
              snapshotId: { type: 'string' },
              dryRun: { type: 'boolean' },
              allowUnverified: { type: 'boolean' },
              disabled: { type: 'boolean' },
              invalid: { type: 'boolean' },
              steps: {
                type: 'array',
                description: '逐步结果或 dry-run 计划项；执行结果含 index/tool/ok/effect/actionSent/dispatchStatus/retry/code 与安全后置摘要。',
                items: { type: 'object', additionalProperties: true },
              },
              planned: {
                type: 'array',
                description: 'dry-run 计划项（index/tool），无驱动副作用。',
                items: { type: 'object', additionalProperties: true },
              },
              completed: { type: 'integer' },
              failed: { type: 'integer' },
              stoppedAt: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
              total: { type: 'integer' },
              allDone: { type: 'boolean' },
              reason: { type: 'string' },
            },
          },
          { type: 'null' },
        ],
      },
    }),
    execute: wrap('computer_batch', (args, cfg2, exec) => runBatch(args, cfg2, exec, defsRef, getAllowedParamNames)),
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
        description: '应用 bundle id（如 com.apple.Notes）或 AUMID。与 name/launch_path 可同时提供。',
      },
      launch_path: {
        type: 'string',
        description: '可选：应用可执行文件完整路径/启动命令（来自 list_apps 的 launch_path）。用于按路径启动，并让 blockedApps/allowedApps 的 path: 项能匹配。',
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
    execute: wrap('app_launch', (args, cfg2) => launchApp(args, cfg2)),
  },

  {
    name: 'computer_activate',
    description: '激活已存在的窗口到前台：按 window_id（可带 pid）调用驱动 bring_to_front。只接受 window_id/pid；它本身就是前台，不需要 foreground。'
      + '用于脏桌面/多窗口切换，避免点任务栏或反复 Alt+Tab。不会启动/关闭应用，也不会恢复原前台；'
      + 'window_id 来自 screen_observe 或 app_list。需要操作窗口内容时，激活后仍要先 screen_observe 取快照。真实前台切换默认受用户活动准入约束：用户键鼠活跃/安全桌面时返回 USER_ACTIVE 且不抢焦点。',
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

