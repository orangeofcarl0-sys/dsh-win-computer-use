/**
 * batch.js —— opt-in 隐藏工具 computer_batch（batchMode=off 默认禁用）。
 *
 * 严格语义：
 *  - 必须显式 snapshot_id；每步走完整包装后的隐藏工具（stop/guard/policy/repeat/settleAction 等全生效）。
 *  - 默认 fail-fast：某步 ok!==true、effect!=='confirmed'、actionSent!==true、快照被清/替换/tokensStale、
 *    generation 变化、或宿主 abort → 停止，不重试非幂等动作。
 *  - allow_unverified=true 仅额外允许 effect==='unverifiable'（仍需 ok/actionSent/快照有效）；拒绝/未知仍停。
 *  - dry_run=true 仅做白名单/参数/快照/元素编号/坐标边界校验，零驱动调用、零快照消费、零状态改变。
 */
import { currentGeneration } from './runtimeState.js'
import { getSnapshot, isFresh, validateSnapshotId, assertSnapshotGeneration } from './snapshot.js'
import { ACTION_META } from './receipt.js'
import { preparePostOptions } from './readback.js'
import { validateRegionForSnapshot } from './visual/pixel.js'

const MAX_STEPS = 24
export const BATCH_TOOLS = Object.freeze([
  'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_set_value', 'computer_key',
  'computer_scroll', 'computer_drag', 'computer_wait',
])
const BATCH_TOOL_SET = new Set(BATCH_TOOLS)
const CLICK_TOOLS = new Set(['computer_click', 'computer_double_click', 'computer_right_click'])
const DRAG_TOOLS = new Set(['computer_drag'])
const POST_OPTION_TOOLS = new Set([
  'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_set_value', 'computer_key', 'computer_scroll', 'computer_drag',
])
const MODIFIER_VALUES = new Set(['ctrl', 'shift', 'alt', 'win'])

function batchError(message, code = 'batch_invalid_step', extra = {}) {
  const err = new Error(message)
  err.code = code
  Object.assign(err, extra)
  return err
}

function invalidParam(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

function parseBatchArgs(args = {}) {
  if (typeof args.snapshot_id !== 'string' || !args.snapshot_id.trim()) {
    throw invalidParam('computer_batch: snapshot_id 必填（当前观察的 snapshotId）。')
  }
  if (!Array.isArray(args.steps) || args.steps.length === 0) {
    throw invalidParam('computer_batch: steps 必须是 1-24 个步骤的数组。')
  }
  if (args.steps.length > MAX_STEPS) {
    throw invalidParam(`computer_batch: steps 最多 ${MAX_STEPS} 步（收到 ${args.steps.length}）。`)
  }
  if (args.dry_run !== undefined && typeof args.dry_run !== 'boolean') {
    throw invalidParam('computer_batch: dry_run 必须是布尔值。')
  }
  if (args.allow_unverified !== undefined && typeof args.allow_unverified !== 'boolean') {
    throw invalidParam('computer_batch: allow_unverified 必须是布尔值。')
  }
  return {
    snapshotId: args.snapshot_id.trim(),
    steps: args.steps,
    dryRun: args.dry_run === true,
    allowUnverified: args.allow_unverified === true,
  }
}

function validateStepShape(step, index) {
  if (!step || typeof step !== 'object' || Array.isArray(step)) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步必须是 {tool,args} 对象。`, 'batch_invalid_step')
  }
  if (typeof step.tool !== 'string' || !BATCH_TOOL_SET.has(step.tool)) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步工具 "${String(step.tool || '')}" 不允许；仅允许 ${BATCH_TOOLS.join(', ')}。`, 'batch_invalid_step')
  }
  if (step.args === null || typeof step.args !== 'object' || Array.isArray(step.args)) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步缺少 args 对象。`, 'batch_invalid_step')
  }
  return step
}

function validateModifierValue(value, index) {
  if (value === undefined) return
  if (!Array.isArray(value) || value.some((v) => !MODIFIER_VALUES.has(String(v)))) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 modifier 只接受 ctrl/shift/alt/win 数组。`, 'batch_invalid_step')
  }
}

