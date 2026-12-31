/**
 * backgroundInput.js —— 实验性 Windows 后台输入路由（B0/B1/B2/B3）+ 只读活动探针。
 *
 * 立场：
 *  - backgroundInput/syntheticPointer/anchoredInput 三键默认全 off，后台-only 路径零 spawn；
 *    但默认活动准入（真实输入/前台/激活/移窗前）会在首次需要时懒启动同一 helper 的只读
 *    `activity` 命令（不占 driver 串行队列，空闲 120s 退出）。B0 消息/控件路径不查活动。
 *  - 插件通道是 driver 之外的 bypass：命中后不进 cuaDeliver，避免 L2/L3 重复投递；
 *    失败/未验证不自动换通道、不自动升级前台。
 *  - 每个通道必须标注扰动等级与副作用；B1–B3 真实输入/移窗路径先经用户活动准入
 *    （USER_ACTIVE 让出）；B1 遮挡失败关闭，B2 还原光标，B3 CAS 还原窗口；
 *    B3 外部移窗归类用户抢占（不还原/不锁存）。
 *
 * 侧车协议：stdin/stdout 一行一个 JSON；启动先输出 {"ready":true}。
 * 坐标：传入 helper 的 x/y 为屏幕物理像素（virtual screen）；B3 额外传客户区坐标。
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hasNoActionableUia } from './roles.js'
import { markInputCleanupSuspect } from './runtimeState.js'
import { createPersistentSidecar, helperTempDir } from './sidecar.js'
import {
  classifyActivity, decideForegroundGate, withOwnInjection, attachContention,
  DEFAULT_USER_ACTIVE_MS,
} from './activity.js'
import { withRealInputLease } from './inputCoordinator.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'background-input.ps1')
const IDLE_MS = 120000
const READY_MS = 10000
const PROFILE_TTL_MS = 3000

export const IS_WINDOWS = process.platform === 'win32'

const POINTER_CLASSES = new Set([
  'UnityWndClass', 'UnrealWindow', 'SDL_app', 'GLFW30', 'GLFW',
  'CryENGINE', 'CrySystem', 'D3DWindow', 'RocketLeague',
])

const REFUSAL_TEXT = {
  background_input_occluded: '目标点被遮挡/不在目标窗口：本次未发送。请先 computer_activate 或移开遮挡窗口，再重试；不要重复同一动作。',
  background_input_anchor_blocked: '合成触控的锚点窗口被其他 topmost 窗口遮挡，无法保证主指针不被抢；本次未注入。请先关闭/移开遮挡窗口，或改用前台。',
  background_input_uipi: '目标完整性级别高于 helper；本次未发送。请以相同/更高完整性运行，或改用驱动/前台；不要尝试绕过 UIPI。',
  background_input_secure_desktop: '当前不是 Default 输入桌面（安全桌面/UAC）；本次未发送。不要尝试自动化 UAC。',
  background_input_clip_cursor: '目标/系统启用了 ClipCursor，光标无法到达目标点；本次未移动/未发送。请先让目标释放光标裁剪。',
  background_input_window_not_movable: '目标窗口不可移动（最大化/最小化/全屏或拒绝 SetWindowPos）；本次未发送。',
  background_input_window_move_failed: '目标窗口移动失败；本次未发送。',
  background_input_cursor_changed: '操作期间光标被外部移动，窗口锚定失准；本次未发送或结果未知。请先 observe，不要重复。',
  background_input_window_changed_externally: '[USER_PREEMPTED] 操作期间窗口被外部移动（用户抢占）；为避免抢回用户窗口，本次未还原/未继续，也未锁存后续输入。请先 observe，不要重复。',
  background_input_password_denied: '焦点/目标编辑框是密码框；拒绝自动输入。',
  background_input_block_input_denied: 'B2 需要 BlockInput 临时阻塞用户输入，但当前会话拒绝；本次未移动光标、未发送。不要重试 B2；改用 B0/B1、cursor-clip 或前台。',
  background_input_desktop_busy: '静默预检发现光标仍在移动（脏桌面）；本次未发送。请停止移动鼠标后重试，或改用前台。',
  background_input_user_active: '[USER_ACTIVE] 用户正在使用键盘/鼠标；B1–B3 真实输入/移窗路径已让出，本次未发送。请等待用户停止操作后重新观察，不要连续重试；后台 B0（消息/控件）不受影响。',
  background_input_activity_unavailable: '[ACTIVITY_UNAVAILABLE] 无法确认桌面输入活动；B1–B3 已保守拒绝，本次未发送。不要连续重试；等待 helper 恢复后重新观察。',
  background_input_clip_anchor_failed: 'cursor-clip 无法用 ClipCursor 限制光标范围；本次未移动/未发送。改用 cursor（BlockInput）或前台。',
  background_input_synthetic_unavailable: '当前系统不支持合成触控（CreateSyntheticPointerDevice 不可用，需 Windows 10 1809+）；本次未注入。不要重试 B1。',
  background_input_injection_failed: '合成触控/注入失败；本次结果未知或未完整。不要重复点击；先 screen_observe 确认。',
  background_input_window_not_available: '目标窗口不可见/最小化或已消失；本次未发送。先 observe/activate，不要重复。',
  background_input_partial_delivery: '只投递了部分输入（鼠标 up/按键 up/文本未发完）；不要整段重复，先 screen_observe/回读确认。',
  background_input_timeout: '后台输入 helper 超时：结果未知。不要重复同一动作；先 screen_observe 确认界面。',
  background_input_helper_exited: '后台输入 helper 异常退出：结果未知。不要重复同一动作；先 screen_observe。',
  background_input_bad_response: '后台输入 helper 返回了不可解析的响应；本次结果未知。不要重复；先 observe。',
  background_input_failed: '后台输入未发送/失败；不要重复同一动作，先 screen_observe 确认。',
}

const UNVERIFIED_BY_MODE = {
  'background-message': '（后台消息：只证明 WM_* 已投递，不证明应用处理；先 screen_observe 确认；不要重复同一动作。）',
  'win32-control': '（控件消息：只证明消息已送达控件，不证明业务效果；先 screen_observe 确认；不要重复。）',
  'synthetic-pointer': '（合成触控：WM_POINTER 或系统提升的鼠标消息已注入，未移动光标/前台；应用是否处理未验证；先 observe；不要重复。）',
  'cursor-anchored': '（光标锚定：光标已临时移动并还原；B2 可能阻塞输入或仅限制光标范围；先 observe；不要重复。）',
  'window-anchored': '（窗口锚定：窗口已临时移动并还原；光标未移动；先 observe；不要重复。）',
}

function errorObject(code, message) {
  return { ok: false, code, error: String(message || code), delivered: false }
}

const UNCERTAIN_HELPER_CODES = new Set([
  'background_input_timeout',
  'background_input_helper_exited',
  'background_input_bad_response',
  'background_input_injection_failed',
])
const CLEANUP_WARNING_CODES = new Set([
  'mouse_up_failed',
  'key_up_failed',
  'inject_up_failed',
  'receiver_changed',
  'window_restore_failed',
  'cursor_restore_failed',
  'clip_restore_failed',
  'input_unblock_failed',
  'window_changed_externally',
])

/** B3 外部移窗 = 用户/外部抢占（让出，不还原、不锁存）；其余清理失败才登记全局锁存。 */
function isExternalWindowChange(raw) {
  if (!raw || typeof raw !== 'object') return false
  return String(raw.warning_code || '') === 'window_changed_externally'
    || canonicalCode(String(raw.code || '')) === 'background_input_window_changed_externally'
}

