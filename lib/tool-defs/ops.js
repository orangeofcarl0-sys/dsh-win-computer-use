/**
 * tool-defs/ops.js —— 运营组工具定义（verify/wait_for/clipboard/menu/hover/stop/resume）。
 */
import {
  verifyOnce, waitFor, clipboard as opsClipboard, menu as opsMenu,
  hover as opsHover, stop as opsStop, resume as opsResume,
} from '../ops.js'
import {
  OUT, IMAGE_FIELD, VERIFY_RESULT, VERIFY_PARAMS, RELATIVE_PARAM, renderWithImage,
} from './shared.js'

/** ── 运营组：确定性验证 / 轮询 / 剪贴板 / 菜单 / 悬停 / 强杀 ── */
export function opsToolDefs(ctx, cfg, wrap, opsState) {
  return [
  {
    name: 'computer_verify',
    description:
      '确定性验证：对目标窗口求值 1-8 条结构化谓词（AND），驱动走 UIA 判定 satisfied/unsatisfied/unknown；unknown 永不算成功（fail-closed）。' +
      '动作后用它断言状态变化（对话框已出现/按钮已选中/值=…），代替再截图猜。canvas/自绘表面改用视觉断言（按 screen_observe 的视觉断言协议，unknown 永不视为成功）。',
    parameters: { ...VERIFY_PARAMS, include_screenshot: { type: 'boolean', description: '可选：附最终窗口截图作为视觉证据（不参与判定）。' } },
    output: { ...OUT({ ...VERIFY_RESULT, image: IMAGE_FIELD.image }), render: renderWithImage },
    execute: wrap('computer_verify', (args, cfg2) => verifyOnce(ctx, args, cfg2, opsState)),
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
    execute: wrap('computer_wait_for', (args, cfg2) => waitFor(ctx, args, cfg2, opsState)),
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
      'real=true 移动真实 OS 指针（此时 x/y 为屏幕坐标），受用户活动准入约束（用户键鼠活跃时返回 USER_ACTIVE 且不移动指针）。WinForms 按钮 MouseEnter 已在 probe-ops 窄验证；工具提示/悬停菜单是否触发仍取决于应用，未验证。',
    parameters: {
      pid: { type: 'integer', description: '目标进程 pid（默认覆盖层模式需要）。' },
      window_id: { type: 'integer', description: '目标窗口 id（默认覆盖层模式需要）。' },
      x: { type: 'integer', required: true, description: '横坐标（默认=窗口本地截图像素；real=true 时=屏幕坐标）。' },
      y: { type: 'integer', required: true, description: '纵坐标。' },
      real: { type: 'boolean', description: '可选：true = 移动真实 OS 指针（scope=desktop），默认 false 仅移动覆盖层。' },
      ...RELATIVE_PARAM,
    },
    output: OUT(),
    execute: wrap('computer_hover', (args, cfg2) => opsHover(args, cfg2)),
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