function validateElementArg(args, index, snap, { required = false } = {}) {
  if (args.element === undefined || args.element === null) {
    if (required) throw batchError(`[batch_invalid_step] 第 ${index + 1} 步缺少 element。`, 'batch_invalid_step')
    return
  }
  const idx = Number(args.element)
  if (!Number.isInteger(idx) || !snap.entries?.has(idx)) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 element=${String(args.element)} 不在当前快照中。`, 'batch_invalid_step')
  }
}

function validateStepAgainstSnapshot(step, index, snapshotId, snap, cfg, getAllowedParamNames) {
  const args = step.args
  if (args.snapshot_id !== undefined && String(args.snapshot_id) !== snapshotId) {
    throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 snapshot_id 与批次不一致（必须为 ${snapshotId}）。`, 'batch_invalid_step')
  }
  const allowed = getAllowedParamNames?.()?.get?.(step.tool)
  const supportsSnapshotId = Array.isArray(allowed) ? allowed.includes('snapshot_id') : step.tool !== 'computer_wait'
  if (Array.isArray(allowed)) {
    const unknown = Object.keys(args).filter((k) => !allowed.includes(k) && !k.startsWith('_')
      && !(k === 'snapshot_id' && supportsSnapshotId))
    if (unknown.length > 0) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 ${step.tool} 含未知参数：${unknown.join(', ')}。`, 'batch_invalid_step')
    }
  }
  if (POST_OPTION_TOOLS.has(step.tool)
    && ['settle_ms', 'observe_after', 'expect_effect', 'verify_region'].some((k) => args[k] !== undefined)) {
    let post
    try {
      post = preparePostOptions(args, cfg)
    } catch (err) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步后置参数无效：${String(err?.message || err)}`, 'batch_invalid_step')
    }
    if (post.region) {
      try {
        validateRegionForSnapshot(snap, post.region, { pid: snap.pid, windowId: snap.windowId })
      } catch (err) {
        throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 verify_region 无效：${String(err?.message || err)}`, 'batch_invalid_step')
      }
    }
  }
  const dims = Number(snap.screenshotWidth) > 0 && Number(snap.screenshotHeight) > 0
    ? { w: Number(snap.screenshotWidth), h: Number(snap.screenshotHeight) } : null
  if (CLICK_TOOLS.has(step.tool)) {
    const hasEl = args.element !== undefined && args.element !== null
    if (hasEl && (args.from_zoom === true || args.relative === true)) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 ${step.tool} 不能同时使用 element 与 from_zoom/relative。`, 'batch_invalid_step')
    }
    if (args.from_zoom === true && args.relative === true) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 relative 与 from_zoom 互斥。`, 'batch_invalid_step')
    }
    if (hasEl) {
      validateElementArg(args, index, snap, { required: true })
    } else {
      const x = Number(args.x); const y = Number(args.y)
      if (args.x === undefined || args.y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) {
        throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 ${step.tool} 需要 element 或数值 x/y。`, 'batch_invalid_step')
      }
      if (args.relative === true) {
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 999 || y < 0 || y > 999) {
          throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 relative 坐标必须是 0–999 整数。`, 'batch_invalid_step')
        }
      } else if (args.from_zoom !== true && dims && (x < 0 || y < 0 || x >= dims.w || y >= dims.h)) {
        throw batchError(`[batch_invalid_step] 第 ${index + 1} 步坐标 (${x},${y}) 超出快照截图范围 ${dims.w}×${dims.h}。`, 'batch_invalid_step')
      }
    }
    validateModifierValue(args.modifier, index)
  }
  if (['computer_type', 'computer_set_value', 'computer_scroll'].includes(step.tool)) {
    validateElementArg(args, index, snap, { required: step.tool === 'computer_set_value' })
  }
  if (DRAG_TOOLS.has(step.tool)) {
    if (args.from_zoom === true && args.relative === true) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 relative 与 from_zoom 互斥。`, 'batch_invalid_step')
    }
    const vals = [args.from_x, args.from_y, args.to_x, args.to_y]
    if (vals.some((v) => v === undefined || v === null || !Number.isFinite(Number(v)))) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag 需要数值 from_x/from_y/to_x/to_y。`, 'batch_invalid_step')
    }
    const nums = vals.map(Number)
    if (args.relative === true) {
      if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 999)) {
        throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag relative 坐标必须是 0–999 整数。`, 'batch_invalid_step')
      }
    } else if (args.from_zoom !== true && dims) {
      const maxW = dims.w - 1; const maxH = dims.h - 1
      if (nums.some((v, i) => (i % 2 === 0 ? (v < 0 || v > maxW) : (v < 0 || v > maxH)))) {
        throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag 坐标超出快照截图范围 ${dims.w}×${dims.h}。`, 'batch_invalid_step')
      }
    }
    if (args.steps !== undefined && (!Number.isInteger(Number(args.steps)) || Number(args.steps) < 1 || Number(args.steps) > 200)) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag steps 必须是 1-200 的整数。`, 'batch_invalid_step')
    }
    if (args.duration_ms !== undefined && (!Number.isInteger(Number(args.duration_ms)) || Number(args.duration_ms) < 0 || Number(args.duration_ms) > 10000)) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag duration_ms 必须是 0-10000 的整数。`, 'batch_invalid_step')
    }
    if (args.dwell_ms !== undefined && (!Number.isInteger(Number(args.dwell_ms)) || Number(args.dwell_ms) < 0 || Number(args.dwell_ms) > 2000)) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag dwell_ms 必须是 0-2000 的整数。`, 'batch_invalid_step')
    }
    if (args.button !== undefined && !['left', 'right', 'middle'].includes(String(args.button))) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 drag button 只接受 left/right/middle。`, 'batch_invalid_step')
    }
    validateModifierValue(args.modifier, index)
  }
  if (step.tool === 'computer_wait') {
    const ms = Number(args.ms)
    if (args.ms === undefined || !Number.isFinite(ms) || ms < 1 || ms > 60000) {
      throw batchError(`[batch_invalid_step] 第 ${index + 1} 步 computer_wait.ms 必须是 1-60000。`, 'batch_invalid_step')
    }
  }
  return supportsSnapshotId
}

function stepSummary(entry) {
  const bits = [`[${entry.index + 1}] ${entry.tool}`, entry.ok ? 'ok' : 'failed']
  if (entry.effect) bits.push(`effect=${entry.effect}`)
  if (entry.actionSent !== undefined) bits.push(`actionSent=${String(entry.actionSent)}`)
  if (entry.code) bits.push(`code=${entry.code}`)
  return bits.join(' ')
}

function safePostSummary(r) {
  const out = {}
  const rb = r?.readback
  if (rb && typeof rb === 'object') {
    out.readback = {
      status: rb.status,
      ...(Number.isFinite(rb.requestedLen) ? { requestedLen: rb.requestedLen } : {}),
      ...(Number.isFinite(rb.actualLen) ? { actualLen: rb.actualLen } : {}),
      ...(typeof rb.exact === 'boolean' ? { exact: rb.exact } : {}),
    }
  }
  const po = r?.post_observe
  if (po && typeof po === 'object') {
    out.post_observe = {
      status: po.status,
      ...(typeof po.changed === 'boolean' || po.changed === null ? { changed: po.changed } : {}),
      ...(typeof po.structural === 'boolean' ? { structural: po.structural } : {}),
      ...(typeof po.cleared === 'boolean' ? { cleared: po.cleared } : {}),
      ...(po.staleKind ? { staleKind: po.staleKind } : {}),
    }
  }
  const v = r?.verification
  if (v && typeof v === 'object') {
    const statuses = {}
    for (const row of Array.isArray(v.results) ? v.results : []) {
      const st = String(row?.status || 'unknown')
      statuses[st] = (statuses[st] || 0) + 1
    }
    out.verification = {
      status: v.status,
      stable: Boolean(v.stable),
      resultCount: Array.isArray(v.results) ? v.results.length : 0,
      resultStatuses: statuses,
    }
  }
  const pv = r?.pixel_verification
  if (pv && typeof pv === 'object') {
    out.pixel_verification = {
      status: pv.status,
      ...(pv.reason ? { reason: pv.reason } : {}),
      ...(pv.code ? { code: pv.code } : {}),
      ...(Number.isFinite(pv.changedPixels) ? { changedPixels: pv.changedPixels } : {}),
      ...(Number.isFinite(pv.totalPixels) ? { totalPixels: pv.totalPixels } : {}),
      ...(Number.isFinite(pv.ratio) ? { ratio: pv.ratio } : {}),
      ...(Number.isFinite(pv.maxDelta) ? { maxDelta: pv.maxDelta } : {}),
      ...(Number.isFinite(pv.channelTolerance) ? { channelTolerance: pv.channelTolerance } : {}),
      ...(Number.isFinite(pv.changedAt) ? { changedAt: pv.changedAt } : {}),
      ...(Number.isFinite(pv.noiseAt) ? { noiseAt: pv.noiseAt } : {}),
      ...(pv.bounds && typeof pv.bounds === 'object' ? { bounds: pv.bounds } : {}),
    }
  }
  return out
}

function stepOutcome(r, fallbackTool, index) {
  const meta = r && typeof r === 'object' ? r[ACTION_META] : undefined
  const m = meta && typeof meta === 'object' ? meta : {}
  return {
    index,
    tool: fallbackTool,
    ok: r?.ok === true,
    effect: m.effect ?? null,
    actionSent: m.actionSent ?? null,
    dispatchStatus: m.dispatchStatus ?? null,
    retry: m.retry ?? null,
    ...(m.code ? { code: m.code } : {}),
    ...safePostSummary(r),
    ...(r?.ok === true ? {} : { error: String(r?.result || '').replace(/^✗\s*/, '').slice(0, 240) }),
  }
}

export async function runBatch(args, cfg, exec, defsRef, getAllowedParamNames) {
  if (cfg.batchMode !== 'on') {
    return {
      ok: false,
      result: '✗ [batch_disabled] computer_batch 默认关闭；请先在配置设置 batchMode: "on" 并重载插件后再调用。',
      batch: { disabled: true, dryRun: args?.dry_run === true },
    }
  }
  let parsed
  try {
    parsed = parseBatchArgs(args)
  } catch (err) {
    return { ok: false, result: `✗ ${String(err?.message || err)}`, batch: { invalid: true } }
  }
  const { snapshotId, steps, dryRun, allowUnverified } = parsed
  try {
    validateSnapshotId(snapshotId)
  } catch (err) {
    return { ok: false, result: `✗ ${String(err?.message || err)}`, batch: { snapshotId, dryRun, steps: [] } }
  }
  const snap = getSnapshot()
  if (!snap) {
    return { ok: false, result: '✗ [snapshot_missing] 没有可用观察快照：请先 screen_observe 再调用 computer_batch。', batch: { snapshotId, dryRun, steps: [] } }
  }
  try { assertSnapshotGeneration(snap) } catch (err) {
    return { ok: false, result: `✗ ${String(err?.message || err)}`, batch: { snapshotId, dryRun, steps: [] } }
  }
  if (snap.snapshotId !== snapshotId) {
    return { ok: false, result: `✗ [snapshot_mismatch] 批次 snapshot_id 与当前快照不一致（当前 ${snap.snapshotId ?? '无'}）。`, batch: { snapshotId, dryRun, steps: [] } }
  }
  if (!isFresh(cfg.ttlMs)) {
    return { ok: false, result: '✗ [snapshot_expired] 观察快照已过期；请重新 screen_observe 后再调用 computer_batch。', batch: { snapshotId, dryRun, steps: [] } }
  }
  const defs = defsRef?.()
  const normalized = []
  try {
    for (let i = 0; i < steps.length; i++) {
      const step = validateStepShape(steps[i], i)
      const supportsSnapshotId = validateStepAgainstSnapshot(step, i, snapshotId, snap, cfg, getAllowedParamNames)
      const injected = supportsSnapshotId ? { ...step.args, snapshot_id: snapshotId } : { ...step.args }
      normalized.push({ tool: step.tool, args: injected })
    }
  } catch (err) {
    return { ok: false, result: `✗ ${String(err?.message || err)}`, batch: { snapshotId, dryRun, steps: [] } }
  }
  if (dryRun) {
    const plan = normalized.map((s, i) => ({ index: i, tool: s.tool }))
    return {
      ok: true,
      result: `批量预检通过（dry-run，未发送）：${normalized.length} 步 ${normalized.map((s) => s.tool).join(' → ')}。未调用驱动、未消费快照。`,
      batch: { snapshotId, dryRun: true, planned: plan, steps: plan, completed: 0, failed: 0, stoppedAt: null },
    }
  }
  const startGen = currentGeneration()
  const results = []
  let stoppedAt = null
  let failed = 0
  let stopReason = ''
  for (let i = 0; i < normalized.length; i++) {
    if (exec?.signal?.aborted) { stoppedAt = i; stopReason = '宿主已取消/中止'; break }
    if (startGen !== currentGeneration()) { stoppedAt = i; stopReason = '会话代次变化（stop/resume/apply）'; break }
    const cur = getSnapshot()
    if (!cur || cur.snapshotId !== snapshotId || cur.generation !== startGen || cur.tokensStale) {
      stoppedAt = i; stopReason = '快照已被清空/替换/标记过期'; break
    }
    const step = normalized[i]
    let r
    try {
      const def = defs?.get?.(step.tool)
      if (!def) throw batchError(`[batch_invalid_step] 内层工具 ${step.tool} 不可用。`, 'batch_invalid_step')
      r = await def.execute(step.args, exec)
    } catch (err) {
      failed = 1
      stoppedAt = i
      stopReason = String(err?.message || err)
      results.push({ index: i, tool: step.tool, ok: false, effect: null, actionSent: false, dispatchStatus: 'not_sent', retry: 'never', code: err?.code || 'OPERATION_FAILED', error: stopReason.slice(0, 240) })
      break
    }
    const entry = stepOutcome(r, step.tool, i)
    if (step.tool === 'computer_wait' && entry.ok) {
      entry.effect = 'confirmed'
      entry.actionSent = true
      entry.dispatchStatus = 'accepted'
    }
    results.push(entry)
    const effectConfirmed = entry.effect === 'confirmed'
    const unverifiedAllowed = allowUnverified && entry.effect === 'unverifiable'
    const stepOk = entry.ok === true && entry.actionSent === true && (effectConfirmed || unverifiedAllowed)
    if (!stepOk) {
      failed = 1
      stoppedAt = i
      stopReason = entry.ok
        ? `第 ${i + 1} 步未确认（ok=${entry.ok}, effect=${entry.effect ?? 'null'}, actionSent=${entry.actionSent}）`
        : `第 ${i + 1} 步失败（${entry.code || 'FAILED'}）`
      break
    }
    // 步后快照必须仍为同一批次快照；任何结构变化/清理/代次变化都立即停。
    const after = getSnapshot()
    if (startGen !== currentGeneration() || !after || after.snapshotId !== snapshotId || after.generation !== startGen || after.tokensStale) {
      stoppedAt = i + 1 < normalized.length ? i + 1 : null
      stopReason = '步骤后快照已清空/替换/标记过期'
      if (i + 1 < normalized.length) break
    }
  }
  const completed = results.filter((x) => x.ok && x.actionSent === true && (x.effect === 'confirmed' || (allowUnverified && x.effect === 'unverifiable'))).length
  const allDone = failed === 0 && stoppedAt === null && completed === normalized.length
  const lines = results.map(stepSummary)
  const stopLine = stopReason ? `；停止：${stopReason}` : ''
  const message = `${allDone ? '批量完成' : '批量未全部完成'}：${completed}/${normalized.length} 步${stopLine}`
  const batch = {
    snapshotId,
    dryRun: false,
    allowUnverified,
    steps: results,
    completed,
    failed,
    stoppedAt,
    ...(stopReason ? { reason: stopReason } : {}),
    total: normalized.length,
    allDone,
  }
  return {
    ok: allDone,
    result: `${message}${lines.length ? `\n${lines.join('\n')}` : ''}`,
    batch,
  }
}