/** 将 helper 返回的清理失败/结果未知字段登记到全局输入安全锁存。 */
function noteBackgroundCleanupSuspect(raw, source) {
  if (!raw || typeof raw !== 'object') return
  const warning = String(raw.warning_code || '')
  const code = String(raw.code || '')
  const externalWindow = isExternalWindowChange(raw)
  const reasons = []
  if (raw.unreleased === true) reasons.push('unreleased=true')
  if (raw.keyDownUncertain === true) reasons.push('key_down_uncertain=true')
  if (raw.receiverChanged === true) reasons.push('receiver_changed=true')
  if (CLEANUP_WARNING_CODES.has(warning) && !externalWindow) reasons.push(`warning=${warning}`)
  if (UNCERTAIN_HELPER_CODES.has(code) || UNCERTAIN_HELPER_CODES.has(canonicalCode(code))) reasons.push(`code=${code}`)
  if (raw.complete === false && raw.delivered === true && raw.receiverDestroyed !== true && !externalWindow) reasons.push('complete=false')
  if (raw.cursorRestored === false) reasons.push('cursor_restored=false')
  if (raw.clipRestored === false) reasons.push('clip_restored=false')
  if (raw.inputUnblocked === false) reasons.push('input_unblocked=false')
  if (raw.windowRestored === false && !externalWindow) reasons.push('window_restored=false')
  if (reasons.length === 0) return
  markInputCleanupSuspect({
    source,
    code: warning || code || 'cleanup_unconfirmed',
    reason: reasons.join(', '),
  })
}

/**
 * 持久侧车客户端。测试可注入 spawnFn/platform/scriptPath/exists，避免真实 PowerShell。
 */
export function createBackgroundInputClient({
  spawnFn = undefined,
  platform = process.platform,
  scriptPath = SCRIPT,
  exists = existsSync,
} = {}) {
  const sidecar = createPersistentSidecar({
    scriptPath,
    spawnFn,
    platform,
    exists,
    requireWindows: true,
    label: 'background input helper',
    readyRequired: true,
    readyTimeoutMs: READY_MS,
    idleMs: IDLE_MS,
    env: () => {
      const temp = helperTempDir()
      return { TEMP: temp, TMP: temp }
    },
    codes: {
      unavailable: 'background_input_unavailable',
      timeout: 'background_input_timeout',
      exited: 'background_input_helper_exited',
      badResponse: 'background_input_bad_response',
      failed: 'background_input_failed',
    },
    resolveBadResponse: (line) => errorObject('background_input_bad_response', `non-JSON response: ${line.slice(0, 120)}`),
    normalizeResponse: (parsed) => (parsed && typeof parsed === 'object'
      ? parsed
      : errorObject('background_input_bad_response', 'non-object response')),
  })
  const { available } = sidecar

  function request(cmd, payload = {}, timeoutMs = 5000) {
    if (!available) return Promise.resolve(null)
    return sidecar.request({ cmd, ...payload }, timeoutMs)
      .catch((err) => errorObject(err?.code || 'background_input_failed', err?.message || err))
  }

  async function stop() {
    if (!available) return
    if (sidecar.isRunning()) {
      await request('restore', {}, 1500).catch(() => null)
      await request('shutdown', {}, 500).catch(() => null)
    }
    sidecar.stop('background input helper stopped', 'background_input_helper_exited')
  }

  return {
    available,
    request,
    stop,
    warm: () => sidecar.ensureReady(),
    activity: (opts = {}) => request('activity', {}, opts.timeoutMs || 1500),
    probe: (payload, opts = {}) => request('probe', payload, opts.timeoutMs || 2500),
    showWindow: (payload, opts = {}) => request('show', payload, opts.timeoutMs || 5000),
    postMouse: (payload, opts = {}) => request('postMouse', payload, opts.timeoutMs || 5000),
    postKey: (payload, opts = {}) => request('postKey', payload, opts.timeoutMs || 5000),
    postText: (payload, opts = {}) => {
      // 逐字符 WM_CHAR 每字符约 15ms；固定 5s 会在约 330 字符处截断长文本。
      const len = Buffer.from(String(payload?.textB64 || ''), 'base64').toString('utf8').length
      return request('postText', payload, opts.timeoutMs || Math.min(30000, 5000 + len * 30))
    },
    syntheticClick: (payload, opts = {}) => request('syntheticClick', payload, opts.timeoutMs || 8000),
    cursorClick: (payload, opts = {}) => request('cursorClick', payload, opts.timeoutMs || 8000),
    windowClick: (payload, opts = {}) => request('windowClick', payload, opts.timeoutMs || 8000),
    startInputFilter: (payload, opts = {}) => request('inputFilterStart', payload, opts.timeoutMs || 1500),
    stopInputFilter: (payload, opts = {}) => request('inputFilterStop', payload, opts.timeoutMs || 1500),
  }
}

