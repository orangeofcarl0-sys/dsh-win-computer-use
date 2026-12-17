/**
 * observe/format.js —— 观察格式化/几何纯函数（角色缩写、安全字符串、元素坐标映射、渲染行）。
 * 从 observe.js 拆出，供 observe/render.js、observe/target.js 与 observe.js 共用。
 */
import { isActionableRole } from '../roles.js'

const ROLE_SHORT = {
  AXWindow: '窗口',
  AXButton: '按钮',
  AXTextField: '输入框',
  AXTextArea: '文本框',
  AXCheckBox: '复选框',
  AXRadioButton: '单选',
  AXComboBox: '下拉框',
  AXMenuButton: '菜单按钮',
  AXMenuItem: '菜单项',
  AXLink: '链接',
  AXTab: '标签页',
  AXSlider: '滑块',
  AXScrollBar: '滚动条',
  AXTable: '表格',
  AXCell: '单元格',
  AXRow: '行',
  AXOutline: '大纲',
  AXList: '列表',
  AXStaticText: '文本',
  AXImage: '图片',
  AXPopUpButton: '弹出按钮',
  AXGroup: '分组',
  AXToolbar: '工具栏',
  AXSheet: '面板',
  AXDialog: '对话框',
  // Windows UIA 原生命名（dsv4fv 实验 GT 实证）
  Button: '按钮',
  Edit: '输入框',
  Document: '文档',
  ComboBox: '下拉框',
  CheckBox: '复选框',
  RadioButton: '单选',
  Hyperlink: '链接',
  TabItem: '标签页',
  MenuItem: '菜单项',
  Slider: '滑块',
  Spinner: '微调框',
  TreeItem: '树项',
  Tree: '树',
  ListItem: '列表项',
  List: '列表',
  SplitButton: '拆分按钮',
  ScrollBar: '滚动条',
  Header: '表头',
  StatusBar: '状态栏',
  TitleBar: '标题栏',
  AppBar: '应用栏',
  Group: '分组',
  Text: '文本',
}

export function shortRole(role) {
  return ROLE_SHORT[role] || (role ? role.replace(/^AX/, '') : '元素')
}

/** 清洗为安全字符串：保证可无损 JSON 序列化（去孤立代理项）+ 截断。 */
export function safeStr(v, max = 120) {
  let s = String(v ?? '')
  // 孤立代理项（Safari/网页 AX 值常见）会导致 JSON 序列化失败
  s = s.replace(/[\uD800-\uDFFF]/g, '\uFFFD')
  return s.slice(0, max)
}

/**
 * 窗口在屏幕上的物理像素原点（= list_windows 的 bounds）。
 * 实测依据（2026-09-16）：同一窗口 bounds 与 get_window_state 截图尺寸逐像素相同
 * （1906×1166 == 1906×1166），即截图是窗口 bounds 的 1:1 裁剪 → 原点可直接用 bounds.x/y。
 * 拿不到 bounds 时返回 null（模型应据此认定坐标换算不可用，而不是猜）。
 */
export function screenOriginOf(target) {
  const b = target?.bounds
  if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') return null
  return { x: b.x, y: b.y, width: b.width ?? null, height: b.height ?? null }
}

/** 是否值得给编号（可交互或有关键文本）。角色判定跨平台（lib/roles.js）。 */
export function isActionable(e) {
  if (isActionableRole(e.role || '')) return true
  if (e.label || e.value) return true
  return false
}

/**
 * 输入类角色：观察时显示“当前值”。
 * 2026-11-15 t01 实证：另存为对话框的 [77] 输入框只显示标签“文件名:”，
 * 模型看不到框里仍是 s4-t01-seed.txt，点保存触发覆盖确认后一路循环。
 * 密码类一律不显示值；Document/AXTextArea 不展示正文（需要读正文用 native/zoom）。
 */
export const VALUE_ROLES = new Set([
  'Edit', 'ComboBox', 'Spinner', 'Slider',
  'AXTextField', 'AXComboBox', 'AXSlider',
])
export const SECRET_ROLES = new Set(['AXSecureTextField', 'AXPasswordField', 'PasswordBox'])
export const DOCUMENT_ROLES = /^(Document|AXTextArea|TextArea)$/i

/** Document/TextArea 角色判定（观察隐藏正文、type 回执提示共用）。 */
export function isDocumentRole(role) {
  return DOCUMENT_ROLES.test(String(role || ''))
}

/** 是否为需要 OCR 脱敏的敏感元素（密码/文档）。 */
export function isSensitiveElement(e) {
  const role = String(e?.role || '')
  return Boolean(e?.is_password) || SECRET_ROLES.has(role) || DOCUMENT_ROLES.test(role)
}

/** 密码/Document 元素的本地截图矩形（供 OCR 脱敏共用；无原点且缺 screenshot_frame 时返回 null）。 */
export function safeRectsFor(rawElements, origin) {
  const rects = []
  for (const e of rawElements || []) {
    if (!isSensitiveElement(e)) continue
    const r = localRectOf(e, origin)
    if (r && r.w > 0 && r.h > 0) rects.push(r)
  }
  return rects
}

export function insideRect(x, y, r, pad = 2) {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad
}

/** OCR 行中心命中敏感矩形则隐藏；返回保留行与隐藏计数。 */
export function redactOcrLines(lines, rawElements, origin) {
  const rects = safeRectsFor(rawElements, origin)
  if (rects.length === 0) return { lines, redacted: 0 }
  let redacted = 0
  const kept = []
  for (const l of lines) {
    const cx = l.x + l.w / 2
    const cy = l.y + l.h / 2
    if (rects.some((r) => insideRect(cx, cy, r))) {
      redacted++
      continue
    }
    kept.push(l)
  }
  return { lines: kept, redacted }
}

