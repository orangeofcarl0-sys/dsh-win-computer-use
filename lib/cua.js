/**
 * cua.js —— cua-driver 引擎调用封装（facade）。
 *
 * 物理调用与响应归一化已下沉到 lib/driver/：
 *   - driver/transport.js  唯一 spawn + 超时/退出码/非 JSON/contract 分类
 *   - driver/capabilities.js 版本/能力/请求形态/自适应学习
 *   - driver/normalize.js  响应 → 插件内部规范形态
 *   - driver/info.js       驱动信息缓存/诊断
 *
 * 本文件保留原有导出面（CUA_BIN/CUA_SESSION/withSession/cuaCall/cuaDeliver/
 * 分类函数/normalizeMcp），因此 actions/observe/human/ops/keyFallback 不需要改。
 * cuaCall 是唯一的驱动 I/O 收口：请求映射 → transport → 归一化 → 学习。
 */
import { engineRefusal } from './engine.js'
import {
  isBackgroundUnavailable, isForegroundUnavailable, isUipiBlocked,
  isUnverified, deliveryFailure, firstLine, isForegroundPreempted,
} from './classify.js'
import { bringToFrontAndRun } from './foreground.js'
import { foregroundActivityAdmission, probeUserActivity } from './inputGap.js'
import { beginOwnInjection, endOwnInjection, attachContention, ACTIVITY_SETTLE_MS, preemptionPolicyProfile } from './activity.js'
import { withRealInputLease } from './inputCoordinator.js'
import {
  defaultTransport, resolveBin, isSessionEndedText,
} from './driver/transport.js'
import {
  mapRequest, mapToolRequest, learnFromResponse, learnFromError, needsTreeFormatRetry,
} from './driver/capabilities.js'
import { normalizeResponse } from './driver/normalize.js'
import { ensureDriverInfo, resetDriverInfo, configureDriver, driverStatusLine } from './driver/info.js'
import { currentGeneration, recordFastMetric } from './runtimeState.js'
import { currentSystemInputContext } from './systemInput.js'

function generationSendError(actionSent) {
  const err = new Error('[generation_stale] 驱动调用期间会话代次已变化（stop/resume/apply）；本次结果不可信，请重新 screen_observe。')
  err.code = 'GENERATION_STALE'
  err.staleKind = 'generation_stale'
  err.actionSent = actionSent
  return err
}

function assertGeneration(gen, actionSent) {
  if (gen !== currentGeneration()) throw generationSendError(actionSent)
}

/** 驱动二进制路径（模块加载时解析一次）。 */
export {
  isBackgroundUnavailable, isForegroundUnavailable, isUipiBlocked,
  isUnverified, deliveryFailure,
}

export const CUA_BIN = resolveBin()

/**
 * 插件统一的虚拟光标会话 id：所有动作绑定同一会话，
 * 光标主题/运动参数才能稳定生效（会话级）。
 */
export const CUA_SESSION = process.env.CUA_SESSION || `dsh-win-computer-use-${process.pid}`

/** 给动作类调用注入统一会话（观察类只读工具不需要）。 */
export function withSession(args = {}) {
  return { session: CUA_SESSION, ...args }
}

let activeTransport = defaultTransport

/**
 * 测试专用：注入 transport（必须提供 rawCall；可选 runOnce）。
 * 同步重置能力缓存，避免沿用上一套 fake 的能力。
 */
export function __setTransportForTests(transport) {
  activeTransport = transport || defaultTransport
  resetDriverInfo()
}

export function __resetTransportForTests() {
  activeTransport = defaultTransport
  resetDriverInfo()
}

/** apply() 用：按配置重置能力探测（auto|legacy|latest）。 */
export function configureDriverProfile(profile = 'auto') {
  configureDriver({ profile })
}

/** apply() 用：异步预热能力探测；失败不阻塞插件加载。 */
export async function cuaWarmup() {
  await ensureDriverInfo({ transport: activeTransport }).catch(() => undefined)
}

/** status/诊断用：一行驱动信息（失败也返回可读文本）。 */
export async function cuaDriverStatus() {
  const info = await ensureDriverInfo({ transport: activeTransport }).catch(() => null)
  return driverStatusLine(info)
}

/** 动作层用：读取能力对象（未知时返回保守默认，drag 会走私有 helper）。 */
export async function cuaDriverCapabilities() {
  return (await ensureDriverInfo({ transport: activeTransport })).caps
}

/**
 * 当前是否使用真实默认 transport（非测试注入）。actions/ops 用它决定是否启用
 * 真实桌面活动准入；单元测试的 fake transport 不触发真实 PowerShell 探针。
 */