const defaultClient = createBackgroundInputClient()

/**
 * 前台抢占 takeover 模式的短时输入隔离：只阻止物理键鼠到达应用，允许注入输入
 * （cua-driver SendInput 带 INJECTED 标志）通过，并保留 Windows 安全注意键 Ctrl+Alt+Del。
 * helper 侧有硬看门狗（maxMs 上限 5000），进程退出/异常由 OS 自动移除钩子。
 */
export function createExclusiveInputFilter({ client = defaultClient } = {}) {
  return {
    available: Boolean(client?.available && typeof client.startInputFilter === 'function'),
    async start({ maxMs = 5000 } = {}) {
      if (!client?.available || typeof client.startInputFilter !== 'function') {
        return { ok: false, code: 'input_filter_unavailable', error: 'background input helper unavailable' }
      }
      const raw = await client.startInputFilter({ maxMs }, { timeoutMs: 1500 }).catch((err) => ({
        ok: false, code: String(err?.code || 'input_filter_unavailable'), error: String(err?.message || err),
      }))
      if (raw && raw.ok === true) return raw
      return {
        ok: false,
        code: String(raw?.code || 'input_filter_unavailable'),
        error: String(raw?.error || raw?.code || 'input filter start failed'),
      }
    },
    async stop() {
      if (!client?.available || typeof client.stopInputFilter !== 'function') {
        return { ok: false, code: 'input_filter_unavailable', error: 'background input helper unavailable' }
      }
      const raw = await client.stopInputFilter({}, { timeoutMs: 1500 }).catch((err) => ({
        ok: false, code: String(err?.code || 'input_filter_unavailable'), error: String(err?.message || err),
      }))
      if (raw && raw.ok === true) return raw
      return {
        ok: false,
        code: String(raw?.code || 'input_filter_unavailable'),
        error: String(raw?.error || raw?.code || 'input filter stop failed'),
      }
    },
  }
}

const defaultExclusiveInputFilter = createExclusiveInputFilter()
let exclusiveInputFilterOverride = null

/** 测试注入输入隔离实现；传 null 恢复默认 helper 客户端。 */
export function __setExclusiveInputFilterForTests(filter) {
  exclusiveInputFilterOverride = filter || null
}

export async function startExclusiveInputFilter(payload = {}) {
  const impl = exclusiveInputFilterOverride || defaultExclusiveInputFilter
  if (!impl || typeof impl.start !== 'function') {
    return { ok: false, code: 'input_filter_unavailable', error: 'input filter unavailable' }
  }
  try {
    const raw = await impl.start(payload)
    if (raw && raw.ok === true) return raw
    return {
      ok: false,
      code: String(raw?.code || 'input_filter_unavailable'),
      error: String(raw?.error || raw?.code || 'input filter start failed'),
    }
  } catch (err) {
    return { ok: false, code: 'input_filter_unavailable', error: String(err?.message || err) }
  }
}

export async function stopExclusiveInputFilter() {
  const impl = exclusiveInputFilterOverride || defaultExclusiveInputFilter
  if (!impl || typeof impl.stop !== 'function') {
    return { ok: false, code: 'input_filter_unavailable', error: 'input filter unavailable' }
  }
  try {
    const raw = await impl.stop()
    if (raw && raw.ok === true) return raw
    return {
      ok: false,
      code: String(raw?.code || 'input_filter_unavailable'),
      error: String(raw?.error || raw?.code || 'input filter stop failed'),
    }
  } catch (err) {
    return { ok: false, code: 'input_filter_unavailable', error: String(err?.message || err) }
  }
}

/** 只读桌面活动探针（复用 background-input helper 的 activity 命令，不占驱动串行队列）。 */
export function createActivityProbe(client = defaultClient) {
  return async function probeActivity({
    timeoutMs = 1500, now = Date.now, userActiveMs = DEFAULT_USER_ACTIVE_MS,
  } = {}) {
    if (!client?.available || typeof client.activity !== 'function') {
      return classifyActivity(
        { ok: false, code: 'ACTIVITY_UNAVAILABLE', error: 'background input helper unavailable' },
        { now, userActiveMs },
      )
    }
    const startedAt = now()
    const raw = await client.activity({ timeoutMs })
      .catch((err) => ({ ok: false, code: 'ACTIVITY_UNAVAILABLE', error: String(err?.message || err) }))
    const endedAt = now()
    return classifyActivity(raw, { now: endedAt, probeStartedAt: startedAt, userActiveMs })
  }
}

const defaultActivityProbe = createActivityProbe(defaultClient)

/** 生产只读活动探针：失败返回结构化的 ok:false（调用方对真实输入 fail-closed）。 */
export function probeDesktopActivity(opts = {}) {
  return defaultActivityProbe(opts)
}

/**
 * PTC show：复用 background-input helper 的非激活恢复。
 * 只返回已归一化的对象；helper 不可用时返回结构化错误。
 * 工厂参数仅用于测试注入；默认导出保持原行为。
 */
export function createShowWindowNative({ platform = process.platform, client = defaultClient } = {}) {
  return async function showWindowNative(payload, opts = {}) {
    if (platform !== 'win32') {
      return { ok: false, code: 'unavailable', error: 'show 仅支持 Windows', delivered: false }
    }
    const raw = await client.showWindow(payload, opts)
    if (!raw) return { ok: false, code: 'unavailable', error: 'background input helper 不可用', delivered: false }
    return raw
  }
}

export const showWindowNative = createShowWindowNative()
const profileCache = new Map()

