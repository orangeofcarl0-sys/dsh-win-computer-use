/**
 * 阶段 2：opt-in 隐藏工具 computer_batch 契约测试（离线，受控驱动桩）。
 * 覆盖默认 off 拒绝、dry_run 零副作用、严格 fail-fast、allow_unverified 边界、
 * 快照/generation/策略/参数校验与输出 schema。
 *
 * 运行：node tests/batch.test.mjs
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks,
  cleanupWork, validateSchema,
} from './lib/harness.mjs'

const work = makeWorkCopy('batch')
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'batch'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  return /unverifiable/i.test(s)
}
export function deliveryFailure() { return null }
import { bumpSessionGeneration } from './runtimeState.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
export const stub = {
  window: { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5 },
  elements: [
    { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save', frame: { x: 110, y: 110, w: 60, h: 24 }, enabled: true },
    { element_index: 1, element_token: 'tok-1', role: 'Edit', label: 'Name', value: 'Alice', frame: { x: 110, y: 150, w: 200, h: 30 }, enabled: true },
  ],
  snapSeq: 0,
  deliverCalls: [],
  clickMode: 'ok',
  typeMode: 'ok',
  bumpOnNext: false,
  clearSnapshotOnNext: false,
}
export async function cuaCall(tool, args = {}) {
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
  if (tool === 'list_windows') return { windows: [{ ...stub.window, bounds: { ...stub.window.bounds } }] }
  if (tool === 'list_apps') return { apps: [{ name: 'Stub', pid: 42, bundle_id: '', launch_path: '' }] }
  if (tool === 'get_window_state') {
    return {
      window: { ...stub.window, bounds: { ...stub.window.bounds } },
      elements: stub.elements.map((e) => ({ ...e })),
      element_count: stub.elements.length, total_element_count: stub.elements.length,
      screenshot_png_b64: PNG, screenshot_mime_type: 'image/png',
      screenshot_width: 800, screenshot_height: 600, snapshot_id: 'snap-' + (++stub.snapSeq),
    }
  }
  if (tool === 'verify_state') {
    return { status: 'satisfied', stable: true, predicates: (args.expect || []).map((e, i) => ({ index: i, status: 'satisfied', unknown_reason: null, observed_json: '{}' })) }
  }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver(tool, payload = {}) {
  stub.deliverCalls.push({ tool, payload: { ...payload } })
  if (stub.bumpOnNext) {
    stub.bumpOnNext = false
    bumpSessionGeneration('batch-race')
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  if (stub.clearSnapshotOnNext) {
    stub.clearSnapshotOnNext = false
    const mod = await import('./snapshot.js')
    mod.clearSnapshot()
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  if (tool === 'type_text') {
    const mode = stub.typeMode
    const value = mode === 'unverified'
      ? { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }
      : { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
    return { value, note: '' }
  }
  if (tool === 'click') {
    if (stub.clickMode === 'unverified') return { value: { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }, note: '' }
    if (stub.clickMode === 'refused') return { value: { refusal: { code: 'element_not_visible' }, delivery: { mode: 'background' } }, note: '' }
  }
  return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
}
`)

const plugin = await loadPlugin(work)
const mod = await import(pathToFileURL(join(work, 'index.js')).href)
const stubMod = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const stub = stubMod.stub
const { check, state } = makeChecks()
const defOf = (name) => mod.toolDefinitions().find((d) => d.name === name)

function resetStub() {
  stub.snapSeq = 0
  stub.deliverCalls = []
  stub.clickMode = 'ok'
  stub.typeMode = 'ok'
  stub.bumpOnNext = false
  stub.clearSnapshotOnNext = false
  stub.window.bounds = { x: 100, y: 100, width: 800, height: 600 }
  stub.elements = [
    { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save', frame: { x: 110, y: 110, w: 60, h: 24 }, enabled: true },
    { element_index: 1, element_token: 'tok-1', role: 'Edit', label: 'Name', value: 'Alice', frame: { x: 110, y: 150, w: 200, h: 30 }, enabled: true },
  ]
}

async function fresh(cfgExtra = {}) {
  resetStub()
  const { reg, ctx, exec } = makeCtx({
    services: makeServices(),
    agent: {
      id: 'batch-agent',
      options: { provider: 'p', model: 'm' },
      session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
    },
  })
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off',
    actionGuard: 'off', verifyAfterAction: 'off', imageDedup: 'off',
    batchMode: 'on', visualEnhance: 'off', hostWindowGuard: 'auto', ...cfgExtra,
  })
  const call = async (name, args = {}) => {
    const def = defOf(name)
    if (!def) return { ok: false, result: `missing ${name}` }
    return def.execute(args, exec)
  }
  const obs = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  return { call, obs, exec, ctx, reg }
}

// A. 默认 off
{
  const { call, obs } = await fresh({ batchMode: 'off' })
  const r = await call('computer_batch', { snapshot_id: obs.snapshotId, steps: [{ tool: 'computer_click', args: { element: 0 } }] })
  const before = stub.deliverCalls.length
  check('A1 batchMode=off 拒绝且零驱动调用',
    r.ok === false && /\[batch_disabled\]/.test(r.result) && r.batch?.disabled === true && before === 0,
    String(r.result).slice(0, 120))
  const via = await call('computer_do', { action: 'call', tool: 'computer_batch', args: { snapshot_id: obs.snapshotId, steps: [{ tool: 'computer_click', args: { element: 0 } }] } })
  check('A2 dispatcher 路由同样被 batch_disabled 拒绝', via.ok === false && /batch_disabled/.test(via.result) && stub.deliverCalls.length === 0)
}

// B. dry_run 与参数校验
{
  const { call, obs } = await fresh()
  const plan = await call('computer_batch', {
    snapshot_id: obs.snapshotId, dry_run: true,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_type', args: { text: 'hi' } },
      { tool: 'computer_wait', args: { ms: 10 } },
    ],
  })
  check('B1 dry_run 返回计划且零驱动调用/不消费快照',
    plan.ok === true && plan.batch?.dryRun === true && plan.batch?.steps?.length === 3
      && plan.batch?.completed === 0 && stub.deliverCalls.length === 0,
    JSON.stringify(plan.batch))
  const actual = await call('computer_batch', {
    snapshot_id: obs.snapshotId,
    steps: [{ tool: 'computer_click', args: { element: 0 } }],
  })
  check('B2 dry_run 后同一快照仍可实际执行', actual.ok === true && stub.deliverCalls.length === 1, String(actual.result).slice(0, 80))
  const frozenSteps = Object.freeze([Object.freeze({ tool: 'computer_click', args: Object.freeze({ element: 0 }) })])
  const frozen = await call('computer_batch', { snapshot_id: obs.snapshotId, dry_run: true, steps: frozenSteps })
  check('B2b 冻结步骤对象不被改写（真实宿主 schema 冻结）', frozen.ok === true, String(frozen.result).slice(0, 90))

  for (const [label, steps, expectedRe] of [
    ['禁用工具 screen_observe', [{ tool: 'screen_observe', args: { window_id: 7 } }], /invalid arguments: "steps\[0\]\.tool" must be one of/],
    ['禁用工具 computer_do', [{ tool: 'computer_do', args: { action: 'status' } }], /invalid arguments: "steps\[0\]\.tool" must be one of/],
    ['不存在元素', [{ tool: 'computer_click', args: { element: 99 } }], /\[batch_invalid_step\].*不在当前快照/],
    ['越界坐标', [{ tool: 'computer_click', args: { x: 900, y: 5 } }], /\[batch_invalid_step\].*超出快照截图范围/],
    ['未知参数', [{ tool: 'computer_click', args: { element: 0, bogus: 1 } }], /\[batch_invalid_step\].*未知参数.*bogus/],
    ['wait 缺 ms', [{ tool: 'computer_wait', args: {} }], /\[batch_invalid_step\].*computer_wait\.ms 必须是/],
    ['步骤内 snapshot_id 不一致', [{ tool: 'computer_click', args: { element: 0, snapshot_id: 'other' } }], /\[batch_invalid_step\].*snapshot_id 与批次不一致/],
    ['空 steps', [], /steps 必须是 1-24 个步骤的数组/],
  ]) {
    let r
    try { r = await call('computer_batch', { snapshot_id: obs.snapshotId, dry_run: true, steps }) } catch (err) {
      r = { ok: false, result: String(err?.message || err) }
    }
    check(`B3 非法步骤拒绝（${label}）`, r.ok === false && expectedRe.test(String(r.result || '')), String(r.result).slice(0, 110))
  }
  const mismatch = await call('computer_batch', { snapshot_id: 'not-current', dry_run: true, steps: [{ tool: 'computer_wait', args: { ms: 1 } }] })
  check('B4 snapshot_id 不匹配拒绝', mismatch.ok === false && /snapshot_mismatch/.test(mismatch.result), String(mismatch.result).slice(0, 100))
  const missing = await call('computer_batch', { snapshot_id: '', dry_run: true, steps: [{ tool: 'computer_wait', args: { ms: 1 } }] })
  check('B5 snapshot_id 缺失拒绝', missing.ok === false && /snapshot_id 必填/.test(missing.result), String(missing.result).slice(0, 100))
  check('B6 dry_run/失败路径零驱动调用', stub.deliverCalls.length === 1)
}

// C. 严格执行 / allow_unverified
{
  const { call, obs } = await fresh()
  const r = await call('computer_batch', {
    snapshot_id: obs.snapshotId,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_type', args: { text: 'hello' } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('C1 三步 confirmed 批次完成',
    r.ok === true && r.batch?.allDone === true && r.batch?.completed === 3 && r.batch?.steps?.length === 3
      && r.batch.steps[2].effect === 'confirmed' && stub.deliverCalls.length === 2,
    JSON.stringify(r.batch?.steps))
  const issues = validateSchema(defOf('computer_batch').output.schema, r)
  check('C2 成功回执通过输出 schema', issues.length === 0, issues.join(' | '))

  const f = await fresh()
  stub.typeMode = 'unverified'
  const strict = await f.call('computer_batch', {
    snapshot_id: f.obs.snapshotId,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_type', args: { text: 'x' } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('C3 默认严格：unverifiable 第 2 步停止（不执行后续）',
    strict.ok === false && strict.batch?.stoppedAt === 1 && strict.batch?.completed === 1 && strict.batch?.failed === 1
      && strict.batch?.steps?.length === 2 && stub.deliverCalls.length === 2,
    JSON.stringify({ b: strict.batch, calls: stub.deliverCalls.length }))

  const a = await fresh()
  stub.typeMode = 'unverified'
  const loose = await a.call('computer_batch', {
    snapshot_id: a.obs.snapshotId, allow_unverified: true,
    steps: [
      { tool: 'computer_type', args: { text: 'x' } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('C4 allow_unverified=true 允许 unverifiable 继续',
    loose.ok === true && loose.batch?.completed === 2 && loose.batch?.allDone === true,
    JSON.stringify(loose.batch?.steps))

  const rf = await fresh()
  stub.clickMode = 'refused'
  const refused = await rf.call('computer_batch', {
    snapshot_id: rf.obs.snapshotId, allow_unverified: true,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('C5 allow_unverified 不放行拒绝/未确认动作',
    refused.ok === false && refused.batch?.stoppedAt === 0 && refused.batch?.failed === 1
      && refused.batch?.steps?.[0]?.ok === false, JSON.stringify(refused.batch?.steps))
}

// D. 快照/generation/策略在步骤中生效
{
  const s = await fresh()
  stub.clearSnapshotOnNext = true
  const cleared = await s.call('computer_batch', {
    snapshot_id: s.obs.snapshotId,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_click', args: { element: 1 } },
    ],
  })
  check('D1 步骤后快照被清 → 批次停止',
    cleared.ok === false && cleared.batch?.stoppedAt === 1 && cleared.batch?.completed === 1
      && /快照已清空|快照已被/.test(cleared.batch?.reason || ''),
    JSON.stringify(cleared.batch))

  const g = await fresh()
  stub.bumpOnNext = true
  const gen = await g.call('computer_batch', {
    snapshot_id: g.obs.snapshotId,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('D2 步骤期间换代 → generation_stale 停止',
    gen.ok === false && gen.batch?.stoppedAt === 0 && gen.batch?.steps?.[0]?.code === 'GENERATION_STALE'
      && /generation_stale/i.test(gen.batch?.steps?.[0]?.error || ''),
    JSON.stringify(gen.batch?.steps))

  const p = await fresh({ autonomy: { mode: 'auto', blockedApps: ['Stub'] } })
  const blocked = await p.call('computer_batch', {
    snapshot_id: p.obs.snapshotId,
    steps: [
      { tool: 'computer_click', args: { element: 0 } },
      { tool: 'computer_wait', args: { ms: 5 } },
    ],
  })
  check('D3 策略拒绝在步骤内生效并停止（零派发）',
    blocked.ok === false && blocked.batch?.stoppedAt === 0 && stub.deliverCalls.length === 0
      && /policy_blocked_app|POLICY_DENIED/.test(JSON.stringify(blocked.batch?.steps?.[0] || {})),
    JSON.stringify(blocked.batch?.steps))

  // 外层 stop 锁存拒绝整个 computer_batch
  const st = await fresh()
  await st.call('computer_stop', {})
  const locked = await st.call('computer_batch', { snapshot_id: st.obs.snapshotId, steps: [{ tool: 'computer_wait', args: { ms: 1 } }] })
  check('D4 computer_stop 锁存拒绝 computer_batch', locked.ok === false && /已停止/.test(locked.result), String(locked.result).slice(0, 100))
  const viaRoute = await st.call('computer_do', { action: 'call', tool: 'computer_batch', args: { snapshot_id: 'x', steps: [{ tool: 'computer_wait', args: { ms: 1 } }] } })
  check('D5 dispatcher 路由也受 stop 锁存', viaRoute.ok === false && /已停止|停止/.test(viaRoute.result), String(viaRoute.result).slice(0, 100))
}


// E. dry_run 后置参数/元素/坐标/拖拽校验与步骤摘要（D8）
{
  const { call, obs } = await fresh({ visualEnhance: 'off' })
  const base = { snapshot_id: obs.snapshotId, dry_run: true }
  const cases = [
    ['settle_ms 超界', [{ tool: 'computer_click', args: { element: 0, settle_ms: 2001 } }]],
    ['observe_after 非布尔', [{ tool: 'computer_click', args: { element: 0, observe_after: 'yes' } }]],
    ['expect_effect 非法', [{ tool: 'computer_click', args: { element: 0, expect_effect: '{bad' } }]],
    ['verify_region 格式错', [{ tool: 'computer_click', args: { element: 0, verify_region: '1,2,3' } }]],
    ['verify_region 越界', [{ tool: 'computer_click', args: { element: 0, verify_region: '790,0,20,10' } }]],
    ['visualEnhance off + verify_region', [{ tool: 'computer_click', args: { element: 0, verify_region: '0,0,10,10' } }]],
    ['type 不存在 element', [{ tool: 'computer_type', args: { text: 'x', element: 99 } }]],
    ['set_value 不存在 element', [{ tool: 'computer_set_value', args: { element: 99, value: 'x' } }]],
    ['scroll 不存在 element', [{ tool: 'computer_scroll', args: { element: 99 } }]],
    ['click element + relative 冲突', [{ tool: 'computer_click', args: { element: 0, relative: true } }]],
    ['click relative 越界', [{ tool: 'computer_click', args: { x: 1000, y: 0, relative: true } }]],
    ['drag relative 越界', [{ tool: 'computer_drag', args: { from_x: -1, from_y: 0, to_x: 10, to_y: 10, relative: true } }]],
    ['drag relative + from_zoom 冲突', [{ tool: 'computer_drag', args: { from_x: 1, from_y: 1, to_x: 10, to_y: 10, relative: true, from_zoom: true } }]],
    ['drag steps 越界', [{ tool: 'computer_drag', args: { from_x: 1, from_y: 1, to_x: 10, to_y: 10, steps: 201 } }]],
    ['drag dwell_ms 越界', [{ tool: 'computer_drag', args: { from_x: 1, from_y: 1, to_x: 10, to_y: 10, dwell_ms: 2001 } }]],
    ['drag button 非法', [{ tool: 'computer_drag', args: { from_x: 1, from_y: 1, to_x: 10, to_y: 10, button: 'x' } }]],
  ]
  for (const [label, steps] of cases) {
    let r
    try { r = await call('computer_batch', { ...base, steps }) } catch (err) { r = { ok: false, result: String(err?.message || err) } }
    check(`E1 dry_run 拒绝（${label}）`, r.ok === false && /batch_invalid_step/.test(String(r.result)), String(r.result).slice(0, 140))
  }
  const validRelative = await call('computer_batch', { ...base, steps: [{ tool: 'computer_click', args: { x: 500, y: 500, relative: true } }] })
  check('E2 dry_run 允许合法 relative 坐标', validRelative.ok === true, String(validRelative.result).slice(0, 100))
  const validDrag = await call('computer_batch', { ...base, steps: [{ tool: 'computer_drag', args: { from_x: 1, from_y: 1, to_x: 10, to_y: 10, relative: true, steps: 20, duration_ms: 0 } }] })
  check('E3 dry_run 允许合法 drag 选项', validDrag.ok === true, String(validDrag.result).slice(0, 100))
  const zeroCalls = stub.deliverCalls.length
  check('E4 所有 dry_run 拒绝/通过均零驱动调用', zeroCalls === 0, `deliverCalls=${zeroCalls}`)

  const v = await fresh({ visualEnhance: 'auto' })
  const validPost = await v.call('computer_batch', {
    snapshot_id: v.obs.snapshotId, dry_run: true,
    steps: [{
      tool: 'computer_click',
      args: { element: 0, settle_ms: 0, observe_after: true, expect_effect: [{ window: { exists: true } }], verify_region: '0,0,50,50' },
    }],
  })
  check('E5 visualEnhance auto：合法后置参数 dry_run 通过且零驱动/不消费快照',
    validPost.ok === true && stub.deliverCalls.length === 0 && (validPost.batch?.steps || []).length === 1,
    JSON.stringify({ result: String(validPost.result).slice(0, 100), calls: stub.deliverCalls.length }))
  const vOff = await fresh({ visualEnhance: 'off' })
  const offRegion = await vOff.call('computer_batch', {
    snapshot_id: vOff.obs.snapshotId, dry_run: true,
    steps: [{ tool: 'computer_click', args: { element: 0, verify_region: '0,0,50,50' } }],
  })
  check('E6 visualEnhance off：verify_region 在 dry_run 拒绝并指出 visual_enhance_disabled',
    offRegion.ok === false && /batch_invalid_step/.test(String(offRegion.result))
      && /visual_enhance_disabled/.test(String(offRegion.result)) && stub.deliverCalls.length === 0,
    String(offRegion.result).slice(0, 160))

  const actual = await fresh()
  const withPost = await actual.call('computer_batch', {
    snapshot_id: actual.obs.snapshotId,
    steps: [{
      tool: 'computer_click',
      args: { element: 0, expect_effect: [{ window: { exists: true } }] },
    }],
  })
  const step0 = withPost.batch?.steps?.[0]
  check('E7 stepOutcome 保留安全 verification 摘要（无原始 expect/observed）',
    withPost.ok === true && step0?.verification?.status === 'satisfied'
      && step0.verification.resultCount === 1 && step0.verification.resultStatuses?.satisfied === 1
      && step0.verification.results === undefined && step0.verification.expect === undefined,
    JSON.stringify(step0?.verification))
}

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (!state.failures) cleanupWork(work)
process.exit(state.failures ? 1 : 0)