export function isRealDriverTransport() {
  return activeTransport === defaultTransport
}

/** 只有真正进入系统输入队列/真实指针的调用才登记自有注入窗口（B0/UIA 不计）。 */
function isOwnInjectionCall(tool, args) {
  if (tool === 'bring_to_front') return true
  if (!args || typeof args !== 'object') return false
  const mode = String(args.delivery_mode || '').toLowerCase()
  if (mode === 'foreground' && ['click', 'drag', 'scroll', 'type_text', 'press_key', 'hotkey'].includes(tool)) return true
  if ((tool === 'move_cursor' || tool === 'hover') && args.scope === 'desktop') return true
  return false
}

const STRUCTURED_VALUE_TOOLS = new Set([
  'click', 'drag', 'type_text', 'set_value', 'press_key', 'hotkey', 'scroll',
  'move_cursor', 'bring_to_front', 'invoke_menu', 'clipboard_read', 'clipboard_write',
  'verify_state', 'list_apps', 'launch_app', 'start_session', 'end_session',
  'set_agent_cursor_theme',
])

/** 只读预测：该 cuaCall 是否会走真实输入/前台（用于进程内租约；不改变请求参数）。 */
function mayUseRealInputCall(tool, args) {
  if (tool === 'bring_to_front') return true
  if (!args || typeof args !== 'object') return false
  const mode = String(args.delivery_mode || '').toLowerCase()
  if (mode === 'foreground' && ['click', 'drag', 'scroll', 'type_text', 'press_key', 'hotkey'].includes(tool)) return true
  if ((tool === 'move_cursor' || tool === 'hover') && args.scope === 'desktop') return true
  return false
}

/**
 * 调用一个 cua-driver 工具（带会话自愈、请求映射、响应归一化）。
 * 真实输入/前台类调用自动进入进程内 real-input lease（可重入）；
 * 普通后台读/写不占该租约，可并行。
 * @param {string} tool - 工具名，如 'get_window_state' / 'click'
 * @param {object} args - 参数对象
 * @returns {Promise<any>} 归一化后的结果（未知字段保留）
 */
export async function cuaCall(tool, args = {}, opts = {}) {
  if (isRealDriverTransport() && mayUseRealInputCall(tool, args)) {
    return withRealInputLease(`driver:${tool}`, () => cuaCallInner(tool, args, opts))
  }
  return cuaCallInner(tool, args, opts)
}