/** 三键全 off → 不 spawn、不改行为。 */
export function hasExperimentalInput(cfg) {
  return Boolean(cfg)
    && (cfg.backgroundInput === 'auto'
      || cfg.syntheticPointer === 'auto'
      || cfg.syntheticPointer === 'promote'
      || (cfg.anchoredInput && cfg.anchoredInput !== 'off'))
}

export function clearProfileCache() {
  profileCache.clear()
}

function normalizeProfile(raw) {
  if (!raw || raw.ok !== true) return null
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d)
  const rect = (r) => ({
    left: num(r?.left),
    top: num(r?.top),
    right: num(r?.right),
    bottom: num(r?.bottom),
    width: num(r?.width, num(r?.right) - num(r?.left)),
    height: num(r?.height, num(r?.bottom) - num(r?.top)),
  })
  return {
    hwnd: num(raw.hwnd),
    pid: num(raw.pid),
    className: String(raw.className || ''),
    processImage: String(raw.processImage || ''),
    integrity: String(raw.integrity || 'unknown'),
    integrityRank: num(raw.integrityRank),
    currentIntegrityRank: num(raw.currentIntegrityRank),
    sameSession: raw.sameSession !== false,
    secureDesktop: raw.secureDesktop === true,
    visible: raw.visible !== false,
    iconic: raw.iconic === true,
    zoomed: raw.zoomed === true,
    foreground: raw.foreground === true,
    touchWindow: raw.touchWindow === true,
    focusHwnd: num(raw.focusHwnd),
    windowRect: rect(raw.windowRect),
    clientRect: rect(raw.clientRect),
    clientOrigin: { x: num(raw.clientOrigin?.x), y: num(raw.clientOrigin?.y) },
    cursor: { x: num(raw.cursor?.x), y: num(raw.cursor?.y) },
    inputIdleMs: num(raw.inputIdleMs, -1),
    clipCursor: rect(raw.clipCursor),
    virtualScreen: rect(raw.virtualScreen),
  }
}

export async function probeTarget(target, client = defaultClient) {
  if (!target || target.pid == null || target.windowId == null) return null
  if (!client?.available) return null
  const key = `${target.pid}:${target.windowId}`
  const now = Date.now()
  const cached = profileCache.get(key)
  if (cached && now - cached.at < PROFILE_TTL_MS) return cached.profile
  const raw = await client.probe({ hwnd: Number(target.windowId), pid: Number(target.pid) }).catch(() => null)
  const profile = normalizeProfile(raw)
  if (!profile) return null
  profileCache.set(key, { at: now, profile })
  return profile
}

/**
 * 可选输入空隙：在系统输入/前台动作前等待用户停止键鼠输入。
 * 默认 inputGapMs=0 时零开销；只覆盖插件侧与 opt-in 的驱动动作预检，
 * 不是安全边界（GetLastInputInfo 无法判断“用户是否正在手势中”）。
 */
export async function waitForInputGap(cfg, target, { client = defaultClient, now = Date.now, sleep = undefined } = {}) {
  const gapMs = Math.max(0, Number(cfg?.inputGapMs) || 0)
  if (!(gapMs > 0)) return { ok: true, skipped: true }
  if (!target || target.pid == null || target.windowId == null) {
    return { ok: false, code: 'ACTIVITY_UNAVAILABLE', idleMs: -1, gapMs, error: 'no target for activity probe' }
  }
  if (!client?.available) {
    return { ok: false, code: 'ACTIVITY_UNAVAILABLE', idleMs: -1, gapMs, error: 'background input helper unavailable' }
  }
  const nowFn = typeof now === 'function' ? now : Date.now
  const sleepFn = typeof sleep === 'function' ? sleep : ((ms) => new Promise((r) => setTimeout(r, ms)))
  const deadline = nowFn() + Math.min(2000, Math.max(200, gapMs * 2))
  let idleMs = -1
  while (nowFn() <= deadline) {
    const raw = await client.probe({ hwnd: Number(target.windowId), pid: Number(target.pid) }, { timeoutMs: 1500 })
      .catch(() => null)
    if (!raw || raw.ok !== true) {
      return { ok: false, code: 'ACTIVITY_UNAVAILABLE', idleMs: -1, gapMs, error: String(raw?.error || raw?.code || 'activity probe failed').slice(0, 160) }
    }
    idleMs = Number(raw.inputIdleMs)
    if (Number.isFinite(idleMs) && idleMs >= gapMs) {
      return { ok: true, idleMs, gapMs }
    }
    // 即使此后零输入，到 deadline 前 idle 也最多增长 remaining；若仍达不到 gap，
    // 结果必然 USER_ACTIVE，立即返回而非空等到超时（判定结果不变）。
    const remaining = Math.max(0, deadline - nowFn())
    if (Number.isFinite(idleMs) && idleMs + remaining < gapMs) {
      return { ok: false, code: 'USER_ACTIVE', idleMs, gapMs, early: true }
    }
    await sleepFn(50)
  }
  return { ok: false, code: 'USER_ACTIVE', idleMs, gapMs }
}

/**
 * 目标契约分类。只对无 UIA 元素的快照调用。
 * uia/native-dialog/unknown/secure/uipi/unavailable 都表示插件通道不接管。
 */
export function classifyTarget({ snap, profile }) {
  if (!snap) return 'unknown'
  if (snap.backend === 'native-dialog') return 'native-dialog'
  if (!hasNoActionableUia(snap)) return 'uia'
  if (!profile) return 'unknown'
  if (profile.secureDesktop) return 'secure'
  if (profile.sameSession === false) return 'uipi'
  // 完整性读不到（99/NaN）时 fail-closed：不能把未知当成“同级”。
  const targetRank = Number(profile.integrityRank)
  const currentRank = Number(profile.currentIntegrityRank)
  if (!Number.isFinite(targetRank) || !Number.isFinite(currentRank)
    || targetRank === 99 || currentRank === 99) return 'unknown'
  if (targetRank > currentRank) return 'uipi'
  if (profile.iconic || profile.visible === false) return 'unavailable'
  if (profile.touchWindow || POINTER_CLASSES.has(profile.className)) return 'pointer'
  return 'message'
}

