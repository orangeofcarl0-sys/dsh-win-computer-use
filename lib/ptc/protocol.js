/**
 * protocol.js —— PTC 桥接的协议校验与稳定错误。
 *
 * 这层只做三件事：
 *   1. 校验官方风格的 { method, params }，拒绝未知键/越界值；
 *   2. 把内层工具的中文回执映射成稳定错误码；
 *   3. 维护能力矩阵：core（已实现）/ probe（只读 UIA 探针后决定）/
 *      diagnostic（本轮明确不做，返回结构化诊断）。
 *
 * 不 import 宿主包，不读驱动；tool.js 负责真正的执行。
 */

/** 应用句柄：pid:<number>，由 getApp 合成。 */
export const APP_HANDLE_PREFIX = 'pid:'

/** 官方 raw 方法名（含本轮不支持的方法，便于返回结构化诊断）。 */
export const METHOD_NAMES = Object.freeze([
  'getCapabilities', 'listApps', 'findApps', 'getApp', 'launchApp',
  'listWindows', 'getState', 'activate',
  'listActions', 'getActionSchema', 'invoke', 'setValue', 'typeText', 'pressKey', 'mouseMove',
  'click', 'drag', 'screenshot',
  'show', 'scroll', 'selectText', 'performAction', 'paste', 'sendKeyEvent',
])

/** 本轮已实现、可宣告的方法。 */
export const CORE_METHODS = Object.freeze([
  'getCapabilities', 'listApps', 'findApps', 'getApp', 'launchApp',
  'listWindows', 'getState', 'activate',
  'listActions', 'getActionSchema', 'invoke', 'setValue', 'typeText', 'pressKey', 'mouseMove',
  'click', 'drag', 'screenshot', 'show', 'scroll', 'selectText', 'performAction', 'paste',
])

/**
 * 能力矩阵。status:
 *   core       = 本轮可用；
 *   probe      = 等待 evals/probe-uia-patterns 的只读结果，本轮返回诊断；
 *   diagnostic = 本轮没有忠实路径，返回诊断与替代建议。
 */
export const METHOD_SUPPORT = Object.freeze({
  getCapabilities: { status: 'core' },
  listApps: { status: 'core' },
  findApps: { status: 'core' },
  getApp: { status: 'core' },
  launchApp: {
    status: 'core',
    reason: '显式启动/重启用应用；同时传 name 与 bundle_id，确保 autonomy 名单仍能按应用名拦截。',
  },
  listWindows: { status: 'core' },
  getState: { status: 'core' },
  activate: { status: 'core' },
  listActions: { status: 'core' },
  getActionSchema: {
    status: 'core',
    reason: '静态 schema：Invoke.Invoke 无参数；ValuePattern.SetValue 接受 string/number/boolean。其他 action 返回诊断。',
  },
  invoke: { status: 'core' },
  setValue: { status: 'core' },
  typeText: { status: 'core' },
  pressKey: { status: 'core' },
  mouseMove: { status: 'core' },
  click: { status: 'core' },
  drag: { status: 'core' },
  screenshot: { status: 'core' },
  show: {
    status: 'core',
    reason: 'Win32 SW_SHOWNOACTIVATE 非激活恢复；少数应用可能自行激活，结果如实报告 foregroundChanged。',
  },
  scroll: {
    status: 'core',
    reason: 'UIA ScrollPattern 点滚动；目标点没有可滚 pattern 时返回 CAPABILITY_UNAVAILABLE 与替代路径。',
  },
  performAction: {
    status: 'core',
    reason: '仅支持 Invoke 与 ValuePattern.SetValue；Expand/Collapse/SelectionItem/Toggle/Focus 返回诊断。',
    alternatives: ['invoke()', 'setValue()', 'click()'],
  },
  selectText: {
    status: 'core',
    reason: 'UIA TextPattern：在目标元素文档内查找文本并 Select；无 TextPattern/找不到文本时返回诊断，不回退坐标拖选。',
    alternatives: ['setValue()', 'click() + pressKey("ctrl+a")'],
  },
  paste: {
    status: 'core',
    reason: 'text-only：先授权目标应用，再写系统剪贴板并发送 Ctrl+V；不恢复旧剪贴板，回执会明确 clipboardOverwritten。html 不支持。',
    alternatives: ['typeText()', 'computer_do({action:"call",tool:"computer_clipboard"})'],
  },
  sendKeyEvent: {
    status: 'probe',
    reason: '需要单次 key-down/key-up；现有 computer_key 成对发送，不能拆成半事件。',
    alternatives: ['pressKey()'],
  },
})

