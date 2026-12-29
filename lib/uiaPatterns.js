/**
 * uiaPatterns.js —— 插件侧 UIA 语义模式投递（非独占通道，默认 off）。
 *
 * 定位：驱动 L1 明确返回 background_unavailable（未发送）后、L2/L3 前台升级前，
 * 对可判定角色的元素目标尝试插件侧 UIA Pattern sidecar（tools/uia-action.ps1）：
 *   - 只做单个语义动作（Toggle / SelectionItem / Invoke / ExpandCollapse），
 *     不模拟鼠标键盘、不抢前台、不移动光标；
 *   - 目标必须按窗口 pid/hwnd + role + name + 快照矩形唯一匹配；歧义/密码/禁用/离屏
 *     一律在派发前失败并返回 null，让原投递链继续；
 *   - 已派发的结果只允许 confirmed（状态读回变化）或 unverifiable（不重试、不升级）；
 *   - 超时/helper 退出属于状态未知：按 unverifiable 处理，绝不自动回退前台。
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPersistentSidecar } from './sidecar.js'
import { roleKey } from './roles.js'
import { SECRET_ROLES } from './observe/format.js'
import { recordFastMetric, recordFastStatus, currentRuntime } from './runtimeState.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const UIA_ACTION_SCRIPT = join(HERE, '..', 'tools', 'uia-action.ps1')

/** 角色 → 可执行语义计划。roleKey 使用 lib/roles.js 的跨平台规范化键。 */
const CLICK_PLANS = Object.freeze({
  checkbox: Object.freeze({ role: 'CheckBox', pattern: 'Toggle', action: 'toggle' }),
  radiobutton: Object.freeze({ role: 'RadioButton', pattern: 'SelectionItem', action: 'select' }),
  tabitem: Object.freeze({ role: 'TabItem', pattern: 'SelectionItem', action: 'select' }),
  listitem: Object.freeze({ role: 'ListItem', pattern: 'SelectionItem', action: 'select' }),
  treeitem: Object.freeze({ role: 'TreeItem', pattern: 'SelectionItem', action: 'select' }),
  button: Object.freeze({ role: 'Button', pattern: 'Invoke', action: 'invoke' }),
  splitbutton: Object.freeze({ role: 'SplitButton', pattern: 'Invoke', action: 'invoke' }),
  hyperlink: Object.freeze({ role: 'Hyperlink', pattern: 'Invoke', action: 'invoke' }),
  menuitem: Object.freeze({ role: 'MenuItem', pattern: 'Invoke', action: 'invoke' }),
  combobox: Object.freeze({ role: 'ComboBox', pattern: 'ExpandCollapse', action: 'toggleExpand' }),
})

/** 未派发/明确失败：可安全继续原投递链（L2/L3）。 */
const SAFE_FALLBACK_CODES = new Set([
  'pattern_missing', 'not_applicable', 'target_unmatched', 'target_ambiguous',
  'target_unreadable', 'window_not_found', 'pid_mismatch', 'disabled', 'offscreen',
  'password_denied', 'invalid_request', 'unsupported_role', 'unavailable',
  'uia_scan_failed', 'bad_request',
])

function secureEntry(entry) {
  if (!entry) return true
  if (entry.is_password) return true
  return SECRET_ROLES.has(String(entry.role || ''))
}