// hasNoActionableUia 已抽到 roles.js（纯函数共享，避免 systemInput/策略依赖后台输入模块）；此处保留导出兼容。
export { hasNoActionableUia }

function allowedInvasive(cfg, snap) {
  const list = Array.isArray(cfg?.allowedApps) ? cfg.allowedApps : []
  return list.length > 0 && Boolean(snap?.appName) && list.includes(snap.appName)
}

/** 快照坐标（窗口截图空间）→ 屏幕物理像素；复用私有拖拽的 scale 规则。 */
export function screenPointOfTarget(target, snap) {
  if (!target || target.fromZoom) return null
  const x = Number(target.x)
  const y = Number(target.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const org = snap?.screenOrigin
  if (!org) return null
  const sw = Number(snap?.screenshotWidth)
  const sh = Number(snap?.screenshotHeight)
  const bw = Number(org?.width)
  const bh = Number(org?.height)
  if (sw > 0 && sh > 0 && bw > 0 && bh > 0) {
    return {
      x: Math.round(Number(org.x) + x * (bw / sw)),
      y: Math.round(Number(org.y) + y * (bh / sh)),
    }
  }
  // ax 快照没有截图尺寸；驱动/元素的本地坐标与 screenOrigin 同为窗口物理空间，1:1 映射。
  return { x: Math.round(Number(org.x) + x), y: Math.round(Number(org.y) + y) }
}

const VK_ALIASES = new Map([
  ['return', 0x0D], ['enter', 0x0D], ['esc', 0x1B], ['escape', 0x1B],
  ['tab', 0x09], ['space', 0x20], ['backspace', 0x08], ['back', 0x08],
  ['delete', 0x2E], ['del', 0x2E], ['insert', 0x2D], ['ins', 0x2D],
  ['left', 0x25], ['right', 0x27], ['up', 0x26], ['down', 0x28],
  ['home', 0x24], ['end', 0x23],
  ['pageup', 0x21], ['pgup', 0x21], ['pagedown', 0x22], ['pgdn', 0x22],
  ['page_up', 0x21], ['page_down', 0x22],
])
for (let i = 1; i <= 12; i += 1) VK_ALIASES.set(`f${i}`, 0x6F + i)

const EXTENDED_VKS = new Set([
  0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E,
])

/** 普通键名 → {vk, extended}；组合键/未知键返回 null（交回 driver）。 */
export function virtualKeyOf(keyName) {
  const raw = String(keyName || '').trim().toLowerCase()
  if (!raw) return null
  if (VK_ALIASES.has(raw)) {
    const vk = VK_ALIASES.get(raw)
    return { vk, extended: EXTENDED_VKS.has(vk) }
  }
  if (/^[a-z]$/.test(raw)) return { vk: raw.toUpperCase().charCodeAt(0), extended: false }
  if (/^[0-9]$/.test(raw)) return { vk: raw.charCodeAt(0), extended: false }
  return null
}

function refusalCode(raw) {
  // 已经写入一部分内容时，统一升级为 partial_delivery，避免模型把“失败”当成完全没发生而整段重输。
  return raw?.partial === true ? 'background_input_partial_delivery' : canonicalCode(raw?.code)
}

function refusalValue(raw, mode, level) {
  const code = refusalCode(raw)
  const sent = Number(raw?.sentChars)
  return {
    ok: false,
    code,
    error: String(raw?.error ? `${code}: ${raw.error}` : (REFUSAL_TEXT[code] || REFUSAL_TEXT.background_input_failed)),
    delivery: { mode },
    route: 'plugin-background-input',
    background_level: level,
    delivered: raw?.delivered === true,
    complete: raw?.complete === false ? false : undefined,
    partial: raw?.partial === true || undefined,
    sent_chars: Number.isFinite(sent) ? sent : undefined,
    warning_code: raw?.warning_code ? String(raw.warning_code) : undefined,
    receiver_destroyed: raw?.receiverDestroyed === true || undefined,
    unreleased: raw?.unreleased === true || undefined,
    key_down_uncertain: raw?.keyDownUncertain === true || undefined,
    win32_error: Number.isFinite(Number(raw?.win32Error)) ? Number(raw.win32Error) : undefined,
    drift: Number.isFinite(Number(raw?.drift)) ? Number(raw.drift) : undefined,
    diagnostics: raw?.diagnostics && typeof raw.diagnostics === 'object' ? raw.diagnostics : undefined,
    side_effects: raw?.side_effects && typeof raw.side_effects === 'object' ? raw.side_effects : {},
    user_preempted: isExternalWindowChange(raw) ? true : undefined,
  }
}

function refusalNote(code) {
  return REFUSAL_TEXT[code] || REFUSAL_TEXT.background_input_failed
}

const PRE_DELIVERY_NULL_CODES = new Set([
  'window_not_found', 'pid_mismatch', 'not_supported', 'not_applicable', 'no_focus',
])

const HELPER_CODE_MAP = {
  occluded: 'background_input_occluded',
  anchor_blocked: 'background_input_anchor_blocked',
  uipi: 'background_input_uipi',
  secure_desktop: 'background_input_secure_desktop',
  clip_cursor: 'background_input_clip_cursor',
  window_not_movable: 'background_input_window_not_movable',
  window_move_failed: 'background_input_window_move_failed',
  cursor_changed: 'background_input_cursor_changed',
  password_denied: 'background_input_password_denied',
  synthetic_timeout: 'background_input_timeout',
  synthetic_unavailable: 'background_input_synthetic_unavailable',
  synthetic_failed: 'background_input_injection_failed',
  injection_failed: 'background_input_injection_failed',
  post_failed: 'background_input_failed',
  send_failed: 'background_input_failed',
  block_input_failed: 'background_input_block_input_denied',
  desktop_busy: 'background_input_desktop_busy',
  input_recent: 'background_input_input_recent',
  user_active: 'background_input_user_active',
  activity_unavailable: 'background_input_activity_unavailable',
  clip_anchor_failed: 'background_input_clip_anchor_failed',
  cursor_move_failed: 'background_input_failed',
  cursor_failed: 'background_input_failed',
  unavailable: 'background_input_window_not_available',
  window_changed_externally: 'background_input_window_changed_externally',
  key_down_uncertain: 'background_input_partial_delivery',
  receiver_changed: 'background_input_partial_delivery',
  outside_desktop: 'background_input_occluded',
}

function canonicalCode(code) {
  return HELPER_CODE_MAP[String(code || '')] || String(code || 'background_input_failed')
}

function isPreDeliveryNull(raw) {
  return raw && raw.delivered === false && PRE_DELIVERY_NULL_CODES.has(String(raw.code || ''))
}

function clickSuccess(raw, mode, level) {
  const confirmed = raw?.effect === 'confirmed'
  // BM_CLICK 是控件消息，不应冒充普通 WM_* 后台消息。
  const effectiveMode = String(raw?.method || '') === 'bm_click' ? 'win32-control' : mode
  const num = (v) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? undefined : Number(v))
  return {
    ok: true,
    effect: confirmed ? 'confirmed' : 'unverifiable',
    delivery: { mode: effectiveMode },
    route: 'plugin-background-input',
    background_level: level,
    method: String(raw?.method || ''),
    child_class: raw?.childClass ? String(raw.childClass) : undefined,
    child_hwnd: raw?.childHwnd ? Number(raw.childHwnd) : undefined,
    anchor_used: typeof raw?.anchorUsed === 'boolean' ? raw.anchorUsed : undefined,
    complete: raw?.complete === false ? false : undefined,
    warning_code: raw?.warning_code ? String(raw.warning_code) : undefined,
    receiver_destroyed: raw?.receiverDestroyed === true || undefined,
    unreleased: raw?.unreleased === true || undefined,
    key_down_uncertain: raw?.keyDownUncertain === true || undefined,
    cursor_restored: typeof raw?.cursorRestored === 'boolean' ? raw.cursorRestored : undefined,
    cursor_drift: num(raw?.cursorDrift),
    window_moved: typeof raw?.windowMoved === 'boolean' ? raw.windowMoved : undefined,
    window_restored: typeof raw?.windowRestored === 'boolean' ? raw.windowRestored : undefined,
    input_blocked: typeof raw?.inputBlocked === 'boolean' ? raw.inputBlocked : undefined,
    input_blocked_ms: num(raw?.inputBlockedMs),
    input_unblocked: typeof raw?.inputUnblocked === 'boolean' ? raw.inputUnblocked : undefined,
    clip_anchored: raw?.clipAnchored === true || undefined,
    clip_restored: typeof raw?.clipRestored === 'boolean' ? raw.clipRestored : undefined,
    win32_error: num(raw?.win32Error),
    diagnostics: raw?.diagnostics && typeof raw.diagnostics === 'object' ? raw.diagnostics : undefined,
    partial: raw?.partial === true || undefined,
    side_effects: raw?.side_effects && typeof raw.side_effects === 'object' ? raw.side_effects : {},
    user_preempted: isExternalWindowChange(raw) ? true : undefined,
  }
}