/** 稳定错误：message 带 CODE 前缀，details 保留机器可读字段。 */
export class PtcError extends Error {
  constructor(code, message, details = undefined) {
    super(`${code}: ${message}`)
    this.name = 'PtcError'
    this.code = code
    this.details = details
  }
}

function fail(message, details = undefined) {
  throw new PtcError('INVALID_ARGUMENT', message, details)
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function checkKeys(params, allowed, method) {
  const unknown = Object.keys(params).filter((k) => !allowed.includes(k))
  if (unknown.length) {
    fail(`${method} 不接受参数 ${unknown.join(', ')}；允许：${allowed.join(', ') || '无'}`, { method, unknown })
  }
}

function reqString(params, key, method, { min = 1 } = {}) {
  const v = params[key]
  if (typeof v !== 'string' || v.length < min) fail(`${method}.${key} 需要非空字符串`, { method, key })
  return v
}

function optString(params, key, method) {
  if (params[key] === undefined) return undefined
  if (typeof params[key] !== 'string') fail(`${method}.${key} 需要字符串`, { method, key })
  return params[key]
}

function reqInt(params, key, method, { min = 1, max = 2 ** 31 - 1 } = {}) {
  const v = params[key]
  if (!Number.isInteger(v) || v < min || v > max) fail(`${method}.${key} 需要 ${min}..${max} 的整数`, { method, key })
  return v
}

function optInt(params, key, method, opts) {
  if (params[key] === undefined) return undefined
  return reqInt(params, key, method, opts)
}

function optNumber(params, key, method, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (params[key] === undefined) return undefined
  const v = params[key]
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    fail(`${method}.${key} 需要 ${min}..${max} 的数字`, { method, key })
  }
  return v
}

function optBool(params, key, method) {
  if (params[key] === undefined) return undefined
  if (typeof params[key] !== 'boolean') fail(`${method}.${key} 需要布尔值`, { method, key })
  return params[key]
}

function optEnum(params, key, method, values) {
  if (params[key] === undefined) return undefined
  if (!values.includes(params[key])) fail(`${method}.${key} 只接受 ${values.join('/')}`, { method, key })
  return params[key]
}

/** 解析 pid:<n>。 */
export function parseAppHandle(value, method = 'appHandle') {
  if (typeof value !== 'string' || !value.startsWith(APP_HANDLE_PREFIX)) {
    throw new PtcError('APP_ACCESS_REQUIRED', `${method} 需要 appHandle（pid:<pid>）；请先 getApp(selector)`, { appHandle: value })
  }
  const pid = Number(value.slice(APP_HANDLE_PREFIX.length))
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new PtcError('APP_ACCESS_REQUIRED', `${method} 的 appHandle 不是有效的 pid:<pid>`, { appHandle: value })
  }
  return pid
}

export function makeAppHandle(pid) {
  const n = Number(pid)
  if (!Number.isInteger(n) || n <= 0) throw new PtcError('APP_NOT_FOUND', '无法为无效 pid 生成 appHandle', { pid })
  return `${APP_HANDLE_PREFIX}${n}`
}

/**
 * 元素 ID：<snapshotId>:<index>。snapshotId 用最后一个冒号切分，
 * 允许驱动未来的 snapshot id 带冒号。
 */
export function parseElementId(value, method = 'elementId') {
  if (typeof value !== 'string' || !value.includes(':')) {
    throw new PtcError('INVALID_ARGUMENT', `${method}.elementId 必须是 "<snapshotId>:<index>"`, { elementId: value })
  }
  const at = value.lastIndexOf(':')
  const snapshotId = value.slice(0, at)
  const index = Number(value.slice(at + 1))
  if (!snapshotId || !Number.isInteger(index) || index < 0) {
    throw new PtcError('INVALID_ARGUMENT', `${method}.elementId 格式无效`, { elementId: value })
  }
  return { snapshotId, index }
}

