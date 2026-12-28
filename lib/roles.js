/**
 * roles.js —— 跨平台角色语义层（单一出口）。
 *
 * 背景（PLAN-credential-guard §1-L2）：cua-driver 元素投影的 role 按**平台原生命名**
 * （macOS = AX*，Windows = UIA 原生 Button/Edit/…，实验实证），此前 guard 的密码判定、
 * observe 的 isActionable 过滤各自隐式假设 AX 命名——Windows 上凭据硬保护因此静默失效。
 * 本模块把角色语义收敛为一个跨平台出口：密码三态判定 / 可交互过滤。
 */

/** 文本输入类角色（硬拒仅限此类——"显示密码"按钮等不在此列）。 */
const TEXT_ENTRY_ROLES = new Set([
  // macOS AX
  'AXTextField', 'AXTextArea', 'AXSecureTextField', 'AXPasswordField',
  // Windows UIA
  'Edit', 'SearchBox',
])

/** 结构性密码角色（macOS AX；Windows 投影无对应标志位，靠启发式，上游 is_password 补齐前）。 */
const PASSWORD_ROLE_SET = new Set(['AXSecureTextField', 'AXPasswordField'])

const PASSWORD_WORD = /密码|password|passcode|口令|passwd/i
const MASKED_VALUE = /^[●•∗*·■‧]{3,}$/

/**
 * 密码框三态判定。
 * @param {{role?:string, label?:string, value?:string}} e - 快照元素信息
 * @returns {'hard'|'note'|null} hard=文本输入类命中（type 硬拒）；note=非输入类命中（仅注记）；null=非密码
 */
export function isPasswordCandidate({ role, label, value } = {}) {
  const r = String(role || '')
  if (PASSWORD_ROLE_SET.has(r)) return 'hard'
  const masked = isMaskedValue(value)
  const wordHit = PASSWORD_WORD.test(`${label || ''}\n${value || ''}`)
  if (!masked && !wordHit) return null
  return TEXT_ENTRY_ROLES.has(r) ? 'hard' : 'note'
}

/** 掩码值判定：去空白后全为掩码字符且长度 ≥3（密码框的值形态，与 label 无关）。 */
export function isMaskedValue(value) {
  const s = String(value || '').replace(/\s+/g, '')
  return s.length >= 3 && MASKED_VALUE.test(s)
}

/** 是否文本输入类角色（密码硬拒/TEXT_ENTRY 判定范围；供密码扫描缓存盲区检查复用）。 */
export function isTextEntryRole(role) {
  return TEXT_ENTRY_ROLES.has(String(role || ''))
}

/** 可交互角色集合：AX 原集合 ∪ Windows UIA 原生命名（含结构化密码角色）。 */
const ACTIONABLE_ROLES = new Set([
  // macOS AX（原集合 + 结构化密码角色补齐）
  'AXButton', 'AXTextField', 'AXTextArea', 'AXCheckBox', 'AXRadioButton',
  'AXComboBox', 'AXMenuButton', 'AXMenuItem', 'AXLink', 'AXTab', 'AXSlider',
  'AXPopUpButton', 'AXCell', 'AXRow', 'AXScrollBar',
  'AXSecureTextField', 'AXPasswordField',
  // Windows UIA 原生（dsv4fv 实验 GT 实证命名）
  'Button', 'Edit', 'Document', 'ComboBox', 'CheckBox', 'RadioButton', 'Hyperlink',
  'TabItem', 'MenuItem', 'Slider', 'Spinner', 'TreeItem', 'ListItem', 'SplitButton',
  'ScrollBar', 'Header', 'AppBar',
])

/** 可交互角色判定（isActionable 过滤用；无标签的纯图标按钮由此恢复编号）。 */
export function isActionableRole(role) {
  return ACTIONABLE_ROLES.has(String(role || ''))
}

