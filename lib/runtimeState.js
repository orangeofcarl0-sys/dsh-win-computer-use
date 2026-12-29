/**
 * runtimeState.js —— 会话/Agent 级运行时状态容器。
 *
 * 用 WeakMap<Agent, RuntimeState> 隔离各 Agent 的快照、输入门禁、观察缓存、
 * 重复抑制、委派预算；无 Agent 的调用使用 defaultRuntime。
 * AsyncLocalStorage 让深层模块（snapshot/observe/loopGuard/task）无需显式传 exec：
 * 工具 wrap 入口调用 runWithRuntime(exec, fn)，内部 currentRuntime() 即当前 Agent 状态。
 *
 * 模块顶层只保留不可变常量与进程级缓存（驱动能力/配置）；会话状态都在这里。
 */
import { AsyncLocalStorage } from 'node:async_hooks'

function createRuntimeState() {
  return {
    snapshot: null,
    inputGuards: new Map(),
    dedup: new Map(),
    observeHistory: new Map(),
    frames: new Map(),
    windowFrames: new Map(),
    visualExpect: {},
    hostWindowInfo: null,
    lastZoom: new Map(),
    appIdentityCache: new Map(),
    passwordScanCache: new Map(),
    loopGuard: new Map(),
    taskCalls: 0,
    lastClickTarget: null,
    actionPendingObserve: false,
    postDiffCooldown: new Map(),
    fastMetrics: {
      observes: 0, smartObserves: 0, smartTruncated: 0, localQueries: 0,
      hintsDeduped: 0, imageDedupSkips: 0, ptcCompactStates: 0,
      actions: 0, observeAfterAction: 0,
      postDiffTriggers: 0, postDiffSkipped: 0, postDiffMs: 0, postDiffStatuses: {}, depthPushdowns: 0,
      // 语义根治 P0/P1：非独占语义模式调用、确认与安全回退原因（仅计数，不含正文）。
      uiaPatternCalls: 0, uiaPatternConfirmed: 0, uiaPatternUnverified: 0,
      uiaPatternFallbackReasons: {}, deliveryLayers: {},
      foregroundActions: 0, foregroundMs: 0,
    },
  }
}

let defaultRuntime = createRuntimeState()
let byAgent = new WeakMap()
const storage = new AsyncLocalStorage()

/**
 * 统一会话代次：apply / dispose / computer_stop / computer_resume 递增。
 * 快照、动作请求与延迟回执携带代次；跨代一律拒绝且不写新状态。
 * transport/sidecar/driver-info 各自的进程内 generation 仍保留，负责旧子进程事件隔离。
 */
let sessionGeneration = 0
let generationReason = 'init'
let generationAt = Date.now()

export function currentGeneration() {
  return sessionGeneration
}

export function generationInfo() {
  return { generation: sessionGeneration, reason: generationReason, at: generationAt }
}

export function bumpSessionGeneration(reason = '') {
  sessionGeneration++
  generationReason = String(reason || '')
  generationAt = Date.now()
  return sessionGeneration
}

/**
 * 驱动权限面是进程级/桌面级事实，不随 Agent 隔离：30s TTL + 在途合并。
 * 仍由 resetDriverAccessCache（apply/dispose/测试 transport 切换）换代，
 * 避免旧传输或旧权限在重载后复用。
 */
const DRIVER_ACCESS_TTL_MS = 30000
let driverAccessCacheState = null
let driverAccessPendingState = null
let driverAccessGeneration = 0
let driverAccessBackoffUntil = 0
const DRIVER_ACCESS_FAILURE_BACKOFF_MS = 15000

export function driverAccessBackoffActive(now = Date.now()) {
  return driverAccessBackoffUntil > now
}

export function noteDriverAccessFailure(now = Date.now()) {
  driverAccessBackoffUntil = now + DRIVER_ACCESS_FAILURE_BACKOFF_MS
}

export function readDriverAccessCache(now = Date.now()) {
  if (!driverAccessCacheState || now - driverAccessCacheState.at > DRIVER_ACCESS_TTL_MS) return null
  return driverAccessCacheState
}

export function writeDriverAccessCache(value, now = Date.now()) {
  driverAccessCacheState = { at: now, value }
}

export function getDriverAccessPending() {
  return driverAccessPendingState
}

export function setDriverAccessPending(pending) {
  driverAccessPendingState = pending
}