export function makeElementId(snapshotId, index) {
  if (typeof snapshotId !== 'string' || !snapshotId) {
    throw new PtcError('STALE_SNAPSHOT', '当前没有可用的快照 id；请先 getAccessibilityTree()', { snapshotId })
  }
  return `${snapshotId}:${Number(index)}`
}

function requireSnapshotMatch(params, method) {
  if (params.snapshotId === undefined || params.elementId === undefined) return
  const parsed = parseElementId(params.elementId, method)
  if (parsed.snapshotId !== String(params.snapshotId)) {
    throw new PtcError('STALE_SNAPSHOT', `${method} 的 elementId 不属于 snapshotId=${params.snapshotId}`, {
      method, snapshotId: params.snapshotId, elementId: params.elementId,
    })
  }
}

function checkTarget(params, method, { requireElement = false } = {}) {
  const hasElement = params.elementId !== undefined
  const hasPoint = params.x !== undefined || params.y !== undefined
  if (hasElement && hasPoint) fail(`${method} 不能同时给 elementId 与 x/y`, { method })
  if (requireElement && !hasElement) fail(`${method} 需要 elementId`, { method })
  if (!hasElement && (params.x === undefined || params.y === undefined)) {
    fail(`${method} 需要 elementId 或同时给 x/y`, { method })
  }
  if (hasElement) {
    parseElementId(params.elementId, method)
    if (params.snapshotId === undefined) fail(`${method} 使用 elementId 时必须同时给 snapshotId`, { method })
    requireSnapshotMatch(params, method)
  }
}

/**
 * 官方风格 normalized 别名校验：
 *  - normalized:true 等价于插件内部 relative:true（0–999 窗口千分比）；
 *  - normalized:false / 省略 = 像素坐标；
 *  - normalized 与 relative:true 同时出现、或与 elementId 混用 → INVALID_ARGUMENT；
 *  - normalized:true 坐标必须是 0–999 整数（拖拽为四个坐标）。
 */
function checkNormalized(params, method, coordKeys) {
  if (params.normalized === undefined) return
  if (typeof params.normalized !== 'boolean') fail(`${method}.normalized 需要布尔值`, { method, key: 'normalized' })
  if (params.relative === true) {
    fail(`${method}.normalized 与 relative:true 互斥，请二选一`, { method, key: 'normalized' })
  }
  if (params.elementId !== undefined) {
    fail(`${method}.normalized 只能与坐标一起使用，不能与 elementId 混用`, { method, key: 'normalized' })
  }
  if (params.normalized === true) {
    for (const key of coordKeys) {
      const value = params[key]
      if (value === undefined) continue
      if (!Number.isInteger(value) || value < 0 || value > 999) {
        fail(`${method}.${key} 在 normalized:true 时必须是 0–999 的整数`, { method, key })
      }
    }
  }
}

