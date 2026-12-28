/**
 * pipeline.js —— 工具执行统一管线：stop 锁存 → 未知参数 → guard → 策略 → 重复抑制 →
 * 实现 → 注记；超时/异常回执与 PTC rejection 投影。createPipeline 由 index 组合根调用。
 */
import { runWithRuntime, currentGeneration, inputCleanupSuspect, describeInputCleanupSuspect } from './runtimeState.js'
import { runTool as runTrajectoryTool } from './trajectory.js'
import { getSnapshot, markConsumed, markSuspect, clearSnapshot } from './snapshot.js'
import { ACTION_META, timeoutReceipt } from './receipt.js'
import { authorizeAction } from './authorize.js'
import { guard } from './guard.js'
import { checkRepeat, noteObserveChange } from './loopGuard.js'
import { PtcError, receiptToPtcError } from './ptc/protocol.js'
import { cuaCall } from './cua.js'
import { gate as opsGate } from './ops.js'
import { INPUT_MUTATION_TOOLS } from './toolCatalog.js'
import { clearPasswordScanCache } from './passwordScan.js'
import { runWithSystemInputContext } from './systemInput.js'
import { evaluateSystemInputEscalation, resolvePolicyDecision } from './policy.js'

/** 常见参数误用的通用纠正提示（只在拒绝回执里出现，不改变参数/目标）。 */
const PARAM_HINTS = {
  screen_zoom: 'screen_zoom 只接受 pid/window_id/x1/y1/x2/y2；示例 {window_id,x1:0,y1:0,x2:400,y2:300}；x2-x1 ≤500。',
  computer_activate: 'computer_activate 只接受 window_id/pid；它本身就是前台，不需要 foreground。',
  computer_key: 'computer_key 只接受 key/snapshot_id/foreground；pid/window_id 由当前快照绑定；要换窗口先 screen_observe。',
  computer_click: 'computer_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_double_click: 'computer_double_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_right_click: 'computer_right_click 只接受 element/x/y/snapshot_id/foreground/from_zoom/relative/modifier/count；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_type: 'computer_type 只接受 text/element/foreground/snapshot_id；窗口由当前快照绑定，不要传 window_id/pid。',
  computer_scroll: 'computer_scroll 只接受 direction/amount/element/foreground/snapshot_id；窗口由当前快照绑定，不要传 window_id/pid。',
  screen_observe: 'screen_observe 只接受 window/window_id/mode/query/maxElements/force；pid 请用 window 或 window_id。',
}