function mapClick(raw, mode, level) {
  if (!raw) return null
  noteBackgroundCleanupSuspect(raw, `backgroundInput:${level}`)
  if (raw.ok !== true) {
    if (isPreDeliveryNull(raw)) return null
    return {
      value: refusalValue(raw, mode, level),
      note: '',
      refusalNote: refusalNote(refusalCode(raw)),
    }
  }
  const value = clickSuccess(raw, mode, level)
  const effectiveMode = value.delivery.mode
  let note = ''
  if (effectiveMode === 'background-message') note = '（B0 后台消息：WM_* 已投递；未移动光标/前台；应用是否处理未验证。）'
  else if (effectiveMode === 'win32-control') note = '（B0 控件消息：BM_CLICK 已投递；未移动光标/前台；业务效果未验证。）'
  else if (effectiveMode === 'synthetic-pointer' && (raw?.method === 'synthetic_touch_promote' || raw?.anchorUsed === false)) {
    note = '（B1 合成触控（鼠标提升）：单点触控已由系统提升为鼠标消息；未移动光标/前台；应用是否处理未验证。）'
  } else if (effectiveMode === 'synthetic-pointer') {
    note = '（B1 合成触控：WM_POINTER 已注入；未移动光标/前台；应用是否处理未验证。）'
  }
  else if (effectiveMode === 'cursor-anchored' && raw?.clipAnchored === true) {
    note = `（B2 光标锚定（cursor-clip）：ClipCursor 已把光标限制在目标附近${raw?.clipRestored === false ? '，但裁剪区还原失败，请检查光标是否被限制' : '并已还原'}；未阻塞键盘${raw?.cursorRestored === false ? '；光标还原失败，请检查光标位置' : ''}；业务效果未验证。）`
  } else if (effectiveMode === 'cursor-anchored') {
    const ms = Number(raw?.inputBlockedMs) || 0
    note = `（B2 光标锚定：光标已临时移动${raw?.cursorRestored === false ? '，但还原失败，请检查光标位置' : '并还原'}；用户输入阻塞约 ${ms}ms${raw?.inputUnblocked === false ? '；解除输入阻塞失败，helper 将退出以释放阻塞' : ''}。）`
  } else if (effectiveMode === 'window-anchored') {
    note = `（B3 窗口锚定：窗口已临时移动${raw?.windowRestored === false ? '，但还原失败，请手动恢复窗口位置' : '并还原'}；光标未移动。）`
  }
  if (raw?.complete === false) note += '（注入未完整完成；不要重复点击，先 screen_observe 确认。）'
  if (raw?.warning_code) note += `（warning_code=${raw.warning_code}）`
  if (raw?.partial === true) note += '（部分投递；不要整段重复，先回读/观察。）'
  const unverifiedNote = UNVERIFIED_BY_MODE[effectiveMode] || ''
  return { value, note, preNote: '', unverifiedNote, refusalNote: '' }
}