const VALIDATORS = Object.freeze({
  getCapabilities: (params, method) => {
      checkKeys(params, [], method)
  },
  listApps: (params, method) => {
      checkKeys(params, [], method)
  },
  findApps: (params, method) => {
      checkKeys(params, ['query'], method)
      reqString(params, 'query', method)
  },
  getApp: (params, method) => {
      checkKeys(params, ['selector'], method)
      reqString(params, 'selector', method)
  },
  launchApp: (params, method) => {
      checkKeys(params, ['appHandle', 'name', 'bundleId', 'launchPath', 'bringToFront', 'createsNewInstance'], method)
      if (params.appHandle !== undefined) parseAppHandle(params.appHandle, method)
      optString(params, 'name', method)
      optString(params, 'bundleId', method)
      optString(params, 'launchPath', method)
      optBool(params, 'bringToFront', method)
      optBool(params, 'createsNewInstance', method)
      if (params.appHandle === undefined && params.name === undefined
        && params.bundleId === undefined && params.launchPath === undefined) {
        fail('launchApp 需要 appHandle/name/bundleId/launchPath 中至少一个', { method })
      }
  },
  listWindows: (params, method) => {
      checkKeys(params, ['appHandle'], method)
      parseAppHandle(params.appHandle, method)
  },
  getState: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'maxElements', 'maxDepth', 'includeMenus', 'details', 'showDiff', 'disableDiffing'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      optInt(params, 'maxElements', method, { min: 1, max: 10000 })
      optInt(params, 'maxDepth', method, { min: 1, max: 100 })
      optBool(params, 'includeMenus', method)
      optBool(params, 'details', method)
      optBool(params, 'showDiff', method)
      optBool(params, 'disableDiffing', method)
  },
  activate: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
  },
  listActions: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'snapshotId', method)
      reqString(params, 'elementId', method)
      requireSnapshotMatch(params, method)
  },
  getActionSchema: (params, method) => {
      checkKeys(params, ['action', 'appHandle', 'windowId', 'snapshotId', 'elementId'], method)
      reqString(params, 'action', method)
      if (params.appHandle !== undefined) parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      optString(params, 'snapshotId', method)
      optString(params, 'elementId', method)
      if (params.elementId !== undefined) {
        if (params.snapshotId === undefined) fail('getActionSchema 使用 elementId 时必须同时给 snapshotId', { method })
        requireSnapshotMatch(params, method)
      }
  },
  invoke: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'snapshotId', method)
      reqString(params, 'elementId', method)
      requireSnapshotMatch(params, method)
  },
  setValue: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId', 'value'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'snapshotId', method)
      reqString(params, 'elementId', method)
      requireSnapshotMatch(params, method)
      if (!['string', 'number', 'boolean'].includes(typeof params.value)) {
        fail('setValue.value 只接受字符串/数字/布尔值', { method })
      }
  },
  typeText: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'text', 'useSystemInput'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      if (typeof params.text !== 'string') fail('typeText.text 需要字符串', { method })
      optBool(params, 'useSystemInput', method)
  },
  pressKey: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'key', 'modifiers', 'useSystemInput'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'key', method)
      optBool(params, 'useSystemInput', method)
      if (params.modifiers !== undefined) {
        if (!Array.isArray(params.modifiers) || params.modifiers.some((m) => typeof m !== 'string')) {
          fail('pressKey.modifiers 需要字符串数组', { method })
        }
      }
  },
  mouseMove: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId', 'x', 'y', 'relative',
        'normalized', 'moveBy', 'useSystemPointer', 'useSystemInput'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      optString(params, 'snapshotId', method)
      optString(params, 'elementId', method)
      optNumber(params, 'x', method)
      optNumber(params, 'y', method)
      optBool(params, 'relative', method)
      optBool(params, 'normalized', method)
      optBool(params, 'moveBy', method)
      optBool(params, 'useSystemPointer', method)
      optBool(params, 'useSystemInput', method)
      checkNormalized(params, method, ['x', 'y'])
      checkTarget(params, method)
  },
  click: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId', 'x', 'y',
        'mouseButton', 'clickCount', 'modifiers', 'holdMs', 'relative', 'normalized', 'useSystemInput'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      optString(params, 'snapshotId', method)
      optString(params, 'elementId', method)
      optNumber(params, 'x', method)
      optNumber(params, 'y', method)
      optEnum(params, 'mouseButton', method, ['left', 'right', 'middle'])
      optInt(params, 'clickCount', method, { min: 1, max: 2 })
      optInt(params, 'holdMs', method, { min: 0, max: 5000 })
      optBool(params, 'relative', method)
      optBool(params, 'normalized', method)
      optBool(params, 'useSystemInput', method)
      if (params.modifiers !== undefined) {
        if (!Array.isArray(params.modifiers) || params.modifiers.some((m) => typeof m !== 'string')) {
          fail('click.modifiers 需要字符串数组', { method })
        }
      }
      checkNormalized(params, method, ['x', 'y'])
      checkTarget(params, method)
  },
  drag: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'fromX', 'fromY', 'toX', 'toY',
        'mouseButton', 'modifiers', 'relative', 'normalized', 'useSystemInput'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      optString(params, 'snapshotId', method)
      for (const k of ['fromX', 'fromY', 'toX', 'toY']) optNumber(params, k, method)
      optEnum(params, 'mouseButton', method, ['left', 'right', 'middle'])
      optBool(params, 'relative', method)
      optBool(params, 'normalized', method)
      optBool(params, 'useSystemInput', method)
      if (params.modifiers !== undefined) {
        if (!Array.isArray(params.modifiers) || params.modifiers.some((m) => typeof m !== 'string')) {
          fail('drag.modifiers 需要字符串数组', { method })
        }
      }
      if (['fromX', 'fromY', 'toX', 'toY'].some((k) => params[k] === undefined)) {
        fail('drag 需要 fromX/fromY/toX/toY', { method })
      }
      checkNormalized(params, method, ['fromX', 'fromY', 'toX', 'toY'])
  },
  screenshot: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId'], method)
      parseAppHandle(params.appHandle, method)
      reqInt(params, 'windowId', method)
  },
  show: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
  },
  scroll: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'x', 'y',
        'deltaLinesX', 'deltaLinesY', 'relative', 'normalized'], method)
      parseAppHandle(params.appHandle, method)
      reqInt(params, 'windowId', method)
      optString(params, 'snapshotId', method)
      if (params.x === undefined || params.y === undefined) {
        fail('scroll 需要 x/y 坐标', { method })
      }
      optNumber(params, 'x', method)
      optNumber(params, 'y', method)
      optBool(params, 'relative', method)
      optBool(params, 'normalized', method)
      checkNormalized(params, method, ['x', 'y'])
      if (params.deltaLinesX === undefined && params.deltaLinesY === undefined) {
        fail('scroll 需要 deltaLinesX 或 deltaLinesY', { method })
      }
      for (const k of ['deltaLinesX', 'deltaLinesY']) {
        if (params[k] !== undefined && (!Number.isInteger(params[k]) || params[k] < -10 || params[k] > 10)) {
          fail(`scroll.${k} 需要 -10..10 的整数`, { method, key: k })
        }
      }
  },
  selectText: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId', 'text',
        'prefix', 'suffix', 'selectionType'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'snapshotId', method)
      reqString(params, 'elementId', method)
      requireSnapshotMatch(params, method)
      reqString(params, 'text', method)
      optString(params, 'prefix', method)
      optString(params, 'suffix', method)
      optEnum(params, 'selectionType', method, ['text', 'cursor_before', 'cursor_after'])
  },
  performAction: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'snapshotId', 'elementId', 'action', 'argument'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'snapshotId', method)
      reqString(params, 'elementId', method)
      requireSnapshotMatch(params, method)
      reqString(params, 'action', method)
  },
  paste: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'text', 'format'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      if (typeof params.text !== 'string') fail('paste.text 需要字符串', { method })
      optEnum(params, 'format', method, ['text', 'html'])
  },
  sendKeyEvent: (params, method) => {
      checkKeys(params, ['appHandle', 'windowId', 'key', 'direction'], method)
      parseAppHandle(params.appHandle, method)
      optInt(params, 'windowId', method)
      reqString(params, 'key', method)
      optEnum(params, 'direction', method, ['down', 'up'])
  },
})