async function cuaCallInner(tool, args = {}, opts = {}) {
  const requestGeneration = currentGeneration()
  // 直接走 cuaCall 的前台/激活入口（computer_activate / app_launch bring_to_front /
  // 私有拖拽前置）必须在任何耗时的驱动能力探测/MCP 启动之前做活动准入：
  // 否则冷启动等待会让“刚发生的用户输入”变老，从而错误放行。
  if (tool === 'bring_to_front' && opts?.noActivityGate !== true && isRealDriverTransport()) {
    const targetHwnd = args?.window_id ?? args?.target?.window_id ?? null
    const gate = await foregroundActivityAdmission({
      probe: opts?.activityProbe,
      targetHwnd,
      mode: 'explicit',
      label: '窗口前置',
    })
    if (!gate.ok) {
      return {
        ok: false, effect: 'refused', code: gate.code, reason: gate.result,
        message: gate.result, delivered: false,
        user_preempted: gate.code === 'USER_ACTIVE',
      }
    }
  }
  const info = await ensureDriverInfo({ transport: activeTransport })
  assertGeneration(requestGeneration, false)
  const caps = info.caps
  // 0.87+ MCP daemon 拒绝同一连接上的并发 tools/call（A turn is in progress）；
  // 在首次请求前按版本启用 transport 串行化（0.52 保持并发按 id 配对）。
  if (caps.serializeMcp && typeof activeTransport.setSerialize === 'function') {
    activeTransport.setSerialize(true)
  }
  const mappedCall = mapToolRequest(tool, args, caps)
  const mappedTool = mappedCall.tool
  const mapped = mapRequest(mappedTool, mappedCall.args, caps, CUA_SESSION)
  const rawCall = async (t, a, o = {}) => {
    const callOpts = { ...(o || {}) }
    // transport 级发送边界守卫：在 MCP/CLI 队列获得发送权后、真正写请求前复查用户活动/前台；
    // 调用方的早期准入（noActivityGate）不能代替这道守卫。
    const guardNeeded = isRealDriverTransport() && mayUseRealInputCall(t, a) && callOpts.skipPreSendGuard !== true
    if (guardNeeded) {
      callOpts.preSendGuard = async () => {
        const targetHwnd = a?.window_id ?? a?.target?.window_id ?? null
        const isBring = t === 'bring_to_front'
        const guardProfile = preemptionPolicyProfile(opts?.preemptionPolicy)
        const gate = await foregroundActivityAdmission({
          probe: callOpts.activityProbe,
          targetHwnd,
          mode: 'explicit',
          label: isBring ? '窗口前置' : `发送前:${t}`,
          settleMs: guardProfile.preSendSettleMs,
          ...(guardProfile.allowWhileUserActive ? { allowWhileUserActive: true } : {}),
          ...(guardProfile.preSendWaitMs !== undefined ? { waitMs: guardProfile.preSendWaitMs } : {}),
        })
        if (!gate.ok) return { ok: false, value: refusalFromActivity(gate) }
        if (!isBring && targetHwnd !== null && targetHwnd !== undefined
          && Number(gate.activity?.foregroundHwnd) !== Number(targetHwnd)) {
          const reason = `目标窗口不再是前台（当前前台 hwnd=${gate.activity?.foregroundHwnd ?? 'unknown'}）；已让出，未发送`
          const value = { ok: false, effect: 'refused', code: 'FOREGROUND_PREEMPTED', reason, message: reason, delivered: false }
          attachContention(value, {
            userActive: false, userPreempted: true,
            foregroundBefore: callOpts.foregroundBefore ?? null,
            foregroundAfter: gate.activity?.foregroundHwnd ?? null,
            realPointerMoved: false,
          })
          return { ok: false, value }
        }
        return { ok: true }
      }
    }
    if (isOwnInjectionCall(t, a)) {
      callOpts.onSendStart = () => beginOwnInjection()
      callOpts.onSendEnd = (ev) => endOwnInjection(ev)
    }
    return activeTransport.rawCall(t, a, callOpts)
  }
  try {
    assertGeneration(requestGeneration, false)
    const raw = await rawCall(mappedTool, mapped, opts)
    assertGeneration(requestGeneration, null)
    // 先校准（frameSpace 必须在元素转换前确定），再归一化；只在 raw 上学习能力，
    // 归一化结果只用于 retry 判断（避免把“补算的 screenshot_frame”误当驱动能力）。
    learnFromResponse(caps, tool, raw)
    let value = normalizeResponse(tool, raw, caps)
    if (needsTreeFormatRetry(value) && caps.treeFormat !== false && mapped.tree_format === undefined) {
      // 极端情况：调用方显式去掉了 tree_format，而驱动默认 markdown。只读重试一次。
      assertGeneration(requestGeneration, false)
      const retry = await rawCall(mappedTool, { ...mapped, tree_format: 'elements' }, opts)
      assertGeneration(requestGeneration, null)
      learnFromResponse(caps, tool, retry)
      value = normalizeResponse(tool, retry, caps)
    }
    return value
  } catch (err) {
    if (err?.staleKind === 'generation_stale') throw err
    if (tool !== 'start_session' && (err?.kind === 'session_ended' || isSessionEndedText(err?.message))) {
      assertGeneration(requestGeneration, null)
      await rawCall('start_session', { session: CUA_SESSION }).catch(() => undefined)
      assertGeneration(requestGeneration, null)
      const raw = await rawCall(mappedTool, mapped, opts)
      assertGeneration(requestGeneration, null)
      learnFromResponse(caps, tool, raw)
      return normalizeResponse(tool, raw, caps)
    }
    // 旧驱动不认识 tree_format：学习后去掉该字段重试一次（只读观察，安全）。
    if (tool === 'get_window_state' && mapped.tree_format !== undefined
      && learnFromError(caps, tool, err)) {
      assertGeneration(requestGeneration, null)
      const { tree_format: _drop, ...noFormat } = mapped
      const raw = await rawCall(mappedTool, noFormat, opts)
      assertGeneration(requestGeneration, null)
      learnFromResponse(caps, tool, raw)
      return normalizeResponse(tool, raw, caps)
    }
    // transport 发送前守卫生效：按结构化拒绝回执返回（not_sent/not_sent userActive），绝不重试/升级。
    if (err?.kind === 'pre_send_rejected' && err.value && typeof err.value === 'object') {
      return normalizeResponse(tool, err.value, caps)
    }
    // 驱动以非零退出返回的结构化拒绝：动作类当回执值，参与投递升级；
    // 观察类仍抛出，让 observe/zoom 的降级链正常工作。
    if (err?.value && typeof err.value === 'object'
      && err.kind !== 'contract_mismatch' && STRUCTURED_VALUE_TOOLS.has(tool)) {
      return normalizeResponse(tool, err.value, caps)
    }
    learnFromError(caps, tool, err)
    throw err
  }
}

