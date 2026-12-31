/**
 * RuntimeState per-Agent 隔离测试：
 *  - 两个 Agent 交替观察不同窗口，动作只解析各自快照（不串窗）；
 *  - 父 Agent 快照不会被子 Agent/另一 Agent 的观察替换；
 *  - apply 重载清空旧运行时（旧快照立即 snapshot_missing）；
 *  - runtimeState 基础隔离语义与预算字段。
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeWorkCopy, writeStubDriver, loadPlugin, makeCtx, makeChecks, cleanupWork } from './lib/harness.mjs'

const work = makeWorkCopy('runtime-state')
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'runtime-state'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) { return Boolean(v && v.effect === 'unverifiable') }
export function deliveryFailure() { return null }
export const state = { calls: [] }
const WINDOWS = [
  { pid: 42, window_id: 7, app_name: 'Alpha', title: 'Alpha', bounds: { x: 100, y: 100, width: 400, height: 300 }, z_index: 5, is_on_screen: true },
  { pid: 43, window_id: 8, app_name: 'Beta', title: 'Beta', bounds: { x: 600, y: 100, width: 400, height: 300 }, z_index: 4, is_on_screen: true },
]
const ELS = [
  { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'OK', frame: { x: 120, y: 130, w: 60, h: 24 }, enabled: true },
]
export async function cuaCall(tool, args = {}) {
  state.calls.push({ tool, args: { ...args } })
  if (process.env.CUA_STUB_SLOW_END === '1' && tool === 'end_session') {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 3000)
      if (typeof t.unref === 'function') t.unref()
    })
    return { ok: true }
  }
  switch (tool) {
    case 'check_permissions': return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
    case 'list_windows': return { windows: WINDOWS }
    case 'get_window_state': {
      const w = WINDOWS.find((x) => Number(x.window_id) === Number(args.window_id)) || WINDOWS[0]
      return {
        window: w, elements: ELS, element_count: ELS.length, total_element_count: ELS.length,
        screenshot_width: w.bounds.width, screenshot_height: w.bounds.height,
        snapshot_id: 's-' + w.window_id,
      }
    }
    case 'start_session': return { ok: true }
    case 'set_agent_cursor_theme': return { ok: true }
    default: return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
  }
}
export async function cuaDeliver(tool, payload) {
  state.calls.push({ tool, args: { ...payload } })
  return { value: await cuaCall(tool, payload), note: '' }
}
`)

const plugin = await loadPlugin(work)
const snapshotMod = await import(pathToFileURL(join(work, 'lib', 'snapshot.js')).href)
const runtimeMod = await import(pathToFileURL(join(work, 'lib', 'runtimeState.js')).href)
const activityMod = await import(pathToFileURL(join(work, 'lib', 'activity.js')).href)
const passwordScanMod = await import(pathToFileURL(join(work, 'lib', 'passwordScan.js')).href)
const observeMod = await import(pathToFileURL(join(work, 'lib', 'observe.js')).href)
const driver = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const { check, state } = makeChecks()
const { reg, ctx } = makeCtx()
const cfg = {
  ttlMs: 60000, maxElements: 120, observeDedup: 'off', verboseReceipts: false,
  taskTimeoutMin: 5, maxTaskCalls: 3, supersession: 'note', allowedApps: [], cursorTheme: '',
  nativeImage: 'auto', visionProvider: 'p', visionModel: 'm', extremePatterns: [],
  passwordScan: 'off', deliveryMode: 'background', cursorMotion: 'off', actionGuard: 'off',
  surfaceMode: 'dispatcher',
}
plugin.apply(ctx, cfg)
const agentA = { id: 'agent-a', session: { header: { origin: 'main' } } }
const agentB = { id: 'agent-b', session: { header: { origin: 'main' } } }
const execOf = (agent) => ({ agent, signal: new AbortController().signal, get signalSet() { return true } })
const callAs = async (agent, tool, args = {}) => {
  const def = reg.get('computer_do')
  return def.execute({ action: 'call', tool, args }, execOf(agent))
}
const pressKey = async (agent, snapshotId) => {
  driver.state.calls.length = 0
  const r = await callAs(agent, 'computer_key', { key: 'return', ...(snapshotId ? { snapshot_id: snapshotId } : {}) })
  return { r, press: driver.state.calls.find((c) => c.tool === 'press_key') }
}

{
  const observeAs = (agent, args) => reg.get('screen_observe').execute(args, execOf(agent))
  const oa = await observeAs(agentA, { window_id: 7 })
  const ob = await observeAs(agentB, { window_id: 8 })
  check('RS1 两个 Agent 各自建立快照', oa.ok === true && ob.ok === true
    && oa.window?.windowId === 7 && ob.window?.windowId === 8,
  JSON.stringify({ a: oa.window?.windowId, b: ob.window?.windowId }))
  const a = await pressKey(agentA)
  const b = await pressKey(agentB)
  check('RS2 动作解析各自 Agent 的快照窗口（不串窗）',
    a.r.ok === true && b.r.ok === true
      && a.press?.args?.pid === 42 && a.press?.args?.window_id === 7
      && b.press?.args?.pid === 43 && b.press?.args?.window_id === 8,
    JSON.stringify({ a: a.press?.args, b: b.press?.args }))
  const a2 = await pressKey(agentA, 's-7')
  const bWrong = await pressKey(agentB, 's-7')
  check('RS3 快照 id 校验按 Agent 隔离',
    a2.r.ok === true && bWrong.r.ok === false && /snapshot_mismatch/.test(String(bWrong.r.result)),
    JSON.stringify({ a2: a2.r.ok, bWrong: String(bWrong.r.result).slice(0, 80) }))
  const shared = runtimeMod.runtimeFor({ agent: agentA }) === runtimeMod.runtimeFor({ agent: agentB })
  check('RS4 runtimeFor 对不同 Agent 返回不同 RuntimeState', shared === false
    && Boolean(runtimeMod.runtimeFor({ agent: agentA }).snapshot)
    && Boolean(runtimeMod.runtimeFor({ agent: agentB }).snapshot))
  check('RS8 无上下文调用只读 defaultRuntime（无 lastActive 串到最近 Agent）',
    snapshotMod.getSnapshot() === null && runtimeMod.currentRuntime() === runtimeMod.runtimeFor({}))
  const clickA = await callAs(agentA, 'computer_click', { element: 0, snapshot_id: 's-7' })
  const clickStateA = runtimeMod.runtimeFor({ agent: agentA }).lastClickTarget
  check('RS9 lastClickTarget 按 Agent 隔离',
    clickA.ok === true && clickStateA?.pid === 42 && clickStateA?.windowId === 7
      && runtimeMod.runtimeFor({ agent: agentB }).lastClickTarget === null,
    JSON.stringify({ ok: clickA.ok, a: clickStateA, b: runtimeMod.runtimeFor({ agent: agentB }).lastClickTarget }))

  runtimeMod.markInputCleanupSuspect({ source: 'unit', code: 'stuck', reason: 'test-latch' })
  const blockedA = await callAs(agentA, 'computer_key', { key: 'return' })
  const blockedB = await callAs(agentB, 'computer_key', { key: 'return' })
  const observeDuringLock = await reg.get('screen_observe').execute({ window_id: 8 }, execOf(agentB))
  check('RS12 全局输入锁存跨 Agent 生效、阻止输入但 observation 仍可用',
    blockedA.ok === false && blockedB.ok === false
      && /input_cleanup_suspect/.test(String(blockedA.result)) && /input_cleanup_suspect/.test(String(blockedB.result))
      && observeDuringLock.ok === true,
    JSON.stringify({ a: String(blockedA.result).slice(0, 80), obs: observeDuringLock.ok }))
  runtimeMod.clearInputCleanupSuspect()
  const afterClear = await callAs(agentA, 'computer_key', { key: 'return' })
  check('RS12b clearInputCleanupSuspect 后恢复输入',
    runtimeMod.inputCleanupSuspect() === null && afterClear.ok === true, String(afterClear.result).slice(0, 80))
}

{
  runtimeMod.runWithRuntime({ agent: agentA }, () => { runtimeMod.currentRuntime().taskCalls = 2 })
  runtimeMod.runWithRuntime({ agent: agentB }, () => { runtimeMod.currentRuntime().taskCalls = 0 })
  check('RS5 委派预算字段按 Agent 隔离',
    runtimeMod.runtimeFor({ agent: agentA }).taskCalls === 2
      && runtimeMod.runtimeFor({ agent: agentB }).taskCalls === 0)
}

{
  runtimeMod.resetDriverAccessCache()
  driver.state.calls.length = 0
  const execA = execOf(agentA)
  const execB = execOf(agentB)
  const [accA, accB] = await Promise.all([
    runtimeMod.runWithRuntime(execA, () => observeMod.driverAccess()),
    runtimeMod.runWithRuntime(execB, () => observeMod.driverAccess()),
  ])
  check('RS14 进程级 driverAccess 缓存跨 Agent 共享并合并在途探测',
    accA?.uia === true && accB?.uia === true
      && driver.state.calls.filter((c) => c.tool === 'check_permissions').length === 1,
    JSON.stringify({ uiaA: accA?.uia, uiaB: accB?.uia, calls: driver.state.calls.map((c) => c.tool) }))
  await runtimeMod.runWithRuntime(execB, () => observeMod.driverAccess())
  check('RS14b 30s TTL 内缓存命中不重复 check_permissions',
    driver.state.calls.filter((c) => c.tool === 'check_permissions').length === 1,
    JSON.stringify(driver.state.calls.map((c) => c.tool)))
  runtimeMod.resetRuntimeState()
  driver.state.calls.length = 0
  await runtimeMod.runWithRuntime(execA, () => observeMod.driverAccess())
  check('RS15 resetRuntimeState 清除进程级 driverAccess 缓存',
    driver.state.calls.filter((c) => c.tool === 'check_permissions').length === 1,
    JSON.stringify(driver.state.calls.map((c) => c.tool)))
}

{
  const { reg: reg2, ctx: ctx2 } = makeCtx()
  runtimeMod.markInputCleanupSuspect({ source: 'unit', code: 'stuck', reason: 'apply-clear' })
  activityMod.beginOwnInjection(Date.now() - 100)
  plugin.apply(ctx2, cfg)
  check('RS13 apply 重载清除全局输入安全锁存', runtimeMod.inputCleanupSuspect() === null)
  check('RS16 apply 重载重置自有注入账本', activityMod.ownInjectionsSnapshot().length === 0)
  driver.state.calls.length = 0
  const r = await reg2.get('computer_do').execute(
    { action: 'call', tool: 'computer_key', args: { key: 'return' } },
    execOf(agentA),
  )
  check('RS6 apply 重载使旧 Agent 快照失效（snapshot_missing）',
    r.ok === false && /snapshot_missing/.test(String(r.result)), String(r.result).slice(0, 90))
  check('RS7 apply 后 default 快照已清空', snapshotMod.getSnapshot() === null)
  check('RS10 apply 重载清空旧 Agent lastClickTarget',
    runtimeMod.runtimeFor({ agent: agentA }).lastClickTarget === null)
}

{
  const { reg: reg3, ctx: ctx3, exec: exec3, effects } = makeCtx()
  plugin.apply(ctx3, cfg)
  const oa = await reg3.get('screen_observe').execute({ window_id: 7 }, exec3)
  const lifecycle = effects.find((e) => e.label === 'dsh-win-computer-use.lifecycle')
  // 动作型工具执行前后会清空密码扫描短缓存（即使动作被拒绝/失败也清）
  const cacheRt = runtimeMod.runtimeFor({ agent: exec3.agent })
  const cacheSeeded = await runtimeMod.runWithRuntime(exec3, async () => {
    const seeded = await passwordScanMod.scanPasswordsCached({
      pid: 42, windowId: 7, title: 'Alpha',
      elements: [{ element_index: 0, role: 'Edit', label: 'Input', frame: { x: 120, y: 130, w: 60, h: 24 } }],
      timeoutMs: 100,
    }, async () => ({ window: { left: 0, top: 0 }, password: [] }), () => 1000)
    return seeded.cached === false && cacheRt.passwordScanCache.size === 1
  })
  const actionRes = await reg3.get('computer_do').execute({ action: 'call', tool: 'computer_key', args: { key: 'return' } }, exec3)
  const actionCleared = cacheRt.passwordScanCache.size === 0
  const observeOnlyKeeps = await runtimeMod.runWithRuntime(exec3, async () => {
    await passwordScanMod.scanPasswordsCached({
      pid: 42, windowId: 7, title: 'Alpha',
      elements: [{ element_index: 0, role: 'Edit', label: 'Input', frame: { x: 120, y: 130, w: 60, h: 24 } }],
      timeoutMs: 100,
    }, async () => ({ window: { left: 0, top: 0 }, password: [] }), () => 1000)
    await reg3.get('screen_observe').execute({ window_id: 7 }, exec3)
    return cacheRt.passwordScanCache.size === 1
  })
  driver.state.calls.length = 0
  activityMod.beginOwnInjection(Date.now() - 100)
  process.env.CUA_STUB_SLOW_END = '1'
  const disposeStart = Date.now()
  const disposed = lifecycle?.dispose()
  if (disposed && typeof disposed.then === 'function') await disposed
  const disposeElapsed = Date.now() - disposeStart
  delete process.env.CUA_STUB_SLOW_END
  const disposedBounded = disposeElapsed < 2000
  const disposedEndedSession = driver.state.calls.some((c) => c.tool === 'end_session' && c.args?.session === 'runtime-state')
  check('RS11 apply 注册卸载清理，dispose 清空运行时',
    oa.ok === true && Boolean(lifecycle) && disposedEndedSession && disposedBounded
      && cacheSeeded && actionRes.ok === true && actionCleared && observeOnlyKeeps
      && runtimeMod.runtimeFor({ agent: exec3.agent }).snapshot === null,
    `disposedEndedSession=${disposedEndedSession} disposeElapsed=${disposeElapsed} cacheSeeded=${cacheSeeded} actionCleared=${actionCleared} observeOnlyKeeps=${observeOnlyKeeps}`)
  check('RS16b dispose 清理自有注入账本', activityMod.ownInjectionsSnapshot().length === 0,
    JSON.stringify(activityMod.ownInjectionsSnapshot()))
}

if (!state.failures) cleanupWork(work)
console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