/** 方法级参数白名单与校验。返回不受支持的方法名（由 tool 层给诊断）。 */
export function validateRequest(method, params = {}) {
  if (typeof method !== 'string' || !METHOD_NAMES.includes(method)) {
    throw new PtcError('CAPABILITY_UNAVAILABLE', `未知方法 "${String(method)}"`, {
      method, available: CORE_METHODS,
    })
  }
  if (!isPlainObject(params)) fail(`${method}.params 需要对象`, { method })

  const validator = VALIDATORS[method]
  if (validator) validator(params, method)
  return method
}

/** 生成 CAPABILITY_UNAVAILABLE。 */
export function capabilityUnavailable(method, extra = undefined) {
  const support = METHOD_SUPPORT[method] || { status: 'diagnostic', reason: '本轮没有实现', alternatives: [] }
  const details = {
    method,
    status: support.status,
    reason: support.reason || '本轮没有实现',
    alternatives: support.alternatives || [],
    ...(support.status === 'probe'
      ? { probe: 'evals/probe-uia-patterns.mjs', probeMethod: '只读 UIA pattern 探针，不注入输入' }
      : {}),
    ...(extra && typeof extra === 'object' ? extra : {}),
  }
  const alt = details.alternatives.length ? `；替代：${details.alternatives.join(' / ')}` : ''
  return new PtcError('CAPABILITY_UNAVAILABLE', `${method} 当前不可用：${details.reason}${alt}`, details)
}

export function optionUnavailable(method, option, reason, alternatives = []) {
  return new PtcError('CAPABILITY_OPTION_UNAVAILABLE',
    `${method}.${option} 当前不可用：${reason}${alternatives.length ? `；替代：${alternatives.join(' / ')}` : ''}`,
    { method, option, reason, alternatives })
}