/**
 * 角色规范化（跨平台/本地化别名 → 规范小写键）。
 * 用于本地 verify_state 等需要把 driver 的本地化 UIA 角色（如“按钮”）与
 * 规范英文角色（Button/button）等价比较的场景；不改变 isActionableRole 的
 * 原生命名匹配语义（避免影响 guard/密码判定行为）。
 */
const ROLE_CANON = new Map([
  ['按钮', 'button'], ['输入框', 'edit'], ['文档', 'document'], ['复选框', 'checkbox'],
  ['单选按钮', 'radiobutton'], ['组合框', 'combobox'], ['列表项', 'listitem'],
  ['菜单项', 'menuitem'], ['超链接', 'hyperlink'], ['选项卡项', 'tabitem'],
  ['树项', 'treeitem'], ['滑块', 'slider'], ['滚动条', 'scrollbar'],
  ['标题栏', 'titlebar'], ['窗格', 'pane'], ['组', 'group'], ['自定义', 'custom'],
  ['图像', 'image'], ['文本', 'text'], ['数据项', 'dataitem'], ['菜单栏', 'menubar'],
  ['工具条', 'toolbar'], ['状态栏', 'statusbar'], ['进度条', 'progressbar'],
  ['表', 'table'], ['分隔条', 'thumb'], ['旋转按钮', 'spinner'], ['选项卡', 'tab'],
])
const ROLE_DISPLAY = new Map([
  ['button', 'Button'], ['edit', 'Edit'], ['document', 'Document'], ['checkbox', 'CheckBox'],
  ['radiobutton', 'RadioButton'], ['combobox', 'ComboBox'], ['listitem', 'ListItem'],
  ['menuitem', 'MenuItem'], ['hyperlink', 'Hyperlink'], ['tabitem', 'TabItem'],
  ['treeitem', 'TreeItem'], ['slider', 'Slider'], ['scrollbar', 'ScrollBar'],
  ['titlebar', 'TitleBar'], ['pane', 'Pane'], ['group', 'Group'], ['custom', 'Custom'],
  ['image', 'Image'], ['text', 'Text'], ['dataitem', 'DataItem'], ['menubar', 'MenuBar'],
  ['toolbar', 'ToolBar'], ['statusbar', 'StatusBar'], ['progressbar', 'ProgressBar'],
  ['table', 'Table'], ['thumb', 'Thumb'], ['spinner', 'Spinner'], ['tab', 'Tab'],
])

/** 角色 → 规范小写键（中文本地化别名映射到英文规范键；未知角色返回小写）。 */
export function roleKey(role) {
  const raw = String(role || '').trim()
  if (!raw) return ''
  const lower = raw.toLowerCase()
  return ROLE_CANON.get(raw) || ROLE_CANON.get(lower) || lower
}

/** 规范角色键 → 英文显示名（未知角色保留原值）。 */
export function roleDisplay(role) {
  const key = roleKey(role)
  return ROLE_DISPLAY.get(key) || String(role || '')
}

/**
 * 快照里没有可交互 UIA 元素时才允许插件后台通道/B1–B3 分类。
 * elementCount 可能是 0（游戏/Canvas），也可能只有窗口/Pane 根元素；
 * 只要 entries 中没有 Button/Edit/MenuItem 等可交互角色，就视为“无 UIA 可操作面”。
 * 纯函数（无 I/O），由 backgroundInput.js 与 systemInput.js 共享。
 */
export function hasNoActionableUia(snap) {
  if (!snap) return false
  // 不信任 elementCount 快速路径：entries 里若仍有可交互元素，说明快照并非“无 UIA 可操作面”。
  const bar = snap.titleBarRect
  const barBottom = bar && Number(bar.h) > 0 ? Number(bar.y) + Number(bar.h) : null
  for (const entry of snap.entries?.values?.() || []) {
    if (!isActionableRole(entry?.role)) continue
    // 标题栏/系统菜单/关闭按钮属于非客户区；按 y 带排除，不能只看 caption 文本矩形。
    if (barBottom !== null && Number(entry?.y) < barBottom) continue
    return false
  }
  return true
}