/**
 * 带投递模式的引擎调用（三级升级链，deliveryMode='auto' 时生效）：
 *   L1 background（UIA / PostMessage，不抢焦点）；
 *   L2 foreground（驱动自带 activate→act→restore）——L1 被拒后自动重试；
 *   L3 bring_to_front（AttachThreadInput 绕 Windows 前台锁）→ L2 重试 → 恢复原前台。
 * L3 触发条件（两类）：
 *   a. L2 明确前置失败（foreground_unavailable——press_key/hotkey 类有前置校验）；
 *   b. L2 返回 unverifiable 回执且工具为指针/滚轮类（click/scroll/drag）——SendInput
 *      已进系统队列但可能打到错误前台（窗口非前台时不报错、静默打空），前置绕锁重试。
 * L3 结束后必须恢复原前台（previous_fg_hwnd 回写）。hotkey 的 XAML 先验拒绝
 * （无 UIA 加速键）不升级——重试同样会被拒绝。
 * 非 auto 模式保持两级：background / foreground（forceForeground）。
 * @returns {Promise<{value:any, note:string}>} note 为升级说明（无升级为 ''）
 */
const UNVERIFIED_ESCALATE_TOOLS = new Set(['click', 'scroll', 'drag'])

/**
 * 后台回执是否表明驱动已执行 UIA 动作（只是没有读回效果）。
 * 0.52.13 实测 WPF 坐标点击后台走 accessibility hit-test/Invoke，返回
 * `{effect:"unverifiable", route:"accessibility"}` 且按钮已响应；再做 L3
 * 前台重试会把同一点击执行两次（clicks 0→2）。
 */
function backgroundInvokedViaAccessibility(value) {
  const route = value && typeof value === 'object' ? String(value.route || '').toLowerCase() : ''
  return route === 'accessibility' || route === 'uia'
}

/**
 * unverifiable 的后台指针/滚轮结果是否值得前台重试。
 * element_token 与 accessibility/uia 路由都是已真正发送的离散动作；
 * 驱动无法读回效果只表示 unverifiable，不代表未送达。对此类动作再做 L3
 * 会把同一点击/滚动执行两次（实测默认 deliveryMode=auto 重复提交/双击）。
 * 其余后台路由（如 synthetic_events）保留 L3 兜底。
 */
function unverifiedEscalationAllowed(tool, payload, value) {
  if (!UNVERIFIED_ESCALATE_TOOLS.has(tool)) return false
  if (payload && payload.element_token) return false
  if (backgroundInvokedViaAccessibility(value)) return false
  return true
}

/**
 * 0.87+ 前台输入预激活：驱动 type_text 的 foreground 路径在目标窗口原本不是
 * 前台时激活后立即 SendInput，实测 WPF 会丢首字符（"BG-OK" → "G-OK"）。
 * 先 bring_to_front，再发一次前台输入，结束后恢复原前台（与强制前台指针同流程）。
 */
const PREEMPTED_NOTE = '\n（前台已被用户/其他程序切换：动作可能已发送但未验证；未恢复旧前台、未自动重试；请先 screen_observe 确认当前界面，不要重复动作。）'

function refusalFromActivity(gate) {
  const value = {
    ok: false,
    effect: 'refused',
    code: gate.code,
    reason: gate.result,
    message: gate.result,
    delivered: false,
    ...(gate.code === 'USER_ACTIVE' || gate.code === 'FOREGROUND_CONTENDED' ? { userActive: true } : {}),
  }
  attachContention(value, {
    userActive: gate.code === 'USER_ACTIVE' || gate.code === 'FOREGROUND_CONTENDED',
    foregroundBefore: gate.activity?.foregroundHwnd ?? null,
    foregroundAfter: gate.activity?.foregroundHwnd ?? null,
    realPointerMoved: false,
  })
  return value
}

async function preflightForegroundInput(tool, payload, call, label, probe = null, rawProbe = null, preemptionPolicy = 'stealth') {
  const result = await bringToFrontAndRun({ tool, payload, call, label, mode: 'preflight', probe, rawProbe, preemptionPolicy })
  if (result.activationFailed) throw activationFailedError(result.reason)
  if (result.escalate) return escalateViaBringToFront(tool, payload, call, { priorMaybeSent: false, probe, rawProbe, preemptionPolicy })
  return result
}

