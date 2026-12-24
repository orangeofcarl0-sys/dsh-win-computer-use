/**
 * systemInput.js —— autonomy.systemInput 策略的纯分类与请求上下文。
 *
 * 分类边界（2026-12-24 拍板）：
 *  - systemInput 管理“键鼠输入/真实指针/私有或锚定系统输入”；
 *  - 窗口激活/焦点（computer_activate / show / app_launch(bring_to_front)）不在此列；
 *  - 后台 UIA Invoke/PostMessage/B0 消息与只读操作不属于系统输入；
 *  - deliveryMode=auto 的隐式 L2/L3 升级由 cuaDeliver 在升级真正发生前按需询问（见 policy.js）。
 *
 * 本模块不读全局快照、不 spawn、不网络；AsyncLocalStorage 只保存单次工具调用的
 * 授权上下文，供深层 cuaDeliver 在自动升级前复用同一策略/批准缓存。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { parseKeyChord } from './keyChord.js'
import { hasNoActionableUia } from './roles.js'

const storage = new AsyncLocalStorage()

/** 在单次工具调用的系统输入上下文中执行 fn。 */
export function runWithSystemInputContext(context, fn) {
  return storage.run(context, fn)
}

/** 当前工具调用的系统输入上下文；无上下文（直接调用驱动封装/测试）返回 null。 */
export function currentSystemInputContext() {
  return storage.getStore() || null
}

/** 可能被显式/配置前台投递影响的动作工具。 */
const FOREGROUND_TOOLS = new Set([
  'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_key', 'computer_scroll', 'computer_drag',
])

const REASON_LABELS = Object.freeze({
  explicit_foreground: '显式 foreground=true',
  delivery_foreground: 'deliveryMode=foreground',
  modifier_gesture: 'modifier 手势',
  hotkey: '组合键/快捷键',
  real_pointer: '真实指针',
  private_drag: '私有 SendInput 拖拽',
  anchored_synthetic_input: 'B1–B3 合成/锚定输入',
})

export function describeSystemInputReasons(reasons = []) {
  const list = (Array.isArray(reasons) ? reasons : []).map((r) => REASON_LABELS[r] || String(r))
  return list.join('、')
}

/**
 * 判断一次工具调用是否要求系统输入（显式请求或配置强制）。
 * 隐式 L2/L3 升级不在此处判定：它取决于 L1 的真实响应，由 cuaDeliver 升级前调用策略门禁。
 * @param {string} tool - 插件工具名
 * @param {object} args - 工具参数
 * @param {object} cfg - 归一化插件配置
 * @param {object|null} snapshot - 当前快照（用于 B1–B3 无 UIA 目标判定）
 * @returns {{required:boolean, reasons:string[]}}
 */
export function classifySystemInput(tool, args = {}, cfg = {}, snapshot = null) {
  const reasons = []
  const a = args && typeof args === 'object' ? args : {}
  const deliveryMode = cfg?.deliveryMode || 'auto'

  if (tool === 'computer_hover' && a.real === true) reasons.push('real_pointer')

  if (FOREGROUND_TOOLS.has(tool)) {
    if (a.foreground === true) reasons.push('explicit_foreground')
    if (deliveryMode === 'foreground') reasons.push('delivery_foreground')
    if (Array.isArray(a.modifier) && a.modifier.length > 0) reasons.push('modifier_gesture')
    if (tool === 'computer_key' && typeof a.key === 'string' && a.key.trim()) {
      const chord = parseKeyChord(a.key)
      if (chord.hasModifiers) reasons.push('hotkey')
    }
    // 私有 SendInput 拖拽：dwell_ms>0 或 modifier（旧驱动/显式 dragEngine=private）走私有 helper。
    if (tool === 'computer_drag' && Number(a.dwell_ms) > 0) reasons.push('private_drag')
  }

  // B1/B2/B3 是插件侧合成触控/光标锚定/窗口锚定输入；只对无 UIA 可操作面且 allowedApps 显式的单次左键生效。
  if (tool === 'computer_click' && cfg && snapshot) {
    const b1 = cfg.syntheticPointer === 'auto' || cfg.syntheticPointer === 'promote'
    const anchored = Boolean(cfg.anchoredInput) && cfg.anchoredInput !== 'off'
    const allowed = Array.isArray(cfg.allowedApps) && cfg.allowedApps.length > 0
      && Boolean(snapshot.appName) && cfg.allowedApps.includes(snapshot.appName)
    const single = Number(a.count ?? 1) === 1
    if ((b1 || anchored) && allowed && single && hasNoActionableUia(snapshot)) {
      reasons.push('anchored_synthetic_input')
    }
  }

  const unique = [...new Set(reasons)]
  return { required: unique.length > 0, reasons: unique }
}

/** 会话级系统输入批准对象（与 guarded 询问共用 userQuestions/缓存机制）。 */
export function systemInputApproval() {
  return {
    key: 'system-input',
    kind: 'system-input',
    question: '允许本会话使用系统键鼠输入吗？',
    detail: '仅本次 dsh 会话有效；不会保存。拒绝后后台 UIA/PostMessage 与只读操作仍可用，前台/系统输入路径将被拒绝。',
    approve: '允许本会话',
    reject: '拒绝',
  }
}
