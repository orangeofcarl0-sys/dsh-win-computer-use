/**
 * toolCatalog.js —— 工具元数据单一来源（纯数据，无 I/O / 无状态）。
 *
 * 由它派生：
 *  - dispatcher 的 EXPAND_GROUPS（隐藏 23 工具分组）；
 *  - guard 的 OPERATION_TOOLS（强制快照 + allowedApps 的操作工具）；
 *  - policy 的 APP_ACTION_TOOLS / LOCKED_DENY_TOOLS；
 *  - driver/normalize 的 DRIVER_ACTION_TOOLS（驱动动作名集合）。
 *
 * 新增/改名工具必须同步这里；tests/tool-catalog.test.mjs 守住覆盖与集合一致。
 */

const raw = [
  { name: 'screen_observe', domain: 'observe', snapshotRequired: false },
  { name: 'screen_zoom', domain: 'observe', group: 'observe', snapshotRequired: false },
  { name: 'computer_popup', domain: 'observe', group: 'observe', snapshotRequired: false },
  { name: 'computer_click', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_double_click', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_right_click', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_type', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_set_value', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_key', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_scroll', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_drag', domain: 'action', group: 'actions', snapshotRequired: true, guardOperation: true, policyClass: 'app' },
  { name: 'computer_batch', domain: 'action', group: 'actions', snapshotRequired: false },
  { name: 'computer_wait', domain: 'action', group: 'actions', snapshotRequired: false },
  { name: 'app_list', domain: 'apps', group: 'apps', snapshotRequired: false },
  { name: 'app_launch', domain: 'apps', group: 'apps', snapshotRequired: false, policyClass: 'launch' },
  { name: 'computer_activate', domain: 'apps', group: 'apps', snapshotRequired: false, policyClass: 'app' },
  { name: 'computer_task', domain: 'task', group: 'task', snapshotRequired: false },
  { name: 'computer_verify', domain: 'verify', group: 'verify', snapshotRequired: false },
  { name: 'computer_wait_for', domain: 'verify', group: 'verify', snapshotRequired: false },
  { name: 'computer_clipboard', domain: 'ops', group: 'ops', snapshotRequired: false, lockedDeny: true },
  { name: 'computer_menu', domain: 'ops', group: 'ops', snapshotRequired: false, policyClass: 'app' },
  { name: 'computer_hover', domain: 'ops', group: 'ops', snapshotRequired: false, policyClass: 'app' },
  { name: 'computer_stop', domain: 'ops', group: 'ops', snapshotRequired: false },
  { name: 'computer_resume', domain: 'ops', group: 'ops', snapshotRequired: false },
  { name: 'computer_do', domain: 'meta', snapshotRequired: false },
]

export const TOOL_CATALOG = Object.freeze(raw.map((entry) => Object.freeze({
  group: null,
  snapshotRequired: false,
  guardOperation: false,
  policyClass: null,
  lockedDeny: false,
  ...entry,
})))

export const TOOL_NAMES = Object.freeze(TOOL_CATALOG.map((entry) => entry.name))

const GROUP_ORDER = Object.freeze(['observe', 'actions', 'apps', 'verify', 'ops', 'task'])

function buildExpandGroups() {
  const out = {}
  for (const group of GROUP_ORDER) {
    out[group] = Object.freeze(TOOL_CATALOG.filter((entry) => entry.group === group).map((entry) => entry.name))
  }
  return Object.freeze(out)
}

export const EXPAND_GROUPS = buildExpandGroups()

export const OPERATION_TOOLS = new Set(TOOL_CATALOG.filter((entry) => entry.guardOperation).map((entry) => entry.name))
export const APP_ACTION_TOOLS = new Set(TOOL_CATALOG.filter((entry) => entry.policyClass === 'app').map((entry) => entry.name))
export const LOCKED_DENY_TOOLS = new Set(TOOL_CATALOG.filter((entry) => entry.lockedDeny).map((entry) => entry.name))

/**
 * 会产生桌面输入或窗口/剪贴板副作用、受全局输入安全锁存约束的工具。
 * 只读观察、验证、等待、应用枚举与 stop/resume 不在其中。
 */
export const INPUT_MUTATION_TOOLS = new Set([
  'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_set_value', 'computer_key', 'computer_scroll', 'computer_drag',
  'computer_batch',
  'computer_clipboard', 'computer_menu', 'computer_hover', 'app_launch', 'computer_activate', 'computer_task',
])

/** 驱动层动作名（与插件工具名不同命名空间；由 driver/normalize 使用）。 */
export const DRIVER_ACTION_TOOLS = new Set([
  'click', 'drag', 'type_text', 'set_value', 'press_key', 'hotkey', 'scroll',
  'move_cursor', 'bring_to_front', 'invoke_menu', 'start_session', 'end_session',
  'set_agent_cursor_theme',
])