export async function cuaDeliver(tool, payload, deliveryMode, opts = {}) {
  const force = opts.forceForeground || deliveryMode === 'foreground'
  const realGate = typeof opts.activityProbe === 'function'
    || (typeof opts.call !== 'function' && isRealDriverTransport())
  const started = Date.now()
  // 前景足迹指标（P0）：交付模式由 settleAction 记入 deliveryLayers；这里记录前台动作耗时，
  // 用于后续比较适配器/UIA 语义模式对真实输入占用的影响（仅计数，不含参数/正文）。
  const run = () => (force && realGate)
    ? withRealInputLease(`foreground:${tool}`, () => cuaDeliverImpl(tool, payload, deliveryMode, opts))
    : cuaDeliverImpl(tool, payload, deliveryMode, opts)
  const out = await run()
  try {
    const mode = out?.value && typeof out.value === 'object' ? out.value?.delivery?.mode : null
    if (mode === 'foreground') {
      recordFastMetric('foregroundActions')
      recordFastMetric('foregroundMs', Math.max(0, Date.now() - started))
    }
  } catch { /* 指标失败不影响动作结果 */ }
  return out
}

async function cuaDeliverImpl(tool, payload, deliveryMode, opts = {}) {
  const requestGeneration = currentGeneration()
  const profile = preemptionPolicyProfile(opts.preemptionPolicy)
  const baseCall = opts.call ?? cuaCall
  // 把 preemptionPolicy 透传到驱动调用 opts（preSendGuard 用）；外部注入的 call 多收一个参数无影响。
  const call = (t, a, o = {}) => baseCall(t, a, { preemptionPolicy: profile.policy, ...o })
  const force = opts.forceForeground || deliveryMode === 'foreground'
  // 真实活动准入：生产路径默认启用；测试注入 opts.call 时默认跳过（可用 opts.activityProbe 显式注入）。
  const gateProbe = typeof opts.activityProbe === 'function' ? opts.activityProbe : undefined
  const gateEnabled = gateProbe !== undefined || (typeof opts.call !== 'function' && isRealDriverTransport())
  const rawProbeForForeground = gateEnabled ? () => probeUserActivity({ probe: gateProbe }) : null
  const profileWaitMs = profile.waitMs !== undefined
    ? profile.waitMs
    : (gateProbe === undefined ? 1400 : 0)
  const foregroundGateProfileOpts = profile.allowWhileUserActive ? { allowWhileUserActive: true } : {}
  const probeForForeground = gateEnabled
    ? async () => {
        const g = await foregroundActivityAdmission({
          probe: gateProbe,
          targetHwnd: payload.window_id ?? null,
          mode: 'explicit',
          label: '发送前',
          waitMs: profileWaitMs,
          ...foregroundGateProfileOpts,
        })
        if (g.ok && g.activity) return g.activity
        if (g.activity && g.activity.ok === true) {
          return { ...g.activity, code: g.code, error: g.result, userActive: true, deliberateActive: true }
        }
        return g.activity || { ok: false, code: g.code, error: g.result }
      }
    : null
  const admit = async (mode, label) => {
    if (!gateEnabled) return { ok: true, skipped: true }
    return foregroundActivityAdmission({
      probe: gateProbe,
      targetHwnd: payload.window_id ?? null,
      mode,
      label,
      ...(profile.waitMs !== undefined ? { waitMs: profile.waitMs } : {}),
      ...foregroundGateProfileOpts,
    })
  }
  const yieldOrRefuse = (gate, priorValue, priorMaybeSent) => {
    if (!priorMaybeSent) return { value: refusalFromActivity(gate), note: '' }
    const prior = priorValue ?? { effect: 'unverifiable', delivery: { mode: 'background' } }
    attachContention(prior, {
      userActive: gate.code === 'USER_ACTIVE' || gate.code === 'FOREGROUND_CONTENDED',
      foregroundBefore: gate.activity?.foregroundHwnd ?? null,
      foregroundAfter: gate.activity?.foregroundHwnd ?? null,
    })
    return {
      value: prior,
      note: `\n（用户活动/前台争用阻止自动前台升级：${gate.code}；本次未发送前台重试；后台结果未验证，可能已发送，请先 screen_observe 确认，不要重复动作。）`,
    }
  }
  // 显式前台：任何 driver 调用/前置激活/能力探测之前先做活动准入；用户活跃时零派发。
  // 注意不能先 await cuaDriverCapabilities()/MCP 启动再准入，否则冷启动耗时会把刚发生的
  // 用户输入“变老”到阈值外而误放行。
  if (force) {
    const gate = await admit('explicit', tool === 'type_text' ? '输入' : tool === 'press_key' || tool === 'hotkey' ? '按键' : foregroundLabel(tool))
    if (!gate.ok) return { value: refusalFromActivity(gate), note: '' }
  }
  // 仅真实驱动路径探测能力；测试注入 opts.call 时不触发驱动探测（可用 opts.caps 显式覆盖）。
  const caps = opts.caps ?? (opts.call ? null : await cuaDriverCapabilities().catch(() => null))
  const foregroundInputPreflight = caps?.typeTextPreflight === true && tool === 'type_text'
  const hasWindowTarget = Boolean(payload.pid
    && payload.window_id !== undefined && payload.window_id !== null)
  // 强制前台指针动作先前置、只执行一次；不要走“失败后重试”，否则会点/拖两遍。
  if (force && UNVERIFIED_ESCALATE_TOOLS.has(tool) && payload.pid
    && payload.window_id !== undefined && payload.window_id !== null) {
    return preflightForegroundAction(tool, payload, call, probeForForeground, rawProbeForForeground, profile.policy)
  }
  // 0.87+ 强制前台输入同样先前置激活，避免驱动内部激活时序丢首字符。
  if (force && foregroundInputPreflight && hasWindowTarget) {
    return preflightForegroundInput(tool, payload, call, '输入', probeForForeground, rawProbeForForeground, profile.policy)
  }
  // 直接强制前台调用（无 preflight 的 hotkey/type/无窗口目标等）：能力探测后、
  // 真正发送前再复查一次，避免能力探测/MCP 冷启动期间用户开始操作被漏掉。
  if (force) {
    const gate = await admit('explicit', tool === 'type_text' ? '输入' : tool === 'press_key' || tool === 'hotkey' ? '按键' : foregroundLabel(tool))
    if (!gate.ok) return { value: refusalFromActivity(gate), note: '' }
  }
  let value
  try {
    assertGeneration(requestGeneration, false)
    value = await call(tool, { ...payload, delivery_mode: force ? 'foreground' : 'background' })
    assertGeneration(requestGeneration, null)
  } catch (err) {
    if (err?.staleKind === 'generation_stale') throw err
    // 注入的 call（测试）或旧路径可能把结构化拒绝当异常抛出：先还原成回执值。
    if (err?.value && typeof err.value === 'object' && err.kind !== 'contract_mismatch') {
      value = err.value
    } else {
      const msg = String(err?.message || err)
      if (!force || !/foreground_unavailable|foreground unavailable/i.test(msg)) throw err
      value = { error: msg }
    }
  }
  // 强制前台也可能被 Windows 前台锁拒绝（尤其是另存为/覆盖确认对话框）。
  // 旧实现 force 时直接返回，模型只能看到 foreground_unavailable 并反复重试。
  // 这里补一次 L3：先复查活动 → bring_to_front 精确到 pid+window_id → 前台重试 → CAS 恢复原前台。
  const pointerTool = tool === 'click' || tool === 'drag' || tool === 'scroll'
  if (force && isForegroundPreempted(value)) {
    attachContention(value, { userPreempted: true, foregroundPreempted: true })
    if (pointerTool) attachContention(value, { realPointerMoved: true })
    return { value, note: PREEMPTED_NOTE }
  }
  if (force && isForegroundUnavailable(value)
    && payload.pid && payload.window_id !== undefined && payload.window_id !== null) {
    const gate = await admit('explicit', foregroundLabel(tool))
    if (!gate.ok) return { value: refusalFromActivity(gate), note: '' }
    return escalateViaBringToFront(tool, payload, call, { probe: probeForForeground, rawProbe: rawProbeForForeground, preemptionPolicy: profile.policy })
  }
  // 非独占语义回退（插件侧 UIA Pattern 等）：仅当驱动 L1 明确未发送（background_unavailable）
  // 时尝试；返回 null 表示不适用/未发送，继续原 L2/L3 投递链；返回 value 表示已接管
  // （包括已派发但 unverifiable —— 由回退方负责不重试、不升级）。
  if (!force && isBackgroundUnavailable(value) && typeof opts.nonExclusiveFallback === 'function') {
    let alt = null
    try {
      alt = await opts.nonExclusiveFallback({ tool, payload, prior: value })
    } catch {
      alt = null
    }
    assertGeneration(requestGeneration, false)
    if (alt && alt.value !== undefined) return { value: alt.value, note: alt.note || '' }
  }
  if (force || deliveryMode !== 'auto') {
    if (force && pointerTool && value && typeof value === 'object' && !deliveryFailure(value)) {
      attachContention(value, { realPointerMoved: true })
    }
    return { value, note: '' }
  }
  if (isForegroundPreempted(value)) {
    attachContention(value, { userPreempted: true, foregroundPreempted: true })
    return { value, note: PREEMPTED_NOTE }
  }
  if (!isBackgroundUnavailable(value)) {
    if (isForegroundUnavailable(value)) {
      return { value, note: `\n（前台投递被 Windows 前台锁拦截：${firstLine(value)}）` }
    }
    if (isUnverified(value) && payload.pid && unverifiedEscalationAllowed(tool, payload, value)) {
      const auth = await escalationGate(tool, payload, 'unverified')
      if (!auth.ok) {
        return {
          value,
          note: `\n（系统输入策略阻止自动前台升级：${auth.reason || auth.code}；本次未发送前台重试；后台结果未验证，请先 screen_observe 确认，不要重复动作。）`,
        }
      }
      return await withRealInputLease('自动前台升级', async () => {
        const gate = await admit('auto-escalation', '自动前台升级')
        if (!gate.ok) return yieldOrRefuse(gate, value, true)
        return escalateViaBringToFront(tool, payload, call, { priorValue: value, priorMaybeSent: true, probe: probeForForeground, rawProbe: rawProbeForForeground, preemptionPolicy: profile.policy })
      })
    }
    return { value, note: '' }
  }
  // L2: background 被拒 → foreground 重试（驱动自带激活+恢复）。
  // systemInput 策略在升级真正发生前判定：deny 禁止自动升级；ask 按会话询问；
  // 策略通过后整段升级链持有真实输入租约，并在租约内复查用户活动/前台。
  const l2Auth = await escalationGate(tool, payload, 'background_unavailable')
  if (!l2Auth.ok) throw systemInputPolicyError(l2Auth)
  return await withRealInputLease('自动前台升级', async () => {
    const l2Gate = await admit('auto-escalation', '自动前台升级')
    if (!l2Gate.ok) return yieldOrRefuse(l2Gate, value, false)
    // 0.87+ type_text：L2 前台重试先 bring_to_front 再输入并恢复原前台，
    // 避免驱动内部“激活后立即 SendInput”在 WPF 上丢首字符（"BG-OK"→"G-OK"）。
    if (foregroundInputPreflight && hasWindowTarget) {
      assertGeneration(requestGeneration, false)
      const r = await preflightForegroundInput(tool, payload, call, '输入', probeForForeground, rawProbeForForeground, profile.policy)
      const inner = String(r.note || '').trim().replace(/^（/, '').replace(/）$/, '')
      return {
        value: r.value,
        note: `\n（后台投递不可用 → 已前台重试一次：${inner}）`,
      }
    }
    // driver 的拒绝可能以非 JSON 退出（rawCall 抛错）表达——规范化为 {error} 参与升级链判定。
    assertGeneration(requestGeneration, false)
    value = await call(tool, { ...payload, delivery_mode: 'foreground' })
      .catch((e) => {
        if (e?.staleKind === 'generation_stale') throw e
        // 超时 = 结果未知；不要降级成普通 refusal，交给 wrap 的 timeoutReceipt。
        if (e?.kind === 'timeout') throw e
        return { error: String((e && e.message) || e) }
      })
    assertGeneration(requestGeneration, null)
    if (pointerTool && value && typeof value === 'object' && !deliveryFailure(value)) {
      attachContention(value, { realPointerMoved: true })
    }
    if (isForegroundPreempted(value)) {
      attachContention(value, { userPreempted: true, foregroundPreempted: true })
      return { value, note: PREEMPTED_NOTE }
    }
    if (!isForegroundUnavailable(value)) {
      if (isUnverified(value) && payload.pid && unverifiedEscalationAllowed(tool, payload, value)) {
        const auth = await escalationGate(tool, payload, 'unverified')
        if (!auth.ok) {
          return {
            value,
            note: `\n（系统输入策略阻止自动前台升级：${auth.reason || auth.code}；本次未发送前台重试；结果未验证，请先 screen_observe 确认，不要重复动作。）`,
          }
        }
        const l3Gate = await admit('auto-escalation', '自动前台升级')
        if (!l3Gate.ok) return yieldOrRefuse(l3Gate, value, true)
        return escalateViaBringToFront(tool, payload, call, { priorValue: value, priorMaybeSent: true, probe: probeForForeground, rawProbe: rawProbeForForeground, preemptionPolicy: profile.policy })
      }
      return { value, note: '\n（后台投递不可用 → 已前台重试一次，驱动已恢复原前台焦点）' }
    }
    // L3: 前台锁拦截 → 活动复查 → bring_to_front 绕锁 → 前台重试 → 恢复原前台
    if (tool === 'hotkey' || !payload.pid) {
      // hotkey 的 XAML 先验拒绝重试同样失败；无窗口目标（scope=desktop）无锁可绕
      return { value, note: `\n（前台投递被前台锁拦截：${firstLine(value)}）` }
    }
    const l3Gate = await admit('auto-escalation', '自动前台升级')
    if (!l3Gate.ok) return yieldOrRefuse(l3Gate, value, false)
    return escalateViaBringToFront(tool, payload, call, { priorMaybeSent: false, probe: probeForForeground, rawProbe: rawProbeForForeground, preemptionPolicy: profile.policy })
  })
}

