/**
 * 阶段 1/2 新增契约测试（无需 cua-driver/真实桌面）：
 * - 新配置键 plumbing 已由 config.plumbing 覆盖；这里验证行为：
 *   frame hash/尺寸/imageDedup、detail/depth/max_nodes、settle_ms/observe_after/expect_effect/readback、
 *   generation_stale、刷新窗口 bounds 变化 → window_changed、DWM 外框缓存 mock、宿主窗口保护、
 *   computer_do status 诊断与 routed data。
 *
 * 运行：node tests/contracts.test.mjs
 */
import { createHash } from 'node:crypto'
import { cpSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks,
  cleanupWork, validateSchema, repoRoot,
} from './lib/harness.mjs'

const work = makeWorkCopy('contracts')
cpSync(join(repoRoot, 'tools'), join(work, 'tools'), { recursive: true })
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'contracts'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  return /unverifiable/i.test(s)
}
export function deliveryFailure() { return null }
import { clearSnapshot } from './snapshot.js'
import { bumpSessionGeneration } from './runtimeState.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
export const stub = {
  window: { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5 },
  elements: [
    { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save', frame: { x: 110, y: 110, w: 60, h: 24 }, depth: 1, enabled: true },
    { element_index: 1, element_token: 'tok-1', role: 'Button', label: 'Cancel', frame: { x: 200, y: 110, w: 60, h: 24 }, depth: 2, enabled: true },
    { element_index: 2, element_token: 'tok-2', role: 'Edit', label: 'Name', value: 'Alice', frame: { x: 110, y: 150, w: 200, h: 30 }, depth: 2, enabled: true },
    { element_index: 3, element_token: 'tok-3', role: 'Text', label: 'Hint', frame: { x: 110, y: 200, w: 100, h: 20 }, depth: 3 },
    { element_index: 4, element_token: 'tok-4', role: 'Document', label: '', value: 'body text', frame: { x: 110, y: 240, w: 400, h: 200 }, depth: 3 },
    { element_index: 5, element_token: 'tok-5', role: 'Edit', label: 'Password', value: 'secret', is_password: true, frame: { x: 110, y: 460, w: 200, h: 30 }, depth: 2, enabled: true },
  ],
  screenshot: PNG,
  snapSeq: 0,
  deliverCalls: [],
  windowCalls: 0,
  verifyCalls: 0,
  verifyStatus: 'satisfied',
  clickMode: 'ok',
  typeMode: 'ok',
  bumpOnNextAction: false,
  clearSnapshotOnNextAction: false,
}
function cloneWindow() { return { ...stub.window, bounds: { ...stub.window.bounds } } }
export async function cuaCall(tool, args = {}) {
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
  if (tool === 'list_windows') return { windows: [cloneWindow()] }
  if (tool === 'list_apps') return { apps: [{ name: 'Stub', pid: 42, bundle_id: '', launch_path: '' }] }
  if (tool === 'get_desktop_state') return { screenshot_png_b64: stub.screenshot, screenshot_mime_type: 'image/png', screenshot_width: 800, screenshot_height: 600 }
  if (tool === 'get_window_state') {
    stub.windowCalls++
    if (!args.include_screenshot && !args.include_accessibility_tree) {
      return { window: cloneWindow(), elements: stub.elements.map((e) => ({ ...e })), screenshot_png_b64: stub.screenshot, screenshot_mime_type: 'image/png', screenshot_width: 800, screenshot_height: 600, snapshot_id: 'snap-x' }
    }
    const seq = args.include_screenshot && args.include_accessibility_tree === false ? 'snap-cap' : 'snap-' + (++stub.snapSeq)
    return {
      window: cloneWindow(), elements: stub.elements.map((e) => ({ ...e })),
      element_count: stub.elements.length, total_element_count: stub.elements.length,
      screenshot_png_b64: stub.screenshot, screenshot_mime_type: 'image/png',
      screenshot_width: 800, screenshot_height: 600, snapshot_id: seq,
    }
  }
  if (tool === 'verify_state') {
    stub.verifyCalls++
    return {
      status: stub.verifyStatus, stable: stub.verifyStatus !== 'unknown',
      predicates: (args.expect || []).map((e, i) => ({
        index: i, status: stub.verifyStatus,
        unknown_reason: stub.verifyStatus === 'unknown' ? 'observation_unavailable' : null,
        observed_json: JSON.stringify({ ok: stub.verifyStatus === 'satisfied' }),
      })),
    }
  }
  if (tool === 'zoom') return { screenshot_png_b64: stub.screenshot, width: 200, height: 150 }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver(tool, payload = {}) {
  stub.deliverCalls.push({ tool, payload: { ...payload } })
  if (stub.bumpOnNextAction) {
    stub.bumpOnNextAction = false
    bumpSessionGeneration('test-race')
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  if (stub.clearSnapshotOnNextAction) {
    stub.clearSnapshotOnNextAction = false
    clearSnapshot()
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  if (tool === 'click' || tool === 'hotkey' || tool === 'press_key' || tool === 'scroll' || tool === 'drag') {
    if (stub.clickMode === 'unverified') return { value: { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } }, note: '' }
    if (stub.clickMode === 'refused') return { value: { refusal: { code: 'element_not_visible' }, delivery: { mode: 'background' } }, note: '' }
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  if (tool === 'type_text') {
    const el = payload.element_token
      ? stub.elements.find((e) => e.element_token === payload.element_token)
      : stub.elements.find((e) => e.role === 'Document')
    if (el) el.value = String(payload.text || '')
    const unverified = stub.typeMode === 'unverified'
    return {
      value: unverified ? { ok: true, effect: 'unverifiable', delivery: { mode: 'background' } } : { ok: true, effect: 'confirmed', delivery: { mode: 'background' } },
      note: '',
    }
  }
  if (tool === 'set_value') {
    const el = stub.elements.find((e) => e.element_token === payload.element_token)
    if (el) el.value = String(payload.value || '')
    return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
  }
  return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
}
`)

const plugin = await loadPlugin(work)
const mod = await import(pathToFileURL(join(work, 'index.js')).href)
const { check, state } = makeChecks()
const stubMod = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const stub = stubMod.stub
const allDefs = () => mod.toolDefinitions()
const defOf = (name) => allDefs().find((d) => d.name === name)

function resetStub() {
  stub.window.bounds = { x: 100, y: 100, width: 800, height: 600 }
  stub.window.title = 'Stub'
  stub.elements = [
    { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save', frame: { x: 110, y: 110, w: 60, h: 24 }, depth: 1, enabled: true },
    { element_index: 1, element_token: 'tok-1', role: 'Button', label: 'Cancel', frame: { x: 200, y: 110, w: 60, h: 24 }, depth: 2, enabled: true },
    { element_index: 2, element_token: 'tok-2', role: 'Edit', label: 'Name', value: 'Alice', frame: { x: 110, y: 150, w: 200, h: 30 }, depth: 2, enabled: true },
    { element_index: 3, element_token: 'tok-3', role: 'Text', label: 'Hint', frame: { x: 110, y: 200, w: 100, h: 20 }, depth: 3 },
    { element_index: 4, element_token: 'tok-4', role: 'Document', label: '', value: 'body text', frame: { x: 110, y: 240, w: 400, h: 200 }, depth: 3 },
    { element_index: 5, element_token: 'tok-5', role: 'Edit', label: 'Password', value: 'secret', is_password: true, frame: { x: 110, y: 460, w: 200, h: 30 }, depth: 2, enabled: true },
  ]
  stub.screenshot = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
  stub.snapSeq = 0
  stub.deliverCalls = []
  stub.windowCalls = 0
  stub.verifyCalls = 0
  stub.verifyStatus = 'satisfied'
  stub.clickMode = 'ok'
  stub.typeMode = 'ok'
  stub.bumpOnNextAction = false
  stub.clearSnapshotOnNextAction = false
}

async function fresh(cfgExtra = {}, { imageCapable = true } = {}) {
  resetStub()
  const { reg, ctx, exec } = makeCtx({
    services: makeServices(),
    agent: {
      id: 'contracts-agent',
      options: { provider: 'p', model: 'm' },
      session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
    },
  })
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off',
    actionGuard: 'off', visualEnhance: 'off', batchMode: 'off', imageDedup: 'off',
    hostWindowGuard: 'auto', ...cfgExtra,
  })
  const call = async (name, args = {}) => {
    const def = defOf(name)
    if (!def) return { ok: false, result: `missing ${name}` }
    return def.execute(args, exec)
  }
  const obs = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  return { call, obs, exec, ctx, reg }
}

// ── A. frame hash / 尺寸 / imageDedup ─────────────────────────────
{
  const { call } = await fresh({ imageDedup: 'auto' })
  const expectedHash = createHash('sha256').update(Buffer.from(stub.screenshot, 'base64')).digest('hex')
  const r1 = await call('screen_observe', { window_id: 7, mode: 'native', force: true })
  check('A1 native 观察返回 imageHash + 附件 sha256/尺寸',
    r1.ok === true && r1.imageHash === expectedHash && r1.image?.sha256 === expectedHash
      && r1.image?.capturedWidth === 800 && r1.image?.capturedHeight === 600
      && r1.image?.deliveredWidth === 1 && r1.image?.deliveredHeight === 1,
    JSON.stringify({ hash: r1.imageHash, img: r1.image }))
  const r2 = await call('screen_observe', { window_id: 7, mode: 'native', force: true })
  check('A2 imageDedup=auto 同帧跳过重复附件',
    r2.ok === true && r2.imageSkipped === true && r2.image === undefined && r2.imageHash === expectedHash,
    JSON.stringify({ skipped: r2.imageSkipped, hash: r2.imageHash, hasImage: Boolean(r2.image) }))
  const r3 = await call('screen_observe', { window_id: 7, mode: 'native', force: true, force_image: true })
  check('A3 force_image=true 强制重发', r3.ok === true && r3.imageSkipped !== true && Boolean(r3.image?.attachmentId))
  stub.screenshot = Buffer.from('changed-frame').toString('base64')
  const r4 = await call('screen_observe', { window_id: 7, mode: 'native', force: true })
  check('A4 帧变化后 hash 变化并重新附加',
    r4.ok === true && r4.imageHash !== expectedHash && Boolean(r4.image?.attachmentId))
  const schemaIssues = validateSchema(defOf('screen_observe').output.schema, r2)
  check('A5 跳过帧回执通过输出 schema', schemaIssues.length === 0, schemaIssues.join(' | '))
}

// ── B. detail/depth/max_nodes ─────────────────────────────────────
{
  const { call } = await fresh()
  const r = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, depth: 2, max_nodes: 3 })
  check('B1 depth/max_nodes 过滤保留原始编号并标注计数',
    r.ok === true && r.elements.length === 3 && r.elements.map((e) => e.index).join(',') === '0,1,2'
      && r.totalElementCount === 6 && r.shownElementCount === 3 && r.truncated === true && r.observeDetail === 'default',
    JSON.stringify({ els: r.elements, total: r.totalElementCount, shown: r.shownElementCount }))
  const summary = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, detail: 'summary' })
  check('B2 detail=summary 保留带 label/value 元素',
    summary.ok === true && summary.observeDetail === 'summary'
      && summary.elements.some((e) => e.index === 0) && summary.elements.some((e) => e.index === 2)
      && !summary.elements.some((e) => e.index === 4), JSON.stringify(summary.elements.map((e) => e.index)))
  const compact = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, detail: 'compact' })
  check('B3 detail=compact 使用简短文本行', compact.ok === true
    && /\[0\] 按钮 "Save"/.test(compact.result) && !/@\(/.test(compact.result.split('\n').find((l) => l.startsWith('[0]')) || ''), String(compact.result).slice(0, 120))
  let invalidDetail
  try { invalidDetail = await call('screen_observe', { window_id: 7, detail: 'bogus' }) } catch (err) {
    invalidDetail = { ok: false, result: String(err?.message || err) }
  }
  check('B4 非法 detail 拒绝', invalidDetail.ok === false && /detail/.test(invalidDetail.result), String(invalidDetail.result).slice(0, 100))
  const invalidDepth = await call('screen_observe', { window_id: 7, depth: 17 })
  check('B5 depth 越界拒绝', invalidDepth.ok === false && /depth/.test(invalidDepth.result), String(invalidDepth.result).slice(0, 100))
  const invalidNodes = await call('screen_observe', { window_id: 7, max_nodes: 0 })
  check('B6 max_nodes 越界拒绝', invalidNodes.ok === false && /max_nodes/.test(invalidNodes.result), String(invalidNodes.result).slice(0, 100))
}

// ── B7 fastMode=balanced：Fast Mode 2.0 smart 预算、完整快照与本地 query ──
{
  const { call } = await fresh({ fastMode: 'balanced' })
  const small = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  const hint1 = await call('screen_observe', { window_id: 7, mode: 'ax' })
  const hint2 = await call('screen_observe', { window_id: 7, mode: 'ax' })
  const hintLine = hint1.result.split('\n').find((l) => l.startsWith('[0]')) || ''
  const hint2Line = hint2.result.split('\n').find((l) => l.startsWith('[0]')) || ''
  check('B7 fastMode=balanced 小树默认 smart（force 恢复默认）；重复 header 提示/静态说明去重', small.ok === true
    && small.observeDetail === undefined && small.elements.length === 6
    && /@\(/.test(small.result.split('\n').find((l) => l.startsWith('[0]')) || '')
    && hint1.ok === true && hint1.observeDetail === 'smart' && hint1.elements.length === 6 && hint1.truncated === false
    && /@\d+,\d+/.test(hintLine) && !/@\(/.test(hintLine)
    && /文档窗口提示/.test(hint1.result) && /坐标=窗口截图/.test(hint1.result)
    && hint2.ok === true && hint2.observeDetail === 'smart' && hint2.elements.length === 6
    && !/文档窗口提示/.test(hint2.result) && !/坐标=窗口截图/.test(hint2.result),
    JSON.stringify({ detail: small.observeDetail, n: small.elements.length, hintDetail: hint1.observeDetail, hintLine,
      hint1: /文档窗口提示/.test(hint1.result), hint2: /文档窗口提示/.test(hint2.result),
      coord1: /坐标=窗口截图/.test(hint1.result), coord2: /坐标=窗口截图/.test(hint2.result) }))

  stub.elements = Array.from({ length: 65 }, (_, i) => ({
    element_index: i, element_token: `tok-${i}`, role: 'Button', label: `Item-${i}`,
    frame: { x: 100 + (i % 10) * 50, y: 100 + Math.floor(i / 10) * 30, w: 40, h: 20 },
    depth: 2, enabled: true,
  }))
  stub.elements[0] = { ...stub.elements[0], role: 'Edit', label: 'Name', value: 'Alice' }
  const big = await call('screen_observe', { window_id: 7, mode: 'ax' })
  check('B8 fastMode=balanced 大树默认 smart 索引一次覆盖全部元素并保留值/坐标', big.ok === true
    && big.observeDetail === 'smart' && big.elements.length === 65
    && big.totalElementCount === 65 && big.shownElementCount === 65 && big.truncated === false
    && /\[0\] 输入框 "Name" =Alice/.test(big.result)
    && /@\d+,\d+/.test(big.result.split('\n').find((l) => l.startsWith('[0]')) || ''),
    JSON.stringify({ detail: big.observeDetail, n: big.elements.length, total: big.totalElementCount, truncated: big.truncated, line0: (big.result || '').split('\n').find((l) => l.startsWith('[0]')) }))

  const detailDefault = await call('screen_observe', { window_id: 7, mode: 'ax', detail: 'default' })
  check('B9 fastMode=balanced 显式 detail 只覆盖行格式，仍按动态预算展示', detailDefault.ok === true
    && detailDefault.observeDetail === 'default' && detailDefault.elements.length === 65
    && detailDefault.truncated === false
    && /@\(/.test(detailDefault.result.split('\n').find((l) => l.startsWith('[0]')) || ''),
    JSON.stringify({ detail: detailDefault.observeDetail, n: detailDefault.elements.length, truncated: detailDefault.truncated }))

  const explicitNodes = await call('screen_observe', { window_id: 7, mode: 'ax', max_nodes: 50 })
  const localQuery = await call('screen_observe', { window_id: 7, mode: 'ax', query: 'Item-60' })
  check('B10 fastMode=balanced 显式 max_nodes 覆盖展示上限；本地 query 保留快照', explicitNodes.ok === true
    && explicitNodes.observeDetail === 'smart' && explicitNodes.elements.length === 50
    && explicitNodes.truncated === true
    && localQuery.ok === true && localQuery.snapshotId === explicitNodes.snapshotId
    && localQuery.elementCount === 1 && /Item-60/.test(localQuery.result)
    && /保留当前动作快照/.test(localQuery.result),
    JSON.stringify({ detail: explicitNodes.observeDetail, n: explicitNodes.elements.length, qSnap: localQuery.snapshotId, shownSnap: explicitNodes.snapshotId, qn: localQuery.elementCount }))

  const forced = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  stub.clickMode = 'unverified'
  const autoPost = await call('computer_click', { element: 0, snapshot_id: forced.snapshotId })
  stub.clickMode = 'ok'
  check('B11 fastMode=balanced force=true 恢复完整树；unverified click 自动附加 post_observe', forced.ok === true
    && forced.observeDetail === undefined && forced.elements.length === 65
    && !forced.truncated
    && autoPost.ok === true && autoPost.post_observe && autoPost.post_observe.status === 'unchanged'
    && /动作后复核/.test(autoPost.result) && /窗口 AX 未变化/.test(autoPost.result) && /可继续使用当前快照/.test(autoPost.result),
    JSON.stringify({ detail: forced.observeDetail, n: forced.elements.length, post: autoPost.post_observe || null }))
}

// ── C. settle_ms / observe_after / expect_effect / readback ────────
{
  const { call, obs } = await fresh({ verifyAfterAction: 'off' })
  const bad = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId, settle_ms: -1 })
  check('C1 settle_ms 负值派发前拒绝且零驱动调用',
    bad.ok === false && /settle_ms/.test(bad.result) && stub.deliverCalls.length === 0, String(bad.result).slice(0, 100))
  const bad2 = await call('computer_click', { element: 0, settle_ms: 2001 })
  check('C1b settle_ms >2000 拒绝且零驱动调用', bad2.ok === false && stub.deliverCalls.length === 0)

  const t0 = Date.now()
  const r = await call('computer_click', {
    element: 0, snapshot_id: obs.snapshotId, settle_ms: 30, observe_after: true,
    expect_effect: JSON.stringify([{ element: { selector: { role: 'Button', label_contains: 'Save' }, exists: true } }]),
  })
  const elapsed = Date.now() - t0
  check('C2 settle_ms 等待生效', r.ok === true && elapsed >= 25, `elapsed=${elapsed}`)
  check('C3 observe_after 产出结构化 post_observe',
    r.ok === true && r.post_observe && ['changed', 'unchanged', 'structural'].includes(r.post_observe.status)
      && typeof r.post_observe.changed === 'boolean', JSON.stringify(r.post_observe))
  check('C4 expect_effect 复用 verify_state 返回 verification',
    r.verification?.status === 'satisfied' && stub.verifyCalls === 1
      && Array.isArray(r.verification.results) && r.verification.results[0]?.status === 'satisfied',
    JSON.stringify(r.verification))
  check('C5 回执文本包含动作后复核与效果验证注记',
    /动作后复核/.test(r.result) && /效果验证/.test(r.result), String(r.result).slice(-220))

  // 输入回读结构化：unverified type 触发回读，不回显正文
  stub.typeMode = 'unverified'
  await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  const tr = await call('computer_type', { text: 'NEW-BODY-VALUE', settle_ms: 0 })
  check('C6 type 未验证触发结构化 readback（不含正文）',
    tr.ok === true && tr.readback?.status === 'verified' && tr.readback?.requestedLen === 14
      && !JSON.stringify(tr).includes('NEW-BODY-VALUE') && /输入回读：一致/.test(tr.result),
    JSON.stringify({ rb: tr.readback, hasLeak: JSON.stringify(tr).includes('NEW-BODY-VALUE') }))
  const issues = validateSchema(defOf('computer_type').output.schema, tr)
  check('C7 readback 字段通过输出 schema', issues.length === 0, issues.join(' | '))

  // 拒绝时不等待、不自动观察
  stub.typeMode = 'ok'
  const { call: call2, obs: obs2 } = await fresh()
  stub.clickMode = 'refused'
  const refused = await call2('computer_click', {
    element: 0, snapshot_id: obs2.snapshotId, settle_ms: 500, observe_after: true, expect_effect: '[{"element":{"selector":{"label_contains":"Save"},"exists":true}}]',
  })
  check('C8 拒绝动作 observe_after 标记 skipped（未自动复核）',
    refused.ok === false && refused.post_observe?.status === 'skipped'
      && /未复核/.test(refused.result), JSON.stringify({ ob: refused.post_observe, res: String(refused.result).slice(0, 100) }))

  // expect_effect 不可用/unknown 永不改动作成功，但 status 如实
  const c9 = await fresh()
  stub.verifyStatus = 'unknown'
  const ru = await c9.call('computer_click', {
    element: 1, expect_effect: [{ element: { selector: { label_contains: 'Save' }, exists: true } }],
  })
  check('C9 expect_effect unknown → verification.status=unknown（动作仍成功）',
    ru.ok === true && ru.verification?.status === 'unknown', JSON.stringify({ ok: ru.ok, v: ru.verification, r: String(ru.result).slice(0, 80) }))
}

// ── D. generation_stale / window_changed ──────────────────────────
{
  const { call, obs } = await fresh()
  stub.bumpOnNextAction = true
  const r = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  check('D1 动作期间换代 → [generation_stale] 回执并清快照',
    r.ok === false && /\[generation_stale\]/.test(r.result), String(r.result).slice(0, 140))
  const next = await call('computer_click', { element: 0 })
  check('D2 generation 变化后旧快照不可用', next.ok === false && /snapshot_missing/.test(next.result), String(next.result).slice(0, 120))

  const f = await fresh()
  stub.window.bounds.x = 300
  const rr = await f.call('computer_click', {
    element: 0, snapshot_id: f.obs.snapshotId, observe_after: true,
  })
  check('D3 动作后窗口 bounds 变化 → post_observe stale/window_changed 清快照',
    rr.post_observe?.status === 'stale' && rr.post_observe?.staleKind === 'window_changed'
      && rr.post_observe?.cleared === true && /window_changed/.test(rr.result),
    JSON.stringify(rr.post_observe))
}

// ── E. DWM frame 只读诊断（mock spawn + 缓存）─────────────────────
{
  await fresh()
  const { getWindowFrameInfo } = await import(pathToFileURL(join(work, 'lib', 'windowsFrame.js')).href)
  const spawns = []
  const payload = {
    ok: true, hwnd: 1234, source: 'dwm', dwmHr: 0,
    windowRect: { x: 10, y: 20, w: 800, h: 600 },
    extendedFrameBounds: { x: 18, y: 20, w: 784, h: 600 },
    inset: { left: 8, right: 8, top: 0, bottom: 0 }, hasWindowRect: true,
  }
  const fakeSpawn = (cmd, argv) => {
    spawns.push({ cmd, argv })
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.kill = () => {}
    process.nextTick(() => {
      child.stdout.emit('data', JSON.stringify(payload) + '\n')
      child.emit('close', 0)
    })
    return child
  }
  const a = await getWindowFrameInfo(1234, { spawnFn: fakeSpawn })
  const b = await getWindowFrameInfo(1234, { spawnFn: fakeSpawn })
  check('E1 DWM frame 解析 + 8px inset', a.ok === true && a.extendedFrameBounds.x === 18 && a.inset.left === 8, JSON.stringify(a))
  check('E2 DWM frame 结果缓存（同 hwnd 只 spawn 一次）', spawns.length === 1 && b.extendedFrameBounds.w === 784, `spawns=${spawns.length}`)
  const bad = await getWindowFrameInfo(1234, { spawnFn: (cmd, argv) => {
    const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.kill = () => {}
    process.nextTick(() => { child.stdout.emit('data', 'not-json\n'); child.emit('close', 0) })
    return child
  } })
  check('E3 缓存命中时不重复 spawn（坏输出也被缓存挡掉）', bad.ok === true && spawns.length === 1)
}

// ── F. 宿主窗口保护 ───────────────────────────────────────────────
{
  const { call, obs } = await fresh()
  const { __setHostWindowResolverForTests, ensureHostWindowInfo } = await import(pathToFileURL(join(work, 'lib', 'hostWindow.js')).href)
  __setHostWindowResolverForTests(() => ({ windows: [{ hwnd: 7, pid: 42 }], source: 'test' }))
  const info = await ensureHostWindowInfo(null, { hostWindowGuard: 'auto' })
  check('F1 宿主窗口身份解析（确定性 hwnd/pid）', info.windowIds.has(7) && info.pids.has(42))
  const before = stub.deliverCalls.length
  const denied = await call('computer_click', { element: 0, snapshot_id: obs.snapshotId })
  check('F2 对宿主窗口动作 → [host_window_protected] 且零派发',
    denied.ok === false && /\[host_window_protected\]/.test(denied.result) && stub.deliverCalls.length === before,
    String(denied.result).slice(0, 140))
  const obsOk = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  check('F3 宿主窗口观察仍允许', obsOk.ok === true)
  const expHost = await call('computer_activate', { window_id: 7, pid: 42 })
  check('F3b 显式目标工具（activate 宿主窗口）被 host guard 拒绝',
    expHost.ok === false && /\[host_window_protected\]/.test(String(expHost.result)), String(expHost.result).slice(0, 120))
  const expOther = await call('computer_menu', { window_id: 777, pid: 777, path: ['File', 'Save'] })
  check('F3c 显式目标为其它窗口时不因宿主快照误拦',
    expOther.ok === true && /已调用菜单路径/.test(String(expOther.result)) && !/host_window_protected/.test(String(expOther.result)),
    String(expOther.result).slice(0, 120))
  const { call: callOff, obs: obsOff } = await fresh({ hostWindowGuard: 'off' })
  __setHostWindowResolverForTests(() => ({ windows: [{ hwnd: 7, pid: 42 }], source: 'test' }))
  const allowed = await callOff('computer_click', { element: 0, snapshot_id: obsOff.snapshotId })
  check('F4 hostWindowGuard=off 允许', allowed.ok === true)
  __setHostWindowResolverForTests(null)
  const autoInfo = await ensureHostWindowInfo(null, { hostWindowGuard: 'auto' })
  check('F5 默认测试/Node 环境仅 process-only（不误拦）', autoInfo.status === 'process-only' && autoInfo.source === 'process', JSON.stringify({ status: autoInfo.status, source: autoInfo.source }))
}

// ── G. status 诊断 + routed data ─────────────────────────────────
{
  const { call } = await fresh({ surfaceMode: 'dispatcher', batchMode: 'off', visualEnhance: 'off' })
  const st = await call('computer_do', { action: 'status' })
  check('G1 status 返回结构化 diagnostics 与动态计数',
    st.ok === true && st.diagnostics?.generation >= 0
      && st.diagnostics?.featureFlags?.visualEnhance === 'off'
      && st.diagnostics?.driver !== undefined
      && /会话代次=/.test(st.result) && /隐藏 23 个/.test(st.result),
    String(st.result).slice(0, 180))
  check('G1b status diagnostics 含能力—应用面摘要',
    st.diagnostics?.capabilitySurface?.version === 1
      && st.diagnostics?.capabilitySurface?.capabilityCount === 24
      && st.diagnostics?.capabilitySurface?.conditionCount === 9
      && st.diagnostics?.capabilitySurface?.taskFamilyCount === 9
      && Array.isArray(st.diagnostics?.capabilitySurface?.conditions)
      && st.diagnostics.capabilitySurface.conditions.includes('canvas-self-drawn')
      && st.diagnostics.capabilitySurface.taskFamilies.includes('form-entry'),
    JSON.stringify(st.diagnostics?.capabilitySurface))
  const issues = validateSchema(defOf('computer_do').output.schema, st)
  check('G2 status diagnostics 通过输出 schema', issues.length === 0, issues.join(' | '))

  const { call: call2, obs } = await fresh({ surfaceMode: 'dispatcher' })
  const routed = await call2('computer_do', {
    action: 'call', tool: 'computer_click',
    args: { element: 0, snapshot_id: obs.snapshotId, observe_after: true, expect_effect: [{ element: { selector: { label_contains: 'Save' }, exists: true } }] },
  })
  check('G3 computer_do 路由透传 post_observe/verification 到 data',
    routed.ok === true && routed.data?.post_observe && routed.data?.verification?.status === 'satisfied',
    JSON.stringify(routed.data))
}

// ── H. 错误码 / meta 与后置验证脱敏（D9） ────────────────────────
{
  const { ACTION_META } = await import(pathToFileURL(join(work, 'lib', 'actionMeta.js')).href)
  const { call } = await fresh({ visualEnhance: 'auto' })
  const invalidExpect = await call('computer_verify', { window_id: 7, pid: 42, expect: '{bad' })
  const badMeta = invalidExpect?.[ACTION_META] || {}
  check('H1 非法 expect 报 INVALID_ARGUMENT 且未发送（not_sent/never）',
    invalidExpect.ok === false && badMeta.code === 'INVALID_ARGUMENT'
      && badMeta.actionSent === false && badMeta.dispatchStatus === 'not_sent' && badMeta.retry === 'never',
    JSON.stringify(badMeta))

  const invalidVis = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'region_changed', region: 'bad' }] })
  const visMeta = invalidVis?.[ACTION_META] || {}
  check('H2 visual_expect 非法 region 报 INVALID_ARGUMENT（不再 OPERATION_FAILED）',
    invalidVis.ok === false && /visual_expect\[0\]\.region/.test(String(invalidVis.result))
      && visMeta.code === 'INVALID_ARGUMENT' && /visual_expect\[0\]\.region/.test(String(invalidVis.result)),
    JSON.stringify({ meta: visMeta, result: String(invalidVis.result).slice(0, 140) }))

  const s = await fresh()
  const san = await s.call('computer_click', {
    element: 0,
    expect_effect: [{ window: { exists: true } }],
  })
  const vr = san.verification?.results?.[0]
  check('H3 expect_effect 保留状态但剥离 expect/observed 原文',
    san.ok === true && san.verification?.status === 'satisfied' && Boolean(vr)
      && vr.index === 0 && vr.status === 'satisfied' && vr.expect === undefined && vr.observed === undefined,
    JSON.stringify({ verification: san.verification }))

  stub.verifyStatus = 'unavailable'
  const un = await s.call('computer_click', {
    element: 0,
    expect_effect: [{ window: { exists: true } }],
  })
  check('H4 expect_effect 保留 unavailable（不折叠为 unknown）',
    un.ok === true && un.verification?.status === 'unavailable'
      && un.verification?.results?.[0]?.status === 'unavailable',
    JSON.stringify(un.verification))
  stub.verifyStatus = 'satisfied'
  const badVisOff = await fresh({ visualEnhance: 'off' })
  const offRegion = await badVisOff.call('computer_click', { element: 0, verify_region: '0,0,10,10' })
  check('H5 visualEnhance=off：verify_region 报 [visual_enhance_disabled] 且零派发',
    offRegion.ok === false && /\[visual_enhance_disabled\]/.test(String(offRegion.result))
      && stub.deliverCalls.length === 0,
    String(offRegion.result).slice(0, 140))
}

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (!state.failures) cleanupWork(work)
process.exit(state.failures ? 1 : 0)