export function createPipeline({ ctx, cfg, opsState, getAllowedParamNames = () => new Map() }) {
  /**
   * 超时后的廉价上下文：等 500ms 让“延迟生效”的模态有机会关闭，再用 2s 上限
   * list_windows 判断目标是否已消失、同 pid 是否出现新对话框。
   */
  async function timeoutContextFor() {
    const snap = getSnapshot()
    await new Promise((resolve) => setTimeout(resolve, 500))
    const list = await cuaCall('list_windows', {}, { timeoutMs: 2000 }).catch(() => null)
    const wins = Array.isArray(list?.windows) ? list.windows : []
    const targetGone = Boolean(snap && wins.length > 0
      && !wins.some((w) => Number(w.window_id) === Number(snap.windowId)))
    const candidates = snap && !targetGone ? wins
      .filter((w) => Number(w.pid) === Number(snap.pid)
        && Number(w.window_id) !== Number(snap.windowId)
        && String(w.title || '').trim()
        && w.is_on_screen !== false)
      .sort((a, b) => (Number(b.z_index) || 0) - (Number(a.z_index) || 0))
      .slice(0, 3)
      .map((w) => ({ window_id: w.window_id, title: w.title })) : []
    return { targetGone, candidates }
  }

  /**
   * 统一守卫/策略/重复抑制管线。
   * rethrow=false：现有工具的回执语义（错误 → {ok:false,result}）。
   * rethrow=true：PTC 外壳用（错误 → PtcError），让 PTC 里的 tools.computer_cua reject。
   */
  const runGuarded = async (toolName, args, exec, impl, { rethrow = false } = {}) => {
    const requestGeneration = currentGeneration()
    // stop/resume 自身会推进代次；dispatcher 外壳由内层工具各自校验，不在此判旧。
    const generationBoundary = toolName === 'computer_stop' || toolName === 'computer_resume'
      || toolName === 'computer_do' || toolName === 'computer_batch'
    const generationStaleError = (actionSent) => {
      const err = new Error('[generation_stale] 动作执行期间会话代次已变化（stop/resume/apply）；本次结果不可信，请重新 screen_observe。')
      err.code = 'GENERATION_STALE'
      err.staleKind = 'generation_stale'
      err.actionSent = actionSent
      return err
    }
    const generationStaleReceipt = (actionSent) => {
      clearSnapshot()
      const code = 'GENERATION_STALE'
      const meta = {
        actionSent,
        dispatchStatus: actionSent === false ? 'not_sent' : 'possibly_sent',
        retry: 'reobserve',
        code,
        staleKind: 'generation_stale',
      }
      if (rethrow) {
        const err = new PtcError(code, '[generation_stale] 动作执行期间会话代次已变化（stop/resume/apply）；请重新 screen_observe 后再操作。', meta)
        throw err
      }
      const out = { ok: false, result: '✗ [generation_stale] 动作执行期间会话代次已变化（stop/resume/apply）；本次结果作废，请重新 screen_observe。' }
      out[ACTION_META] = meta
      return out
    }
    const failureMeta = (code) => ({
      actionSent: false,
      dispatchStatus: 'not_sent',
      retry: /REPEAT|SNAPSHOT|OBSERVE/i.test(String(code)) ? 'reobserve' : 'never',
      code,
    })
    const fail = (code, message, details = undefined) => {
      const base = failureMeta(code)
      const meta = {
        ...base,
        ...(details && typeof details === 'object' && typeof details.code === 'string' && details.code
          ? { code: details.code } : {}),
      }
      if (rethrow) {
        throw new PtcError(code, String(message || code), {
          ...(details && typeof details === 'object' ? details : {}),
          ...meta,
        })
      }
      const out = { ok: false, result: `✗ ${message}` }
      out[ACTION_META] = meta
      return out
    }
    try {
      // computer_do 本身只是路由壳：stop 锁存必须由被路由的隐藏工具自己判定
      const gateName = toolName === 'computer_do' ? null : toolName
      const denied = gateName ? opsGate(opsState, gateName) : null
      if (denied) return fail('OPERATION_LOCKED', denied)
      if (gateName && INPUT_MUTATION_TOOLS.has(toolName)) {
        const suspect = inputCleanupSuspect()
        if (suspect) {
          return fail('INPUT_CLEANUP_SUSPECT',
            `[input_cleanup_suspect] ${describeInputCleanupSuspect(suspect)}；已阻止后续输入。请先检查桌面上的按键/鼠标/窗口状态，再执行 computer_stop → computer_resume 解锁。`,
            { source: suspect.source, code: suspect.code, reason: suspect.reason, target: suspect.target })
        }
      }
      // 未知参数拒发（宿主参数表不含 additionalProperties，写错的键会被静默忽略）
      const allowed = getAllowedParamNames().get(toolName) ?? []
      const unknown = Object.keys(args || {}).filter((k) => !allowed.includes(k) && !k.startsWith('_'))
      if (unknown.length) {
        const hint = PARAM_HINTS[toolName] ? ` ${PARAM_HINTS[toolName]}` : ''
        return fail('INVALID_ARGUMENT',
          `未知参数 ${unknown.join(', ')}（本工具接受：${allowed.length ? allowed.join(', ') : '无参数'}）。`
            + '参数名不符的键会被静默丢弃并可能回退到默认目标，因此此处直接拒绝——请按上面列出的参数名重发。'
            + hint,
          { unknown, allowed })
      }
      const g = guard(cfg, toolName, args)
      if (!g.ok) return fail('GUARD_DENIED', g.reason)
      // 自治策略：guard 之后、重复抑制之前；computer_do 路由壳本身不判定
      const policyOrigin = exec?.agent?.session?.header?.origin || 'main'
      let policyNote = ''
      if (toolName !== 'computer_do') {
        const auth = await authorizeAction({
          cfg, ctx, exec, tool: toolName, args, snapshot: getSnapshot(), origin: policyOrigin,
        })
        if (!auth.ok) {
          if (auth.kind === 'deny') {
            return fail('POLICY_DENIED', auth.reason, { rule: auth.rule, code: auth.code })
          }
          return fail(auth.code ? String(auth.code).toUpperCase() : 'APPROVAL_DENIED',
            auth.reason, { rule: auth.rule, code: auth.code })
        }
        policyNote = auth.policyNote || ''
      }
      const repeat = checkRepeat(toolName, args, getSnapshot(), cfg)
      if (repeat) {
        return fail('REPEAT_SUPPRESSED', String(repeat.result || '重复动作被抑制').replace(/^✗\s*/, ''))
      }
      if (!generationBoundary && requestGeneration !== currentGeneration()) return generationStaleReceipt(false)
      // 系统输入上下文：cuaDeliver 在隐式 L2/L3 升级前通过它复用同一策略与批准缓存。
      const systemInputContext = {
        cfg,
        ctx,
        exec,
        origin: policyOrigin,
        toolName,
        args,
        async authorizeEscalation() {
          const decision = evaluateSystemInputEscalation(cfg, { origin: policyOrigin })
          if (decision.decision === 'allow') return { ok: true }
          if (decision.decision === 'deny') {
            return { ok: false, code: decision.code || 'policy_system_input_denied', rule: decision.rule, reason: decision.reason }
          }
          const approved = await resolvePolicyDecision(ctx, exec, decision, {
            timeoutMs: cfg?.autonomy?.approvalTimeoutMs,
          })
          if (!approved.ok) return { ok: false, code: approved.code, rule: decision.rule, reason: approved.reason }
          return { ok: true }
        },
      }
      // 任何可能改变桌面 UI 的动作前后都清空密码扫描短缓存（即使动作失败/超时也清），
      // 避免缓存跨 UI 状态切换复用陈旧结构扫描（stop/resume/apply 另有清理）。
      const mutation = INPUT_MUTATION_TOOLS.has(toolName)
      if (mutation) clearPasswordScanCache()
      let v
      try {
        v = await runWithSystemInputContext(systemInputContext, () => impl(args, cfg, exec))
      } finally {
        if (mutation) clearPasswordScanCache()
      }
      if (!generationBoundary && requestGeneration !== currentGeneration()) return generationStaleReceipt(null)
      if (toolName === 'screen_observe' && v && v.window && typeof v.changedSinceLast === 'boolean') {
        noteObserveChange(`${v.window.pid}:${v.window.windowId}`, v.changedSinceLast)
      }
      const mergedNote = [g.note, policyNote].filter(Boolean).join('')
      return mergedNote && v && typeof v.result === 'string' ? { ...v, result: `${v.result}${mergedNote}` } : v
    } catch (err) {
      if (err?.kind === 'timeout') {
        markSuspect(toolName)
        markConsumed(toolName)
        const timeoutCtx = await timeoutContextFor()
        const receipt = timeoutReceipt(toolName, err, timeoutCtx)
        const meta = {
          actionSent: true,
          dispatchStatus: 'possibly_sent',
          retry: 'reobserve',
          code: 'OPERATION_TIMEOUT',
          effect: null,
          delivery: null,
          suspectedNoop: false,
          foregroundChanged: null,
        }
        if (rethrow) throw new PtcError('OPERATION_TIMEOUT', receipt, { kind: 'timeout', ...meta })
        const out = { ok: false, result: receipt }
        out[ACTION_META] = meta
        return out
      }
      const errCode = typeof err?.code === 'string' && err.code ? err.code : 'OPERATION_FAILED'
      const staleKind = typeof err?.staleKind === 'string' && err.staleKind ? err.staleKind : undefined
      const msg = String(err?.message || err)
      const preSend = err?.actionSent === false
        || err?.dispatchStatus === 'not_sent'
        || /^(INVALID_ARGUMENT|VISUAL_ENHANCE_DISABLED|PIXEL_PROBE_UNAVAILABLE)$/.test(errCode)
        || /\[(?:zoom_missing|zoom_stale|private_drag_zoom_unsupported|private_drag_no_frame|pointer_capture_missing|relative_[a-z_]+|invalid_argument|visual_enhance_disabled)\]/.test(msg)
        || (staleKind === 'generation_stale' && err?.actionSent === false)
      const actionSent = typeof err?.actionSent === 'boolean' ? err.actionSent : (preSend ? false : null)
      const dispatchStatus = typeof err?.dispatchStatus === 'string' && err.dispatchStatus
        ? err.dispatchStatus : (preSend ? 'not_sent' : 'possibly_sent')
      const retry = typeof err?.retry === 'string' && err.retry
        ? err.retry : (preSend ? 'never' : 'reobserve')
      const meta = {
        actionSent,
        dispatchStatus,
        retry,
        code: errCode,
        ...(staleKind ? { staleKind } : {}),
      }
      if (staleKind === 'generation_stale') clearSnapshot()
      if (rethrow) {
        if (err instanceof PtcError) throw err
        throw receiptToPtcError(err?.message || String(err), meta)
      }
      const out = { ok: false, result: `✗ ${err.message}` }
      out[ACTION_META] = meta
      return out
    }
  }

  const wrap = (toolName, impl) => async (args, exec) =>
    runWithRuntime(exec, () => runTrajectoryTool(toolName, args, () => runGuarded(toolName, args, exec, impl)))

  /** PTC 专用：错误必须 reject，而不是变成 ok:false 回执。 */
  const wrapPtc = (toolName, impl) => async (args, exec) =>
    runWithRuntime(exec, () => runTrajectoryTool(toolName, args, () => runGuarded(toolName, args, exec, impl, { rethrow: true })))

  return { runGuarded, wrap, wrapPtc }
}