/** 系统输入严格前置失败：尚未发送任何输入，actionSent=false / not_sent。 */
function activationFailedError(reason) {
  const detail = reason ? `目标窗口前置激活失败（${reason}）` : '目标窗口前置激活失败'
  const err = new Error(`[system_input_activation_failed] ${detail}；本次未发送输入。请先确认目标窗口/前台状态，再重新 screen_observe 后重试。`)
  err.code = 'SYSTEM_INPUT_ACTIVATION_FAILED'
  err.actionSent = false
  err.dispatchStatus = 'not_sent'
  err.retry = 'reobserve'
  return err
}

/** 系统输入策略在升级前拒绝：零派发，保留快照与批准缓存。 */
function systemInputPolicyError(auth) {
  const code = auth?.code || 'policy_system_input_denied'
  const reason = auth?.reason || `[${code}] 系统输入策略拒绝了自动前台升级；本次未发送。`
  const err = new Error(reason)
  err.code = code
  err.actionSent = false
  err.dispatchStatus = 'not_sent'
  err.retry = 'never'
  return err
}

async function escalationGate(tool, payload, cause) {
  const context = currentSystemInputContext()
  if (!context || typeof context.authorizeEscalation !== 'function') return { ok: true }
  try {
    return await context.authorizeEscalation({ driverTool: tool, cause })
  } catch (err) {
    return {
      ok: false,
      code: 'policy_approval_unavailable',
      reason: `[policy_approval_unavailable] 系统输入升级授权失败：${String(err?.message || err).slice(0, 160)}`,
    }
  }
}