function typeSuccess(raw) {
  const verified = raw?.verified === true
  const method = String(raw?.method || 'wm_char')
  const mode = method === 'wm_settext' || method === 'em_replacesel' ? 'win32-control' : 'background-message'
  const sent = Number(raw?.sentChars)
  return {
    value: {
      ok: true,
      effect: verified ? 'confirmed' : 'unverifiable',
      delivery: { mode },
      route: 'plugin-background-input',
      background_level: 'B0',
      method,
      verified,
      complete: raw?.complete === false ? false : undefined,
      partial: raw?.partial === true || undefined,
      sent_chars: Number.isFinite(sent) ? sent : undefined,
      warning_code: raw?.warning_code ? String(raw.warning_code) : undefined,
      focused_hwnd: raw?.focusedHwnd ? Number(raw.focusedHwnd) : undefined,
      side_effects: raw?.side_effects && typeof raw.side_effects === 'object' ? raw.side_effects : {},
    },
    note: `（B0 文本：${method} 已投递${Number.isFinite(sent) ? ` ${sent} 字符` : ''}；${verified ? '回读一致' : '未验证'}${raw?.partial === true ? '；只写入部分文本，不要整段重复，先回读确认' : ''}；先观察/回读，不要重复输入同一段文本。）`,
    unverifiedNote: '',
  }
}

function mapType(raw) {
  if (!raw) return null
  if (raw.ok !== true) {
    if (isPreDeliveryNull(raw)) return null
    return { value: refusalValue(raw, 'background-message', 'B0'), note: '', refusalNote: refusalNote(refusalCode(raw)) }
  }
  return typeSuccess(raw)
}

function mapKey(raw) {
  if (!raw) return null
  noteBackgroundCleanupSuspect(raw, 'backgroundInput:B0')
  if (raw.ok !== true) {
    if (isPreDeliveryNull(raw)) return null
    return { value: refusalValue(raw, 'background-message', 'B0'), note: '', refusalNote: refusalNote(refusalCode(raw)) }
  }
  return {
    value: {
      ok: true,
      effect: 'unverifiable',
      delivery: { mode: 'background-message' },
      route: 'plugin-background-input',
      background_level: 'B0',
      method: 'wm_key',
      complete: raw?.complete === false ? false : undefined,
      warning_code: raw?.warning_code ? String(raw.warning_code) : undefined,
      receiver_destroyed: raw?.receiverDestroyed === true || undefined,
      unreleased: raw?.unreleased === true || undefined,
      key_down_uncertain: raw?.keyDownUncertain === true || undefined,
      partial: raw?.partial === true || undefined,
      focused_hwnd: raw?.focusedHwnd ? Number(raw.focusedHwnd) : undefined,
      side_effects: raw?.side_effects && typeof raw.side_effects === 'object' ? raw.side_effects : {},
    },
    note: '（B0 按键：WM_KEYDOWN/UP 已投递；未移动光标/前台；应用是否处理未验证。）'
      + (raw?.partial === true ? '（只投递了部分按键；不要重复，先 observe。）' : ''),
    unverifiedNote: '',
  }
}

function clickEligible({ tool, snap, args, cfg, extra }) {
  if (!hasExperimentalInput(cfg) || !snap || args?.from_zoom === true) return false
  if (cfg.deliveryMode === 'foreground' || args?.foreground === true) return false
  if (Array.isArray(extra?.modifier) && extra.modifier.length > 0) return false
  if (snap.backend === 'native-dialog' || !hasNoActionableUia(snap)) return false
  if (!['click', 'double_click', 'right_click'].includes(tool)) return false
  const count = Number(extra?.count ?? 1)
  if (tool === 'click' && count !== 1) return false
  if (tool === 'double_click' && count !== 2) return false
  return true
}

/** B1–B3 是真实输入/移窗/阻塞路径：发送前只读检查用户活动；B0（消息/控件）不受影响。 */
async function backgroundActivityGate(client, mode, level) {
  if (!client || typeof client.activity !== 'function') return null
  const startedAt = Date.now()
  const raw = await client.activity({ timeoutMs: 1200 })
    .catch((err) => ({ ok: false, code: 'activity_unavailable', error: String(err?.message || err) }))
  const endedAt = Date.now()
  const activity = classifyActivity(raw, { now: endedAt, probeStartedAt: startedAt })
  const decision = decideForegroundGate(activity, { mode: 'explicit', allowPassiveMove: false })
  if (decision.ok) return null
  const code = decision.code === 'USER_ACTIVE' ? 'user_active'
    : decision.code === 'SECURE_DESKTOP' ? 'secure_desktop'
      : 'activity_unavailable'
  return mapClick({ ok: false, code, delivered: false, userActive: activity.userActive === true }, mode, level)
}

/**
 * 点击路由。返回 null = 不接管（交回 driver）；返回 {value,...} = 已投递/已拒绝。
 * 顺序：显式 B1 → 显式 B2/B3 → B0；B1 遮挡失败不降级到 B2/B3。
 */
