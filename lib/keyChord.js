/**
 * keyChord.js —— 按键/组合键共享解析（actions.js、policy/systemInput 与 PTC 共用）。
 *
 * 只做解析与无歧义归一，不发送输入：
 *  - 组合键按 '+' 拆分，修饰键大小写不敏感并统一别名（command→cmd、control→ctrl、option→alt）；
 *  - win/super/meta 单独标记（actions.js 继续 fail-closed，避免静默只发 win）；
 *  - 键名规范化只做无歧义别名；Windows 上 delete/del 是前向删除，绝不映射为 backspace。
 */

export const CHORD_MODIFIERS = Object.freeze(new Set([
  'cmd', 'command', 'ctrl', 'control', 'option', 'alt', 'shift', 'fn', 'win', 'super', 'meta',
]))

const MODIFIER_ALIASES = Object.freeze({
  command: 'cmd',
  control: 'ctrl',
  option: 'alt',
})

/** 无歧义的键名别名（小写、去空白后查表）；未列出的名称保持原样交给驱动校验。 */
const KEY_ALIASES = Object.freeze({
  return: 'return',
  enter: 'return',
  esc: 'escape',
  escape: 'escape',
  space: 'space',
  spacebar: 'space',
  tab: 'tab',
  backspace: 'backspace',
  back: 'backspace',
  delete: 'delete',
  del: 'delete',
  insert: 'insert',
  ins: 'insert',
  home: 'home',
  end: 'end',
  pageup: 'pageup',
  page_up: 'pageup',
  pgup: 'pageup',
  pagedown: 'pagedown',
  page_down: 'pagedown',
  pgdn: 'pagedown',
  up: 'up',
  arrowup: 'up',
  up_arrow: 'up',
  down: 'down',
  arrowdown: 'down',
  down_arrow: 'down',
  left: 'left',
  arrowleft: 'left',
  left_arrow: 'left',
  right: 'right',
  arrowright: 'right',
  right_arrow: 'right',
})

/** 把单个键名归一为共享别名；未知名称原样返回（空串返回空串）。 */
export function normalizeKeyName(raw) {
  const key = String(raw ?? '').trim().toLowerCase()
  if (!key) return ''
  return KEY_ALIASES[key] || key
}

/**
 * 驱动实际接受的非字母/数字键（cua-driver 0.52.13 `describe press_key`/`hotkey` 词汇表：
 * return/tab/escape/方向/space/delete/home/end/pageup/pagedown/f1-f12；backspace/insert
 * 用于编辑类回退并已由 backgroundInput 支持）。numpad 别名未在驱动词汇表确认，不擅自映射。
 */
const SPECIAL_KEYS = Object.freeze(new Set([
  'return', 'tab', 'escape', 'space', 'delete', 'backspace', 'insert',
  'home', 'end', 'pageup', 'pagedown', 'up', 'down', 'left', 'right',
]))

/** 键名是否在已知驱动词汇表内（先归一别名）。 */
export function isSupportedKeyName(raw) {
  const key = normalizeKeyName(raw)
  if (!key) return false
  if (/^[a-z0-9]$/.test(key)) return true
  if (/^f([1-9]|1[0-2])$/.test(key)) return true
  return SPECIAL_KEYS.has(key)
}

/**
 * 解析 "ctrl+shift+s" / "return" 之类的按键表达。
 * @returns {{original:string, parts:string[], modifiers:string[], keyName:string, keyNormalized:string, hasModifiers:boolean, winRequested:boolean}}
 */
export function parseKeyChord(raw) {
  const original = String(raw ?? '')
  const parts = original.toLowerCase().split('+').map((s) => s.trim()).filter(Boolean)
  const modifiers = []
  let keyName = ''
  for (const part of parts) {
    if (CHORD_MODIFIERS.has(part)) {
      const mapped = MODIFIER_ALIASES[part] || part
      if (!modifiers.includes(mapped)) modifiers.push(mapped)
    } else if (!keyName) {
      keyName = part
    }
  }
  return {
    original,
    parts,
    modifiers,
    keyName,
    keyNormalized: normalizeKeyName(keyName),
    hasModifiers: modifiers.length > 0,
    winRequested: modifiers.some((m) => m === 'win' || m === 'super' || m === 'meta'),
  }
}
