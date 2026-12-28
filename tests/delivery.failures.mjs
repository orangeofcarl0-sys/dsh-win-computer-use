/**
 * 投递失败语义专项测试（2026-11-15）：
 * background_unavailable / foreground_unavailable / delivery_failed 不得再报 ok:true。
 * 纯 unverifiable 仍是“已送达但未验证”，保持 ok:true + 注记。
 *
 * 运行：node tests/delivery.failures.mjs
 */
import { makeWorkCopy, writeStubDriver, loadPlugin, makeCtx, makeChecks, cleanupWork } from './lib/harness.mjs'

const work = makeWorkCopy('delivery')
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'delivery'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable(v) { return /background_unavailable/i.test(JSON.stringify(v || {})) }
export function isForegroundUnavailable(v) { return /foreground_unavailable/i.test(JSON.stringify(v || {})) }
export function isUnverified(v) { return /unverifiable|delivery_failed/i.test(JSON.stringify(v || {})) }
export function deliveryFailure(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  if (/foreground_unavailable/i.test(s)) return 'foreground'
  if (/background_unavailable/i.test(s)) return 'background'
  const obj = v && typeof v === 'object' && !Array.isArray(v) ? v : null
  if (obj) {
    const hard = [obj.code, obj.error_code, obj.reason, obj.message, obj.detail,
      obj.refusal?.code, obj.refusal?.message, obj.refusal?.reason, obj.status]
      .filter((x) => typeof x === 'string' && x).join(' ')
    if (/\\bdelivery_failed\\b|\\bdelivery failed\\b/i.test(hard)) return 'delivery_failed'
    if (obj.effect === 'unverifiable' && obj.escalation?.reason === 'delivery_failed'
      && obj.escalation?.target === 'foreground') return null
  }
  if (/\\bdelivery_failed\\b|\\bdelivery failed\\b/i.test(s)) return 'delivery_failed'
  return null
}
const WINDOW = { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5, is_on_screen: true }
function failure() {
  const mode = process.env.CUA_DELIVERY_MODE || 'background'
  if (mode === 'background') return { code: 'background_unavailable', detail: 'stub' }
  if (mode === 'foreground') return { code: 'foreground_unavailable', detail: 'stub' }
  if (mode === 'delivery_failed') return { effect: 'unverifiable', code: 'delivery_failed', detail: 'stub hard failure' }
  if (mode === 'advisory_delivery_failed') return {
    delivery: { mode: 'background' }, effect: 'unverifiable',
    escalation: { reason: 'delivery_failed', target: 'foreground' }, route: 'synthetic_events',
    hint: 'The key was sent but its effect is not confirmed. Read what changed before sending it again.',
    summary: 'Sent a via PostMessage (not verified).',
  }
  if (mode === 'background_delivery_failed') return { effect: 'unverifiable', delivery: { mode: 'background' }, escalation: { reason: 'background_delivery_failed', target: 'foreground' } }
  if (mode === 'unverified') return { effect: 'unverifiable', delivery: { mode: 'background' } }
  if (mode === 'text_stalled') return {
    effect: 'refused', code: 'text_delivery_stalled',
    message: 'text_delivery_stalled: the target did not read text units 1..5 within 2000 ms; those units were inserted and may still appear',
  }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver() {
  if (process.env.CUA_DELIVERY_MODE === 'timeout') {
    const err = new Error('cua-driver click timeout after 30000ms')
    err.kind = 'timeout'
    err.timeoutMs = 30000
    throw err
  }
  return { value: failure(), note: '' }
}
export async function cuaCall(tool, args = {}) {
  switch (tool) {
    case 'check_permissions': return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
    case 'list_windows': {
      if (process.env.CUA_TIMEOUT_GONE === '1') {
        return { windows: [{ ...WINDOW, window_id: 8, title: 'Other', z_index: 9 }] }
      }
      if (process.env.CUA_TIMEOUT_CANDIDATE === '1') {
        return { windows: [WINDOW, { ...WINDOW, window_id: 101, title: 'Confirm', z_index: 9 }] }
      }
      return { windows: [WINDOW] }
    }
    case 'get_window_state': {
      const els = [{ element_index: 0, element_token: 'tok0', role: 'Button', label: 'Save', frame: { x: 140, y: 160, w: 60, h: 24 }, enabled: true }]
      return { window: WINDOW, elements: els, element_count: 1, screenshot_width: 800, screenshot_height: 600, snapshot_id: 's00000001' }
    }
    case 'get_desktop_state': return { screenshot_width: 800, screenshot_height: 600 }
    case 'set_value': return failure()
    default: return { ok: true }
  }
}
`)

const plugin = await loadPlugin(work)
const { check, state: checkState } = makeChecks()

async function fresh(cfgExtra = {}) {
  const { reg, ctx, exec } = makeCtx()
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'hybrid', deliveryMode: 'auto', cursorMotion: 'off',
    ...cfgExtra,
  })
  const call = (name, args = {}) => reg.get(name).execute(args, exec)
  const o = await call('screen_observe', { window_id: 7, mode: 'ax' })
  return { call, obs: o }
}

const hidden = (call, tool, args) => call('computer_do', { action: 'call', tool, args })
const actions = [
  ['click', (call, s) => call('computer_click', { element: 0, snapshot_id: s })],
  ['type', (call, s) => call('computer_type', { text: 'x', snapshot_id: s })],
  ['scroll', (call, s) => call('computer_scroll', { direction: 'down', snapshot_id: s })],
  ['drag', (call, s) => hidden(call, 'computer_drag', { from_x: 1, from_y: 2, to_x: 3, to_y: 4, snapshot_id: s })],
  ['set_value', (call, s) => hidden(call, 'computer_set_value', { element: 0, value: 'x', snapshot_id: s })],
]

for (const mode of ['background', 'foreground', 'delivery_failed']) {
  process.env.CUA_DELIVERY_MODE = mode
  for (const [name, fn] of actions) {
    const { call, obs } = await fresh()
    const r = await fn(call, obs.snapshotId)
    check(`D-${mode}-${name}: ok:false + 未送达`, r.ok === false && /未送达/.test(r.result || ''), r.result)
  }
}

process.env.CUA_DELIVERY_MODE = 'foreground'
{
  const { call, obs } = await fresh()
  const r = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  check('D-foreground-hint: 前台锁提示包含 observe/activate 指引',
    r.ok === false && /被其他窗口\/对话框覆盖/.test(r.result || ''), r.result)
}

process.env.CUA_DELIVERY_MODE = 'timeout'
{
  const { call, obs } = await fresh()
  const r = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  check('D-timeout-click: ok:false + 模态/观察指引',
    r.ok === false && /超时/.test(r.result || '') && /对话框/.test(r.result || '')
      && /screen_observe/.test(r.result || '') && /不要重复点击/.test(r.result || '')
      && /capture/.test(r.result || '') && /Escape 在 Yes\/No/.test(r.result || ''), r.result)
}
{
  const { call, obs } = await fresh()
  const r = await call('computer_type', { text: 'x', snapshot_id: obs.snapshotId })
  check('D-timeout-type: 部分写入警告 + 不要重复输入',
    r.ok === false && /可能已部分写入/.test(r.result || '') && /不要重复输入/.test(r.result || ''), r.result)
}
{
  const { call, obs } = await fresh()
  const r = await call('computer_key', { key: 'escape', snapshot_id: obs.snapshotId })
  check('D-timeout-key: 按键结果未知 + 不要重复按',
    r.ok === false && /按键结果未知/.test(r.result || '') && /不要重复按/.test(r.result || '')
      && /5–10s/.test(r.result || '') && /加速键/.test(r.result || ''), r.result)
}
{
  const { call, obs } = await fresh()
  process.env.CUA_TIMEOUT_CANDIDATE = '1'
  const r = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  delete process.env.CUA_TIMEOUT_CANDIDATE
  check('D-timeout-candidate: 回执带新对话框 window_id',
    r.ok === false && /window_id=101/.test(r.result || '') && /Confirm/.test(r.result || ''), r.result)
}
{
  const { call, obs } = await fresh()
  process.env.CUA_TIMEOUT_GONE = '1'
  const r = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  delete process.env.CUA_TIMEOUT_GONE
  check('D-timeout-gone: 目标已消失 → 不要重试',
    r.ok === false && /目标窗口已从窗口列表消失/.test(r.result || '') && /不要重试/.test(r.result || ''), r.result)
}
{
  const { call, obs } = await fresh({ supersession: 'enforce' })
  const first = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  const second = await call('computer_scroll', { direction: 'down', snapshot_id: obs.snapshotId })
  check('D-timeout-consumed: enforce 下同快照动作被拒',
    first.ok === false && /超时/.test(first.result || '')
      && second.ok === false && /snapshot_consumed/.test(second.result || ''), second.result)
}

process.env.CUA_DELIVERY_MODE = 'unverified'
for (const [name, fn] of actions) {
  const { call, obs } = await fresh()
  const r = await fn(call, obs.snapshotId)
  check(`D-unverified-${name}: 仍为 ok:true`, r.ok === true, r.result)
}

process.env.CUA_DELIVERY_MODE = 'background_delivery_failed'
{
  const { call, obs } = await fresh()
  const r = await call('computer_type', { text: 'x', snapshot_id: obs.snapshotId })
  const bgDfOk = r.ok === true && !/未送达/.test(r.result || '') && /未验证/.test(r.result || '')
  process.env.CUA_DELIVERY_MODE = 'text_stalled'
  const { call: call2, obs: obs2 } = await fresh()
  const r2 = await call2('computer_type', { text: 'x', snapshot_id: obs2.snapshotId })
  check('D-bg-delivery-failed-type: 仍为 ok:true 且不报未送达 + text_delivery_stalled 提示先观察勿重试',
    bgDfOk && r2.ok === false && /text_delivery_stalled/.test(r2.result || '')
      && /可能已部分或全部写入/.test(r2.result || '')
      && /不要直接重试/.test(r2.result || '') && /screen_observe/.test(r2.result || ''),
    `${r.result} | ${r2.result}`)
}

process.env.CUA_DELIVERY_MODE = 'advisory_delivery_failed'
{
  const { call, obs } = await fresh()
  const r = await call('computer_key', { key: 'a', snapshot_id: obs.snapshotId })
  check('D-advisory-delivery-failed-key: 0.52.13 press_key 不报未送达/仍成功未验证',
    r.ok === true && !/未送达/.test(r.result || '') && /未验证/.test(r.result || '')
      && /按键\(a\)完成/.test(r.result || ''), r.result)
}

process.env.CUA_DELIVERY_MODE = 'ok'
for (const [name, fn] of actions) {
  const { call, obs } = await fresh()
  const r = await fn(call, obs.snapshotId)
  check(`D-ok-${name}: 正常成功`, r.ok === true, r.result)
}

delete process.env.CUA_DELIVERY_MODE
cleanupWork(work)
process.exit(checkState.failures > 0 ? 1 : 0)