export async function tryBackgroundClick({ tool, target, snap, args, cfg, extra = {}, client = defaultClient }) {
  if (!clickEligible({ tool, snap, args, cfg, extra })) return null
  const profile = await probeTarget(target, client)
  if (!profile) return null
  const contract = classifyTarget({ snap, profile })
  if (['uia', 'native-dialog', 'unknown', 'secure', 'uipi', 'unavailable'].includes(contract)) return null
  const point = screenPointOfTarget(target, snap)
  if (!point) return null
  const invasive = allowedInvasive(cfg, snap)
  const count = Number(extra?.count ?? 1)
  const button = tool === 'right_click' ? 'right' : 'left'
  const leftSingle = tool === 'click' && count === 1 && button === 'left'

  // B1：显式开启合成触控，目标为 pointer 契约（或显式 allowedApps + touchWindow）。
  if (cfg.syntheticPointer === 'auto' && invasive && leftSingle
    && (contract === 'pointer' || profile.touchWindow)) {
    return await withRealInputLease('background-input:B1', async () => {
      const gate = await backgroundActivityGate(client, 'synthetic-pointer', 'B1')
      if (gate) return gate
      const raw = await withOwnInjection(() => client.syntheticClick({
        hwnd: Number(target.windowId), pid: Number(target.pid), x: point.x, y: point.y,
      }))
      return mapClick(raw, 'synthetic-pointer', 'B1')
    })
  }

  // B1 promote：普通 message 窗口，单点合成触控（无 anchor）由系统提升为鼠标消息。
  if (cfg.syntheticPointer === 'promote' && invasive && leftSingle && contract === 'message') {
    return await withRealInputLease('background-input:B1', async () => {
      const gate = await backgroundActivityGate(client, 'synthetic-pointer', 'B1')
      if (gate) return gate
      const raw = await withOwnInjection(() => client.syntheticClick({
        hwnd: Number(target.windowId), pid: Number(target.pid), x: point.x, y: point.y, anchor: false,
      }))
      return mapClick(raw, 'synthetic-pointer', 'B1')
    })
  }

  // B2/B3：显式锚定；只支持单次左键。用户显式配置优先于 B0。
  if (leftSingle && invasive) {
    if (cfg.anchoredInput === 'cursor' || cfg.anchoredInput === 'cursor-clip') {
      return await withRealInputLease('background-input:B2', async () => {
        const gate = await backgroundActivityGate(client, 'cursor-anchored', 'B2')
        if (gate) return gate
        const raw = await withOwnInjection(() => client.cursorClick({
          hwnd: Number(target.windowId), pid: Number(target.pid), x: point.x, y: point.y,
          anchor: cfg.anchoredInput === 'cursor-clip' ? 'clip' : 'block',
        }))
        return mapClick(raw, 'cursor-anchored', 'B2')
      })
    }
    if (cfg.anchoredInput === 'window') {
      return await withRealInputLease('background-input:B3', async () => {
        const gate = await backgroundActivityGate(client, 'window-anchored', 'B3')
        if (gate) return gate
        const raw = await withOwnInjection(() => client.windowClick({
          hwnd: Number(target.windowId), pid: Number(target.pid),
          clientX: Number(target.x), clientY: Number(target.y),
        }))
        return mapClick(raw, 'window-anchored', 'B3')
      })
    }
  }

  // B0：只对 message 契约；B1/B2/B3 未配置时。
  if (cfg.backgroundInput === 'auto' && contract === 'message') {
    const raw = await client.postMouse({
      hwnd: Number(target.windowId), pid: Number(target.pid),
      x: point.x, y: point.y, button, count: button === 'right' ? 1 : count,
    })
    return mapClick(raw, 'background-message', 'B0')
  }
  return null
}

/**
 * 文本路由（B0 only）：仅无 UIA 的快照；组合键/前台/from_zoom 不接管。
 * 返回 null = 交回 driver。
 */
export async function tryBackgroundType({ args, snap, cfg, elementIndex = null, target = null, client = defaultClient }) {
  if (cfg?.backgroundInput !== 'auto' || !snap || !hasNoActionableUia(snap)) return null
  if (args?.foreground === true || cfg.deliveryMode === 'foreground' || args?.from_zoom === true) return null
  const text = String(args?.text ?? '')
  if (!text) return null
  const pid = Number(target?.pid ?? snap.pid)
  const hwnd = Number(target?.windowId ?? snap.windowId)
  if (!Number.isFinite(pid) || !Number.isFinite(hwnd)) return null
  const profile = await probeTarget({ pid, windowId: hwnd }, client)
  if (!profile) return null
  const contract = classifyTarget({ snap, profile })
  if (['uia', 'native-dialog', 'unknown', 'secure', 'uipi', 'unavailable'].includes(contract)) return null
  let point = null
  if (elementIndex !== null && elementIndex !== undefined) {
    const entry = snap.entries?.get(Number(elementIndex))
    if (entry) point = screenPointOfTarget({ x: entry.x, y: entry.y }, snap)
  }
  const raw = await client.postText({
    hwnd, pid,
    hasPoint: Boolean(point), x: point?.x ?? 0, y: point?.y ?? 0,
    textB64: Buffer.from(text, 'utf8').toString('base64'),
    append: true,
  })
  return mapType(raw)
}

/**
 * 普通按键路由（B0 only）：组合键一律不接管（继续前台规则）。
 */
export async function tryBackgroundKey({ args, snap, cfg, target = null, client = defaultClient }) {
  if (cfg?.backgroundInput !== 'auto' || !snap || !hasNoActionableUia(snap)) return null
  if (args?.foreground === true || cfg.deliveryMode === 'foreground') return null
  const keyName = String(args?.key ?? '').trim()
  if (!keyName || keyName.includes('+')) return null
  const vk = virtualKeyOf(keyName)
  if (!vk) return null
  const pid = Number(target?.pid ?? snap.pid)
  const hwnd = Number(target?.windowId ?? snap.windowId)
  if (!Number.isFinite(pid) || !Number.isFinite(hwnd)) return null
  const profile = await probeTarget({ pid, windowId: hwnd }, client)
  if (!profile) return null
  const contract = classifyTarget({ snap, profile })
  if (['uia', 'native-dialog', 'unknown', 'secure', 'uipi', 'unavailable'].includes(contract)) return null
  const raw = await client.postKey({ hwnd, pid, vk: vk.vk, extended: vk.extended })
  return mapKey(raw)
}

/** 预热 background-input helper（PTC show 用）；失败静默，实际请求会按需重建。 */
export function warmBackgroundHelper() {
  try { defaultClient.warm?.() } catch { /* ignore */ }
}

/** 停止 helper；computer_stop / 插件重载时调用。 */
export async function stopBackgroundInput() {
  clearProfileCache()
  await defaultClient.stop()
}

/** 同步重载入口：不等待，但清理缓存并尽力结束 helper（保留 restore/shutdown 清理语义）。 */
export function resetBackgroundInput() {
  clearProfileCache()
  void defaultClient.stop().catch(() => undefined)
}