function rectOfEntry(entry) {
  const r = entry?.rect
  if (!r || typeof r !== 'object') return null
  const x = Number(r.x); const y = Number(r.y); const w = Number(r.w ?? r.width); const h = Number(r.h ?? r.height)
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/** 纯函数：判断一次 click 是否可尝试 UIA Pattern，返回计划或 null。 */
export function planClickPattern(entry, opts = {}) {
  if (!entry || typeof entry !== 'object') return null
  if (opts.tool !== undefined && opts.tool !== 'click') return null
  if (opts.button !== undefined && opts.button !== 'left') return null
  if (opts.count !== undefined && Number(opts.count) !== 1) return null
  if (opts.hasModifier === true) return null
  if (opts.holdMs !== undefined && Number(opts.holdMs) > 0) return null
  if (opts.foreground === true) return null
  if (secureEntry(entry)) return null
  if (!rectOfEntry(entry)) return null
  const key = roleKey(entry.role)
  const plan = CLICK_PLANS[key]
  return plan ? { ...plan } : null
}

function mapSidecarError(err, label) {
  const code = String(err?.code || '')
  if (code === 'uia_action_unavailable') {
    return { ok: false, code: 'unavailable', dispatched: false, error: err?.message || label }
  }
  if (code === 'uia_action_timeout') {
    return { ok: false, code: 'timeout', unknown: true, error: err?.message || `${label} timeout` }
  }
  if (code === 'uia_action_exited' || code === 'uia_action_bad_response' || code === 'uia_action_failed') {
    return { ok: false, code: code.replace('uia_action_', ''), unknown: true, error: err?.message || label }
  }
  return { ok: false, code: 'failed', unknown: true, error: err?.message || label }
}

/**
 * 创建 UIA Pattern 执行器（持久 sidecar，进程内复用 Add-Type）。
 * 测试可注入 fake spawn；minTimeoutMs 只用于测试缩短等待，生产默认 500。
 */
export function createUiaPatternRunner({
  spawnFn = undefined,
  scriptPath = UIA_ACTION_SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 500,
  idleMs = 120000,
  readyTimeoutMs = 10000,
} = {}) {
  const available = platform === 'win32' && Boolean(scriptPath) && exists(scriptPath)
  const unavailable = platform !== 'win32'
    ? 'UIA semantic patterns 仅支持 Windows'
    : `缺少 ${scriptPath}`
  const sidecar = createPersistentSidecar({
    scriptPath,
    spawnFn,
    platform,
    exists,
    requireWindows: true,
    label: 'UIA action',
    readyRequired: true,
    readyTimeoutMs,
    idleMs,
    codes: {
      unavailable: 'uia_action_unavailable',
      timeout: 'uia_action_timeout',
      exited: 'uia_action_exited',
      badResponse: 'uia_action_bad_response',
      failed: 'uia_action_failed',
    },
  })
  const runner = async function run(req, opts = {}) {
    if (!available) return { ok: false, code: 'unavailable', dispatched: false, error: unavailable }
    const floor = Math.max(1, Number(minTimeoutMs) || 500)
    const timeoutMs = Math.max(floor, Number(opts.timeoutMs) || 3000)
    try {
      const res = await sidecar.request(req, timeoutMs, { timeoutFromEnqueue: true })
      if (!res || typeof res !== 'object' || Array.isArray(res)) {
        return { ok: false, code: 'bad_response', unknown: true, error: 'non-object response' }
      }
      return res
    } catch (err) {
      return mapSidecarError(err, 'UIA action')
    }
  }
  runner.stop = (reason = 'UIA action stopped') => sidecar.stop(reason, 'uia_action_unavailable')
  runner.isRunning = () => sidecar.isRunning()
  return runner
}

const defaultRunner = createUiaPatternRunner()
let activeRunner = defaultRunner

/** 测试注入 runner（传 null 恢复默认）。 */
export function __setUiaPatternRunnerForTests(runner) {
  activeRunner = runner || defaultRunner
}

export function stopUiaPatterns() {
  try { defaultRunner.stop?.() } catch { /* ignore */ }
}

function unverifiedValue({ plan, code, reason }) {
  return {
    ok: true,
    effect: 'unverifiable',
    delivery: { mode: 'uia-pattern' },
    route: 'uia-pattern',
    pattern: plan.pattern,
    pattern_action: plan.action,
    ...(code ? { warning_code: code } : {}),
    ...(reason ? { detail: String(reason).slice(0, 200) } : {}),
  }
}

/**
 * 尝试用 UIA Pattern 完成一次元素点击。
 * @returns {Promise<{value:object,note:string}|null>} null 表示未派发/不适用，调用方继续原投递链。
 */
export async function attemptUiaPatternClick({
  tool = 'click',
  snap,
  entry,
  cfg,
  options = {},
  runner = activeRunner,
} = {}) {
  if (!cfg || cfg.uiaPatterns !== 'auto') return null
  if (!snap || snap.backend === 'native-dialog') return null
  const plan = planClickPattern(entry, { tool, ...options })
  if (!plan) return null
  const rect = rectOfEntry(entry)
  if (!rect) return null
  const name = String(entry.matchName ?? entry.label ?? '').slice(0, 512)
  const req = {
    cmd: 'act',
    hwnd: Number(snap.windowId),
    pid: Number(snap.pid),
    role: plan.role,
    name,
    rect,
    action: plan.action,
  }
  recordFastMetric('uiaPatternCalls')
  let res
  try {
    res = await runner(req, { timeoutMs: 3000 })
  } catch (err) {
    res = { ok: false, code: 'failed', unknown: true, error: String(err?.message || err) }
  }
  if (!res || res.ok !== true) {
    const code = String(res?.code || 'failed')
    const unknown = res?.unknown === true || res?.dispatched === true || code === 'timeout'
      || code === 'exited' || code === 'bad_response' || code === 'failed' || code === 'pattern_call_failed'
    if (unknown || !SAFE_FALLBACK_CODES.has(code)) {
      recordFastMetric('uiaPatternUnverified')
      recordFastStatus('uiaPatternFallbackReasons', `unknown:${code}`)
      return {
        value: unverifiedValue({ plan, code: `pattern_${code}`, reason: res?.error || '' }),
        note: `（UIA 语义模式 ${plan.pattern} 结果未知（${code}）：不重试、不升级前台；请先 screen_observe 确认，不要重复动作。）`,
      }
    }
    recordFastStatus('uiaPatternFallbackReasons', code)
    return null
  }
  const confirmed = res.effect === 'confirmed' && res.confirmed === true
  const value = {
    ok: true,
    effect: confirmed ? 'confirmed' : 'unverifiable',
    delivery: { mode: 'uia-pattern' },
    route: 'uia-pattern',
    pattern: res.pattern || plan.pattern,
    pattern_action: res.action || plan.action,
    ...(res.stateBefore !== undefined && res.stateBefore !== null ? { state_before: res.stateBefore } : {}),
    ...(res.stateAfter !== undefined && res.stateAfter !== null ? { state_after: res.stateAfter } : {}),
    ...(res.element ? {
      pattern_target: {
        role: res.element.role || plan.role,
        name: res.element.name || '',
        automationId: res.element.automationId || '',
      },
    } : {}),
  }
  if (confirmed) {
    recordFastMetric('uiaPatternConfirmed')
    return {
      value,
      note: `（UIA 语义模式 ${value.pattern}：已读回状态确认，未使用前台输入）`,
    }
  }
  recordFastMetric('uiaPatternUnverified')
  return {
    value,
    note: `（UIA 语义模式 ${value.pattern} 已派发但未读回状态确认：不重试、不升级前台；请先 screen_observe 确认，不要重复动作。）`,
  }
}

/** 当前 Agent 的语义模式指标摘要（测试/诊断用）。 */
export function uiaPatternMetrics() {
  const m = currentRuntime().fastMetrics || {}
  return {
    calls: m.uiaPatternCalls || 0,
    confirmed: m.uiaPatternConfirmed || 0,
    unverified: m.uiaPatternUnverified || 0,
    fallbackReasons: { ...(m.uiaPatternFallbackReasons || {}) },
  }
}