const META_CODE_TO_PTC = Object.freeze({
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  POLICY_DENIED: 'POLICY_DENIED',
  policy_system_input_denied: 'POLICY_DENIED',
  policy_subagent_system_input: 'POLICY_DENIED',
  OPERATION_LOCKED: 'OPERATION_LOCKED',
  INPUT_CLEANUP_SUSPECT: 'INPUT_CLEANUP_SUSPECT',
  OPERATION_TIMEOUT: 'OPERATION_TIMEOUT',
  DELIVERY_FAILED: 'DELIVERY_FAILED',
  UIPI_BLOCKED: 'DELIVERY_FAILED',
  CLICK_HOLD_UNAVAILABLE: 'CAPABILITY_OPTION_UNAVAILABLE',
  SYSTEM_INPUT_ACTIVATION_FAILED: 'SYSTEM_INPUT_ACTIVATION_FAILED',
  system_input_activation_failed: 'SYSTEM_INPUT_ACTIVATION_FAILED',
  USER_ACTIVE: 'USER_ACTIVE',
  FOREGROUND_CONTENDED: 'FOREGROUND_CONTENDED',
  SECURE_DESKTOP: 'SECURE_DESKTOP',
  ACTIVITY_UNAVAILABLE: 'ACTIVITY_UNAVAILABLE',
  ACTIVITY_IDLE_UNKNOWN: 'ACTIVITY_UNAVAILABLE',
  FOREGROUND_PREEMPTED: 'FOREGROUND_PREEMPTED',
  USER_PREEMPTED: 'USER_PREEMPTED',
  INPUT_LEASE_BUSY: 'INPUT_LEASE_BUSY',
  INPUT_LEASE_ABORTED: 'OPERATION_LOCKED',
  background_input_window_changed_externally: 'USER_PREEMPTED',
  background_input_user_active: 'USER_ACTIVE',
  background_input_activity_unavailable: 'ACTIVITY_UNAVAILABLE',
})

