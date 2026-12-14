/**
 * tool-support.js —— PTC 工具纯映射辅助（窗口/修饰键/action schema）。
 */
import { optionUnavailable } from './protocol.js'

export const APP_LAUNCH_WAIT_MS = 5000
export const APP_LAUNCH_POLL_MS = 250

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function appNameOf(w) {
  return String(w?.app_name || w?.app || '')
}

export function boundsOf(w) {
  const b = w?.bounds
  if (b && typeof b === 'object' && Number(b.width) > 0 && Number(b.height) > 0) {
    return { x: Number(b.x), y: Number(b.y), width: Number(b.width), height: Number(b.height) }
  }
  if (Number(w?.width) > 0 && Number(w?.height) > 0) {
    return { x: Number(w.x), y: Number(w.y), width: Number(w.width), height: Number(w.height) }
  }
  return null
}

export function windowRecord(w, fallbackAppName = '') {
  const bounds = boundsOf(w)
  if (!bounds) return null
  const windowId = Number(w.window_id ?? w.windowId)
  if (!Number.isInteger(windowId) || windowId <= 0) return null
  return {
    windowId,
    appName: appNameOf(w) || fallbackAppName,
    title: String(w.title || ''),
    bounds,
    isOnScreen: w.is_on_screen !== false,
    onCurrentSpace: null,
    minimized: Boolean(w.minimized),
    zIndex: Number.isFinite(Number(w.z_index)) ? Number(w.z_index) : 0,
  }
}

export function publicWindow(record) {
  return {
    windowId: record.windowId,
    appName: record.appName,
    title: record.title,
    bounds: record.bounds,
    isOnScreen: record.isOnScreen,
    onCurrentSpace: null,
  }
}

export function mapModifiers(modifiers, method) {
  const out = []
  for (const raw of modifiers || []) {
    const key = String(raw).toLowerCase()
    const mapped = key === 'control' ? 'ctrl' : key === 'option' ? 'alt' : key
    if (mapped === 'command' || mapped === 'fn') {
      throw optionUnavailable(method, 'modifiers', `Windows 不支持 ${raw} 修饰键`, ['ctrl', 'shift', 'alt'])
    }
    if (!['ctrl', 'shift', 'alt', 'win'].includes(mapped)) {
      throw optionUnavailable(method, 'modifiers', `不支持的修饰键 ${raw}`, ['ctrl', 'shift', 'alt'])
    }
    if (!out.includes(mapped)) out.push(mapped)
  }
  return out
}

export function normalizeActionName(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** 驱动 action 名与官方 pattern 名的归一：set_value 与 ValuePattern.SetValue 等价。 */
export const ACTION_ALIASES = Object.freeze({
  invoke: 'invoke',
  invokepatterninvoke: 'invoke',
  setvalue: 'setvalue',
  valuepatternsetvalue: 'setvalue',
})

export function canonicalActionName(value) {
  const n = normalizeActionName(value)
  return ACTION_ALIASES[n] || n
}

/** 只读的 action 参数 schema；与 performAction 当前真正支持的子集保持一致。 */
export const ACTION_SCHEMAS = Object.freeze({
  invoke: {
    action: 'Invoke.Invoke',
    supported: true,
    argument: { required: false, types: [] },
  },
  setvalue: {
    action: 'ValuePattern.SetValue',
    supported: true,
    argument: { required: true, types: ['string', 'number', 'boolean'] },
  },
})

export function wantsSystemInput(params) {
  return params.useSystemInput === true
}