function foregroundLabel(tool) {
  return tool === 'drag' ? '拖拽' : tool === 'scroll' ? '滚动' : '点击'
}

/**
 * 强制前台指针动作的专用前置：先 bring_to_front，再只执行一次，最后恢复原前台。
 * 前置明确失败且尚未发送输入时返回 [system_input_activation_failed]，不发送动作。
 */
async function preflightForegroundAction(tool, payload, call, probe = null, rawProbe = null, preemptionPolicy = 'stealth') {
  const label = foregroundLabel(tool)
  const result = await bringToFrontAndRun({ tool, payload, call, label, mode: 'preflight', probe, rawProbe, preemptionPolicy })
  if (result.activationFailed) throw activationFailedError(result.reason)
  if (result.escalate) return escalateViaBringToFront(tool, payload, call, { priorMaybeSent: false, probe, rawProbe, preemptionPolicy })
  return result
}

async function escalateViaBringToFront(tool, payload, call, opts = {}) {
  const result = await bringToFrontAndRun({
    tool, payload, call, mode: 'escalate', probe: opts.probe ?? null, rawProbe: opts.rawProbe ?? null,
    preemptionPolicy: opts.preemptionPolicy ?? 'stealth',
  })
  if (result.activationFailed) {
    if (opts.priorMaybeSent) {
      // 此前 L1/L2 结果未验证（可能已发送）：不得误标 not_sent，保留原回执语义。
      return {
        value: opts.priorValue ?? { effect: 'unverifiable', delivery: { mode: 'background' } },
        note: `\n（系统输入严格前置失败：${result.reason}；本次未发送前台重试；此前投递结果未验证，可能已发送，请先 screen_observe，不要重复动作。）`,
      }
    }
    throw activationFailedError(result.reason)
  }
  return result
}

/**
 * 归一化 MCP 形状的返回：若结果带 content 数组（[{type:'text',text}]），
 * 提取文本拼接；否则原样返回。cuaCall 已用 driver/normalize 解包结构化 JSON；
 * 这里保留给 receipt/旧调用方，语义不变。
 */
export function normalizeMcp(value) {
  if (value && Array.isArray(value.content)) {
    const texts = value.content
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
    if (texts.length > 0) return texts.join('\n')
  }
  return value
}