/** 内层回执 → 稳定 PtcError。meta 来自 ACTION_META（actionSent/retry/effect 等）。 */
export function receiptToPtcError(text, meta = undefined) {
  const raw = String(text || '').trim()
  const body = raw.replace(/^✗\s*/, '')
  const details = { receipt: body.slice(0, 800) }
  if (meta && typeof meta === 'object') {
    for (const key of ['actionSent', 'dispatchStatus', 'retry', 'effect', 'delivery', 'suspectedNoop', 'foregroundChanged', 'code',
      'userPreempted', 'foregroundPreempted', 'foregroundBefore', 'foregroundAfter', 'realPointerMoved', 'userActive']) {
      if (meta[key] !== undefined) details[key] = meta[key]
    }
    const mapped = META_CODE_TO_PTC[String(meta.code || '')]
    if (mapped) {
      if (mapped === 'INVALID_ARGUMENT') return new PtcError('INVALID_ARGUMENT', body || '参数无效', details)
      if (mapped === 'POLICY_DENIED') return new PtcError('POLICY_DENIED', 'autonomy 策略拒绝了该操作', details)
      if (mapped === 'OPERATION_LOCKED') return new PtcError('OPERATION_LOCKED', '电脑操作已被 computer_stop 锁存；先 computer_resume', details)
      if (mapped === 'INPUT_CLEANUP_SUSPECT') {
        return new PtcError('INPUT_CLEANUP_SUSPECT',
          '上次输入清理结果未确认；已阻止后续输入。请检查桌面状态后执行 computer_stop → computer_resume 解锁', details)
      }
      if (mapped === 'OPERATION_TIMEOUT') return new PtcError('OPERATION_TIMEOUT', '操作超时，结果未知；不要重复，先重新观察', details)
      if (mapped === 'DELIVERY_FAILED') return new PtcError('DELIVERY_FAILED', '输入未送达目标；不要重复，先重新观察确认', details)
      if (mapped === 'CAPABILITY_OPTION_UNAVAILABLE') {
        return new PtcError('CAPABILITY_OPTION_UNAVAILABLE', '驱动不接受 hold_ms；本次未发送普通点击', {
          ...details, method: 'click', option: 'holdMs', alternatives: ['去掉 holdMs，使用普通 click'],
        })
      }
      if (mapped === 'SYSTEM_INPUT_ACTIVATION_FAILED') {
        return new PtcError('SYSTEM_INPUT_ACTIVATION_FAILED',
          '系统输入前置激活失败；本次未发送输入。请先确认目标窗口状态，再重新 getState() 后重试', details)
      }
      if (mapped === 'USER_ACTIVE') {
        return new PtcError('USER_ACTIVE', '用户正在使用键盘/鼠标；已让出，本次未发送；请等待用户停止操作后重新观察，不要连续重试', details)
      }
      if (mapped === 'FOREGROUND_CONTENDED') {
        return new PtcError('FOREGROUND_CONTENDED', '目标不在前台且用户近期有活动；自动前台升级已让出，本次未发送；请等待或在确认不打扰用户时显式 activate 后重试', details)
      }
      if (mapped === 'SECURE_DESKTOP') {
        return new PtcError('SECURE_DESKTOP', '当前不在 Default 输入桌面（安全桌面/UAC/锁屏）；已拒绝自动化输入', details)
      }
      if (mapped === 'ACTIVITY_UNAVAILABLE') {
        return new PtcError('ACTIVITY_UNAVAILABLE', '无法确认桌面输入活动；已保守拒绝真实输入，本次未发送；请检查桌面 helper 后重新观察', details)
      }
      if (mapped === 'FOREGROUND_PREEMPTED') {
        const sent = details.actionSent !== false
        return new PtcError('FOREGROUND_PREEMPTED', sent
          ? '前台已被用户/其他程序抢占；动作可能已发送但未验证，未自动重试/未恢复旧前台；请先重新观察，不要重复动作'
          : '目标前台已被用户/其他程序切换；本次未发送、未恢复旧前台；请先重新观察后再决定是否重试', details)
      }
      if (mapped === 'USER_PREEMPTED') {
        return new PtcError('USER_PREEMPTED', '操作被用户/外部抢占；未自动重试/未抢回；请先重新观察确认界面', details)
      }
      if (mapped === 'INPUT_LEASE_BUSY') {
        return new PtcError('INPUT_LEASE_BUSY', '另一真实输入操作仍在进行；本次未发送；请稍后再观察重试', details)
      }
    }
  }
  if (/\[system_input_activation_failed\]/.test(body)) {
    return new PtcError('SYSTEM_INPUT_ACTIVATION_FAILED',
      '系统输入前置激活失败；本次未发送输入。请先确认目标窗口状态，再重新 getState() 后重试', details)
  }
  if (/\[snapshot_missing\]/.test(body)) {
    return new PtcError('OBSERVE_REQUIRED', '需要先 getAccessibilityTree() 建立快照', details)
  }
  if (/\[input_cleanup_suspect\]/.test(body)) {
    return new PtcError('INPUT_CLEANUP_SUSPECT',
      '上次输入清理结果未确认；已阻止后续输入。请检查桌面状态后执行 computer_stop → computer_resume 解锁', details)
  }
  if (/\[snapshot_expired\]|\[snapshot_mismatch\]|\[index_out_of_range\]|\[snapshot_stale_tokens\]|\[snapshot_consumed\]|\[relative_coordinate_unavailable\]/.test(body)) {
    return new PtcError('STALE_SNAPSHOT', '快照已过期或被新观察替换；请重新 getAccessibilityTree()', details)
  }
  if (/\[USER_ACTIVE\]/.test(body)) {
    return new PtcError('USER_ACTIVE', '用户仍有键鼠输入；本次未发送，请先停止输入或等待', details)
  }
  if (/\[FOREGROUND_CONTENDED\]/.test(body)) {
    return new PtcError('FOREGROUND_CONTENDED', '目标不在前台且用户近期有活动；自动前台升级已让出，本次未发送', details)
  }
  if (/\[SECURE_DESKTOP\]/.test(body)) {
    return new PtcError('SECURE_DESKTOP', '当前不在 Default 输入桌面（安全桌面/UAC/锁屏）；已拒绝自动化输入', details)
  }
  if (/\[ACTIVITY_UNAVAILABLE\]|\[ACTIVITY_IDLE_UNKNOWN\]/.test(body)) {
    return new PtcError('ACTIVITY_UNAVAILABLE', '无法确认桌面输入活动；已保守拒绝真实输入，本次未发送', details)
  }
  if (/\[FOREGROUND_PREEMPTED\]/.test(body)) {
    const sent = details.actionSent !== false
    return new PtcError('FOREGROUND_PREEMPTED', sent
      ? '前台已被用户/其他程序抢占；动作可能已发送但未验证，未自动重试/未恢复旧前台；请先重新观察，不要重复动作'
      : '目标前台已被用户/其他程序切换；本次未发送、未恢复旧前台；请先重新观察后再决定是否重试', details)
  }
  if (/\[USER_PREEMPTED\]/.test(body)) {
    return new PtcError('USER_PREEMPTED', '操作被用户/外部抢占；未自动重试/未抢回；请先重新观察确认界面', details)
  }
  if (/\[INPUT_LEASE_BUSY\]/.test(body)) {
    return new PtcError('INPUT_LEASE_BUSY', '另一真实输入操作仍在进行；本次未发送；请稍后再观察重试', details)
  }
  if (/\[INPUT_LEASE_ABORTED\]/.test(body)) {
    return new PtcError('OPERATION_LOCKED', '会话已停止/重载；等待中的输入已取消，未发送；请重新观察后再操作', details)
  }
  if (/\[click_hold_unavailable\]/.test(body)) {
    return new PtcError('CAPABILITY_OPTION_UNAVAILABLE', '驱动不接受 hold_ms；本次未发送普通点击', {
      ...details, method: 'click', option: 'holdMs', alternatives: ['去掉 holdMs，使用普通 click'],
    })
  }
  if (/\[relative_coordinate_invalid\]|\[relative_from_zoom_conflict\]/.test(body)) {
    return new PtcError('INVALID_ARGUMENT', 'relative 坐标无效或与 from_zoom 冲突', details)
  }
  if (/\[invalid_key\]/.test(body)) {
    return new PtcError('INVALID_ARGUMENT', '按键名不支持；请使用驱动词汇表中的键名（如 return/tab/escape/字母/数字）', details)
  }
  if (/\[pointer_capture_missing\]|\[screenshot_unavailable\]|screenshot_context_missing|no_screenshot/.test(body)) {
    return new PtcError('SCREENSHOT_REQUIRED', '需要同一窗口的新截图上下文；请先 screenshot() 或 getAccessibilityTree()', details)
  }
  if (/\[model_image_unsupported\]/.test(body)) {
    return new PtcError('IMAGE_UNSUPPORTED', '当前模型路由未声明 image 输入', details)
  }
  if (/\[attachments_unavailable\]/.test(body)) {
    return new PtcError('ATTACHMENTS_UNAVAILABLE', '当前组合未挂载 attachments 服务，截图无法持久化', details)
  }
  if (/\[native_dialog_unsupported\]/.test(body)) {
    return new PtcError('CAPABILITY_UNAVAILABLE', '当前目标是原生 Win32 对话框，只支持有限的按钮点击', {
      ...details, status: 'diagnostic', method: 'native-dialog',
    })
  }
  if (/policy_|策略拒绝/.test(body)) {
    return new PtcError('POLICY_DENIED', 'autonomy 策略拒绝了该操作', details)
  }
  if (/停止|computer_stop|operation_locked/.test(body)) {
    return new PtcError('OPERATION_LOCKED', '电脑操作已被 computer_stop 锁存；先 computer_resume', details)
  }
  if (/window_not_found|window not found|window .*closed|窗口已关闭/i.test(body)) {
    return new PtcError('WINDOW_NOT_FOUND', body || '窗口已关闭', details)
  }
  if (/未送达|delivery_failed|background_unavailable|foreground_unavailable|uipi/i.test(body)) {
    return new PtcError('DELIVERY_FAILED', '输入未送达目标；不要重复，先重新观察确认', details)
  }
  if (/超时|timeout/i.test(body)) {
    return new PtcError('OPERATION_TIMEOUT', '操作超时，结果未知；不要重复，先重新观察', details)
  }
  return new PtcError('OPERATION_FAILED', body || '操作失败', details)
}

/** 是否 core 方法。 */
export function isCoreMethod(method) {
  return METHOD_SUPPORT[method]?.status === 'core'
}