/** Document/TextArea 的正文不进入 label 回退，避免 value 泄露到模型可见树。 */
export function labelOfElement(e) {
  const raw = e?.label || (isDocumentRole(e?.role) ? '' : e?.value) || ''
  return String(raw)
}

/** 元素当前值（仅输入类、非密码；首行 + 48 字符上限）。 */
export function displayValue(e) {
  if (!e || e.is_password) return ''
  if (SECRET_ROLES.has(String(e.role || ''))) return ''
  if (!VALUE_ROLES.has(String(e.role || ''))) return ''
  const v = String(e.value ?? '')
  if (!v) return ''
  return safeStr(v.split(String.fromCharCode(10))[0], 48)
}

/**
 * 元素中心坐标（driver 原始 frame = 屏幕物理像素）。
 * 注意：这不是 computer_click 的输入空间；mapElementsForModel() 会减窗口原点。
 * 非法/缺失时返回 null。
 */
export function centerOf(e) {
  const f = e.frame
  if (!f) return null
  const w = f.w ?? f.width
  const h = f.h ?? f.height
  const x = f.x + w / 2
  const y = f.y + h / 2
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x: Math.round(x), y: Math.round(y) }
}

/**
 * 元素在窗口截图空间的中心（= computer_click 输入空间）。
 * 优先用 driver 的 screenshot_frame（0.53+，已经是截图空间）；
 * 否则用屏幕 frame 减窗口原点（0.23.2 兼容）。截图与 bounds 相差 1–2px 时，
 * screenshot_frame 避免比例误差。
 */
export function localCenterOf(e, origin) {
  const sf = e?.screenshot_frame
  if (sf) {
    const w = sf.w ?? sf.width
    const h = sf.h ?? sf.height
    const x = sf.x + w / 2
    const y = sf.y + h / 2
    if (Number.isFinite(x) && Number.isFinite(y)) {
      return { x: Math.round(x), y: Math.round(y) }
    }
  }
  const c = centerOf(e)
  if (!c) return null
  return {
    x: Math.round(origin ? c.x - origin.x : c.x),
    y: Math.round(origin ? c.y - origin.y : c.y),
  }
}

/**
 * 元素在窗口截图空间的矩形（用于判断拖拽起点是否落在标题栏）。
 * screenshot_frame 已是截图空间；普通 frame 是屏幕像素，必须减窗口原点。
 * 没有原点时返回 null，避免把屏幕坐标误当窗口坐标。
 */
export function localRectOf(e, origin) {
  const sf = e?.screenshot_frame
  const f = sf || e?.frame
  if (!f) return null
  if (!sf && !origin) return null
  const w = f.w ?? f.width
  const h = f.h ?? f.height
  let x = f.x
  let y = f.y
  if (!sf) {
    x -= origin.x
    y -= origin.y
  }
  if (![x, y, w, h].every((v) => Number.isFinite(v))) return null
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/**
 * 渲染一行编号元素。
 * 坐标必须用 mapElementsForModel() 的窗口截图空间（= computer_click 输入空间）；
 * 没有映射时才退回 driver 原始 frame（无 bounds 的降级路径，头部会显式警告）。
 */
export function renderLine(e, mapped) {
  const role = shortRole(e.role)
  // 与 mappedElements 同规则：首行 + 48 字符上限（PLAN-context-budget D）
  const rawLabel = labelOfElement(e)
  const NL = String.fromCharCode(10)
  const label = safeStr(rawLabel.split(NL)[0], 48) + (rawLabel.includes(NL) ? ' …' : '')
  const parts = [`[${e.element_index}] ${role}`]
  if (label) parts.push(`"${label}"`)
  // 输入框的当前值单列：label 往往是字段名（“文件名:”），值才是模型做决策所需的状态。
  const value = mapped && typeof mapped.value === 'string' ? mapped.value : displayValue(e)
  if (value && value !== label) parts.push(`值="${safeStr(value, 48)}"`)
  const c = mapped && Number.isFinite(mapped.x) && Number.isFinite(mapped.y)
    ? { x: mapped.x, y: mapped.y }
    : centerOf(e)
  if (c) parts.push(`@(${c.x},${c.y})`)
  return parts.join(' ')
}

/** 构造视觉提问（坐标系 = 截图像素 = 动作坐标）。 */
export function visionQuestion(w, h) {
  return `这是一张电脑应用窗口的截图，宽 ${w}px，高 ${h}px（坐标原点左上角，坐标为窗口本地截图像素）。
请用中文描述界面内容，并列出所有可交互元素（按钮、输入框、菜单、链接、图标等），每项格式：
[序号] 类型 "文字" @(x,y)
坐标 x,y 为该元素中心在截图中的像素位置。只输出列表，最多 30 项，不要多余解释。`
}

/** base64 → Buffer。 */
export function buf(b64) {
  return Buffer.from(String(b64 || ''), 'base64')
}

/** 权限面 → 半行中文摘要（供结果头部展示）。 */
export function accessNote(access) {
  if (!access) return ''
  const parts = []
  if (access.elevated) parts.push(`完整性=${access.integrityLevel || 'High'}`)
  if (access.uia) parts.push('UIA=可用')
  if (access.postMessage) parts.push('PostMessage=可用')
  if (!access.elevated) parts.push('非提权(管理员窗口不可观测)')
  return parts.length > 0 ? ` · 驱动权限: ${parts.join(' ')}` : ''
}