export function clearDriverAccessPending(pending) {
  if (driverAccessPendingState === pending) driverAccessPendingState = null
}

export function driverAccessGenerationValue() {
  return driverAccessGeneration
}

export function resetDriverAccessCache() {
  driverAccessCacheState = null
  driverAccessPendingState = null
  driverAccessBackoffUntil = 0
  driverAccessGeneration++
}

/**
 * 进程级输入安全锁存：桌面由所有 Agent/进程共享，held-input 或清理结果未确认时
 * 不能只按单个 Agent 隔离。set 后阻止会产生输入/副作用的工具，直到用户显式
 * computer_stop → computer_resume 或 apply/重载（resetRuntimeState）。
 */
let inputCleanupState = null

/** 登记输入清理失败/结果未知（source/code/reason/target 均用于状态与拒绝回执）。 */
export function markInputCleanupSuspect(info = {}) {
  inputCleanupState = {
    source: String(info.source || 'unknown'),
    code: String(info.code || 'cleanup_unconfirmed'),
    reason: String(info.reason || '').slice(0, 240),
    target: info.target ?? null,
    at: Date.now(),
  }
  return inputCleanupState
}

/** 读取当前全局输入安全锁存；未锁存返回 null。 */
export function inputCleanupSuspect() {
  return inputCleanupState
}

/** 清除全局输入安全锁存（仅 apply/重载与成功 computer_resume）。 */
export function clearInputCleanupSuspect() {
  inputCleanupState = null
}

/** 输入安全锁存的统一人读摘要。 */
export function describeInputCleanupSuspect(info = inputCleanupState) {
  if (!info) return ''
  return `上次输入清理结果未确认（source=${info.source}, code=${info.code}${info.reason ? `: ${info.reason}` : ''}）`
}

/** 取 exec 对应 Agent 的运行时（无 Agent 时返回 defaultRuntime）。 */
export function runtimeFor(exec) {
  const agent = exec?.agent
  if (!agent || typeof agent !== 'object') return defaultRuntime
  let runtime = byAgent.get(agent)
  if (!runtime) {
    runtime = createRuntimeState()
    byAgent.set(agent, runtime)
  }
  return runtime
}

/** 当前异步上下文绑定的运行时；无上下文时只用 defaultRuntime（不串到上一个 Agent）。 */
export function currentRuntime() {
  return storage.getStore() || defaultRuntime
}

/** 在指定 Agent 运行时上下文中执行 fn。 */
export function runWithRuntime(exec, fn) {
  const agent = exec?.agent
  if (!agent || typeof agent !== 'object') {
    return storage.run(defaultRuntime, fn)
  }
  const runtime = runtimeFor(exec)
  return storage.run(runtime, fn)
}

/** 清空当前 Agent 的视觉谓词区域基线（stop/resume 等代次边界调用）。 */
/** Fast Mode 2.0 轻量指标（per-Agent RuntimeState；不改变默认行为）。 */
export function recordFastMetric(name, by = 1) {
  const m = currentRuntime().fastMetrics
  if (!m || typeof m[name] !== 'number') return
  const n = Number(by)
  m[name] += Number.isFinite(n) ? n : 1
}

export function recordFastStatus(name, status) {
  const m = currentRuntime().fastMetrics
  if (!m || typeof m !== 'object') return
  if (!m[name] || typeof m[name] !== 'object') m[name] = {}
  const k = String(status || 'unknown')
  m[name][k] = (Number(m[name][k]) || 0) + 1
}

export function markActionForObserve() {
  const rt = currentRuntime()
  rt.actionPendingObserve = true
  recordFastMetric('actions')
}

export function consumeActionPendingObserve() {
  const rt = currentRuntime()
  if (!rt.actionPendingObserve) return false
  rt.actionPendingObserve = false
  recordFastMetric('observeAfterAction')
  return true
}

export function fastMetricsSnapshot() {
  const m = currentRuntime().fastMetrics || {}
  return JSON.parse(JSON.stringify(m))
}

export function clearVisualExpectState() {
  currentRuntime().visualExpect = {}
}

/** 插件 apply/重载：丢弃全部旧运行时（旧 Agent 下次访问得到全新状态）并清输入安全锁存。 */
export function resetRuntimeState() {
  defaultRuntime = createRuntimeState()
  byAgent = new WeakMap()
  inputCleanupState = null
  resetDriverAccessCache()
  bumpSessionGeneration('runtime-reset')
}
