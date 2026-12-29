/**
 * 阶段 3：可选视觉增强模块测试（visualEnhance 默认 off，零 helper 调用）。
 * 通过模块测试钩子覆盖 OCR/SoM 标注/像素区域验证/视觉谓词/弹窗只读观察，
 * 不依赖 WinRT/真实 PowerShell。
 *
 * 运行：node tests/visual-enhance.test.mjs
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  makeWorkCopy, writeStubDriver, loadPlugin, makeServices, makeCtx, makeChecks,
  cleanupWork, validateSchema,
} from './lib/harness.mjs'

const work = makeWorkCopy('visual')
writeStubDriver(work, `
export const CUA_BIN = 'stub'
export const CUA_SESSION = 'visual'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  return /unverifiable/i.test(s)
}
export function deliveryFailure() { return null }

export const stub = {
  window: { pid: 42, window_id: 7, app_name: 'Stub', title: 'Stub', bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5 },
  elements: [],
  snapSeq: 0,
  deliverCalls: [],
  verifyCalls: 0,
  throwDeliver: null,
}
export async function cuaCall(tool, args = {}) {
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, postmessage: true }
  if (tool === 'list_windows') return { windows: [{ ...stub.window, bounds: { ...stub.window.bounds } }] }
  if (tool === 'list_apps') return { apps: [{ name: 'Stub', pid: 42, bundle_id: '', launch_path: '' }] }
  if (tool === 'get_window_state') {
    return {
      window: { ...stub.window, bounds: { ...stub.window.bounds } },
      elements: stub.elements.map((e) => ({ ...e, frame: e.frame ? { ...e.frame } : undefined })),
      element_count: stub.elements.length, total_element_count: stub.elements.length,
      screenshot_png_b64: globalThis.__VISUAL_PNG || 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
      screenshot_mime_type: 'image/png', screenshot_width: 800, screenshot_height: 600,
      snapshot_id: 'snap-' + (++stub.snapSeq),
    }
  }
  if (tool === 'verify_state') {
    stub.verifyCalls++
    return { status: 'satisfied', stable: true, predicates: (args.expect || []).map((e, i) => ({ index: i, status: 'satisfied', unknown_reason: null, observed_json: '{}' })) }
  }
  return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
}
export async function cuaDeliver(tool, payload = {}) {
  if (stub.throwDeliver) {
    const msg = String(stub.throwDeliver)
    stub.throwDeliver = null
    throw new Error(msg)
  }
  stub.deliverCalls.push({ tool, payload: { ...payload } })
  return { value: { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }, note: '' }
}
`)

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
const plugin = await loadPlugin(work)
const mod = await import(pathToFileURL(join(work, 'index.js')).href)
const stubMod = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const stub = stubMod.stub
const ocrMod = await import(pathToFileURL(join(work, 'lib', 'visual', 'ocr.js')).href)
const pixelMod = await import(pathToFileURL(join(work, 'lib', 'visual', 'pixel.js')).href)
const popupMod = await import(pathToFileURL(join(work, 'lib', 'visual', 'popup.js')).href)
const runtimeMod = await import(pathToFileURL(join(work, 'lib', 'runtimeState.js')).href)
const { evaluatePixelStats, PIXEL_DEFAULTS } = await import(pathToFileURL(join(work, 'lib', 'pixelEffect.js')).href)
const { check, state } = makeChecks()
const defOf = (name) => mod.toolDefinitions().find((d) => d.name === name)
let hookCalls = { ocr: 0, pixel: [], popup: [] }
let pixelImpl = null
let ocrImpl = null

function defaultElements() {
  return [
    { element_index: 0, element_token: 'tok-0', role: 'Button', label: 'Save', frame: { x: 110, y: 110, w: 60, h: 24 }, enabled: true },
    { element_index: 1, element_token: 'tok-1', role: 'Edit', label: 'Name', value: 'Alice', frame: { x: 110, y: 150, w: 200, h: 30 }, enabled: true },
    { element_index: 2, element_token: 'tok-2', role: 'Text', label: 'Hint', frame: { x: 110, y: 200, w: 100, h: 20 } },
    { element_index: 3, element_token: 'tok-3', role: 'Document', label: '', value: 'body', frame: { x: 110, y: 240, w: 400, h: 200 } },
    { element_index: 4, element_token: 'tok-4', role: 'Button', label: 'Cancel', frame: { x: 200, y: 110, w: 60, h: 24 }, enabled: true },
    { element_index: 5, element_token: 'tok-5', role: 'Edit', label: 'Password', value: 'secret', is_password: true, frame: { x: 110, y: 460, w: 200, h: 30 }, enabled: true },
  ]
}

async function fresh(cfgExtra = {}, { imageCapable = true } = {}) {
  hookCalls = { ocr: 0, pixel: [], popup: [] }
  ocrMod.__resetOcrForTests()
  pixelMod.__resetPixelProbeForTests()
  popupMod.__resetPopupForTests()
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    if (req.op === 'capture_before') return { ok: true, width: req.region.w, height: req.region.h }
    if (req.op === 'compare_after') return { ok: true, width: req.region.w, height: req.region.h, totalPixels: 2500, changedPixels: 100, bounds: { x: 1, y: 2, w: 10, h: 8 }, maxDelta: 90 }
    if (req.op === 'annotate') return { ok: true, pngBase64: PNG, width: 800, height: 600 }
    if (req.op === 'discard_baseline') return { ok: true, token: req.token, discarded: true }
    return { ok: false, code: 'pixel_probe_unavailable', error: 'unknown op' }
  }
  pixelMod.__setPixelProbeForTests((req) => pixelImpl(req))
  ocrImpl = async () => ({ ok: true, lines: [], width: 800, height: 600, source: 'winrt-ocr' })
  ocrMod.__setOcrImplForTests((req) => {
    hookCalls.ocr++
    return ocrImpl(req)
  })
  stub.elements = defaultElements()
  stub.snapSeq = 0
  stub.deliverCalls = []
  stub.verifyCalls = 0
  stub.throwDeliver = null
  const services = imageCapable ? makeServices() : makeServices({ llm: null })
  const { ctx, exec } = makeCtx({
    services,
    agent: {
      id: 'visual-agent',
      options: { provider: 'p', model: 'm' },
      session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
    },
  })
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off',
    actionGuard: 'off', verifyAfterAction: 'off', imageDedup: 'off',
    batchMode: 'off', visualEnhance: 'auto', hostWindowGuard: 'auto', ...cfgExtra,
  })
  const call = async (name, args = {}) => {
    const def = defOf(name)
    if (!def) return { ok: false, result: `missing ${name}` }
    return def.execute(args, exec)
  }
  const obs = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  return { call, obs, exec, ctx }
}

// ── A. 默认 off：全部拒绝且零 helper 调用 ─────────────────────────
{
  const { call, obs } = await fresh({ visualEnhance: 'off' })
  const o1 = await call('screen_observe', { window_id: 7, ocr: true })
  check('A1 off：ocr=true → [visual_enhance_disabled] 且 OCR helper 未调用',
    o1.ok === false && /\[visual_enhance_disabled\]/.test(o1.result) && hookCalls.ocr === 0,
    String(o1.result).slice(0, 120))
  const o2 = await call('screen_observe', { window_id: 7, annotate: true })
  check('A2 off：annotate=true → [visual_enhance_disabled] 且像素 helper 未调用',
    o2.ok === false && /\[visual_enhance_disabled\]/.test(o2.result) && hookCalls.pixel.length === 0,
    String(o2.result).slice(0, 120))
  const o3 = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  check('A3 off：普通观察不自动 OCR', o3.ok === true && o3.ocr === undefined && hookCalls.ocr === 0)
  const c1 = await call('computer_click', { element: 0, verify_region: '0,0,20,20' })
  check('A4 off：verify_region 派发前拒绝且零派发',
    c1.ok === false && /\[visual_enhance_disabled\]/.test(c1.result) && stub.deliverCalls.length === 0,
    String(c1.result).slice(0, 140))
  const v1 = await call('computer_verify', { window_id: 7, visual_expect: [{ type: 'text_contains', text: 'Save' }] })
  check('A5 off：visual_expect 拒绝 [visual_enhance_disabled] 且零 helper/驱动',
    v1.ok === false && /\[visual_enhance_disabled\]/.test(v1.result) && hookCalls.ocr === 0 && stub.verifyCalls === 0,
    String(v1.result).slice(0, 160))
  const p1 = await call('computer_popup', { action: 'list', pid: 42 })
  check('A6 off：computer_popup 拒绝且零 helper',
    p1.ok === false && /\[visual_enhance_disabled\]/.test(p1.result) && hookCalls.popup.length === 0,
    String(p1.result).slice(0, 120))
}

// ── B. OCR（auto）─────────────────────────────────────────────────
{
  const { call } = await fresh()
  ocrImpl = async () => ({
    ok: true,
    lines: [
      { text: 'Hello Save', x: 500, y: 10, w: 80, h: 12 },
      { text: 'secret-password-line', x: 20, y: 365, w: 120, h: 12 },
      { text: 'Visible hint', x: 20, y: 20, w: 70, h: 12 },
    ],
    width: 800, height: 600, source: 'winrt-ocr',
  })
  const r = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, ocr: true })
  check('B1 显式 ocr：返回行框，密码框重叠行被隐藏',
    r.ok === true && r.ocr?.status === 'ok' && r.ocr.lines.length === 2
      && r.ocr.lines.some((l) => l.text === 'Hello Save') && !r.ocr.lines.some((l) => /secret/.test(l.text))
      && r.ocr.redacted === 1 && /OCR/.test(r.result) && /已隐藏 1 行/.test(r.result),
    JSON.stringify(r.ocr))
  const issues = validateSchema(defOf('screen_observe').output.schema, r)
  check('B2 OCR 回执通过输出 schema', issues.length === 0, issues.join(' | '))

  // UIA 稀疏自动补 OCR；ocr:false 关闭
  stub.elements = [defaultElements()[0]]
  const auto = await call('screen_observe', { window_id: 7, mode: 'ax', force: true })
  check('B3 auto：UIA 稀疏(<5)自动补 OCR', auto.ok === true && auto.ocr?.status === 'ok', JSON.stringify(auto.ocr))
  const before = hookCalls.ocr
  const off = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, ocr: false })
  check('B4 ocr:false 关闭自动 OCR', off.ok === true && off.ocr === undefined && hookCalls.ocr === before)

  ocrImpl = async () => ({ ok: false, code: 'ocr_unavailable', error: 'no engine' })
  const un = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, ocr: true })
  check('B5 OCR 不可用 → observe 仍成功并明确不可用',
    un.ok === true && un.ocr?.status === 'unavailable' && un.ocr?.code === 'ocr_unavailable'
      && /OCR：不可用/.test(un.result), JSON.stringify(un.ocr))
}

// ── C. SoM 标注 ───────────────────────────────────────────────────
{
  const { call } = await fresh()
  const beforeElements = stub.elements.map((e) => e.element_token).join(',')
  const r = await call('screen_observe', { window_id: 7, mode: 'ax', force: true, annotate: true })
  check('C1 annotate 返回标注图+图例，元素编号/坐标不变',
    r.ok === true && Array.isArray(r.annotations) && r.annotations.length >= 5
      && r.annotations.some((a) => a.label === '0') && Boolean(r.image?.attachmentId)
      && /SoM 标注图例/.test(r.result) && /\[0\]/.test(r.result.split('SoM 标注图例')[1] || '')
      && stub.elements.map((e) => e.element_token).join(',') === beforeElements,
    JSON.stringify({ annotations: r.annotations?.slice(0, 2), hasImage: Boolean(r.image) }))
  const issues = validateSchema(defOf('screen_observe').output.schema, r)
  check('C2 标注回执通过输出 schema', issues.length === 0, issues.join(' | '))

  const noCap = await fresh({}, { imageCapable: false })
  const r2 = await noCap.call('screen_observe', { window_id: 7, mode: 'ax', force: true, annotate: true })
  check('C3 模型不支持 image → annotate 拒绝且零 helper',
    r2.ok === false && /\[model_image_unsupported\]/.test(r2.result) && hookCalls.pixel.length === 0,
    String(r2.result).slice(0, 120))

  const bad = await fresh()
  const snapBefore = runtimeMod.runtimeFor(bad.exec).snapshot
  const snapIdBefore = snapBefore?.snapshotId
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    if (req.op === 'annotate') return { ok: false, code: 'pixel_probe_unavailable', error: 'boom' }
    return { ok: true, width: 20, height: 20 }
  }
  const r3 = await bad.call('screen_observe', { window_id: 7, mode: 'ax', force: true, annotate: true })
  const snapAfter = runtimeMod.runtimeFor(bad.exec).snapshot
  check('C4 标注 helper 失败 → 明确失败且不建立新快照',
    r3.ok === false && /\[pixel_probe_unavailable\]/.test(r3.result)
      && Boolean(snapBefore)
      && snapAfter === snapBefore && !snapAfter?.consumedBy,
    JSON.stringify({ result: String(r3.result).slice(0, 120), before: snapIdBefore, after: snapAfter?.snapshotId, same: snapAfter === snapBefore, consumedBy: snapAfter?.consumedBy }))
}

// ── D. verify_region + pixelEffect 三态 ───────────────────────────
{
  const { call, obs } = await fresh()
  const ok = await call('computer_click', { element: 0, verify_region: '0,0,50,50', settle_ms: 0 })
  check('D1 verify_region 成功：changed + 调用顺序 capture→compare',
    ok.ok === true && ok.pixel_verification?.status === 'changed'
      && ok.pixel_verification?.changedPixels === 100 && ok.pixel_verification?.totalPixels === 2500
      && ok.pixel_verification?.bounds?.x === 1
      && hookCalls.pixel.join(',') === 'capture_before,compare_after'
      && stub.deliverCalls.length === 1,
    JSON.stringify({ pv: ok.pixel_verification, calls: hookCalls.pixel }))
  const issues = validateSchema(defOf('computer_click').output.schema, ok)
  check('D2 pixel_verification 通过输出 schema', issues.length === 0, issues.join(' | '))

  const issue = await call('computer_click', { element: 1, verify_region: { x: 10, y: 10, w: 40, h: 40 } })
  check('D3 verify_region 支持 {x,y,w,h} 对象', issue.ok === true && Boolean(issue.pixel_verification?.status))

  // 比较不可用不改动作成功语义
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    if (req.op === 'capture_before') return { ok: true, width: 50, height: 50 }
    return { ok: false, code: 'pixel_probe_unavailable', error: 'gone' }
  }
  const un = await call('computer_click', { element: 0, verify_region: '0,0,50,50' })
  check('D4 比较阶段不可用 → 动作仍成功，pixel_verification=unavailable',
    un.ok === true && un.pixel_verification?.status === 'unavailable' && /区域像素验证不可用/.test(un.result),
    JSON.stringify(un.pixel_verification))

  // 基线失败/越界 → 派发前失败关闭
  const f = await fresh()
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    return { ok: false, code: 'pixel_probe_unavailable', error: 'no capture' }
  }
  const failBase = await f.call('computer_click', { element: 0, verify_region: '0,0,50,50' })
  check('D5 基线捕获失败 → 不发送点击且失败关闭',
    failBase.ok === false && /\[pixel_probe_unavailable\]/.test(failBase.result) && stub.deliverCalls.length === 0,
    String(failBase.result).slice(0, 140))
  const before = hookCalls.pixel.length
  const outOfBounds = await f.call('computer_click', { element: 0, verify_region: '790,0,20,10' })
  check('D6 verify_region 越界 → 派发前拒绝（零 helper/零派发）',
    outOfBounds.ok === false && /verify_region|invalid_argument/.test(outOfBounds.result)
      && hookCalls.pixel.length === before && stub.deliverCalls.length === 0,
    String(outOfBounds.result).slice(0, 140))
  const badShape = await f.call('computer_click', { element: 0, verify_region: '1,2,3' })
  check('D7 verify_region 格式错误 → 派发前拒绝', badShape.ok === false && /verify_region/.test(badShape.result))

  // D9：verify_region 早退释放基线（XAML 加速键失败走 guidance 返回，仍须 discard）
  const early = await fresh()
  early.call // keep reference
  stub.throwDeliver = 'could not find a UIA AcceleratorKey'
  const earlyKey = await early.call('computer_key', { key: 'ctrl+a', verify_region: '0,0,50,50' })
  check('D9 verify_region 早退路径释放基线（discard_baseline，无泄漏）',
    earlyKey.ok === false && hookCalls.pixel.join(',') === 'capture_before,discard_baseline'
      && stub.deliverCalls.length === 0 && /UIA/.test(String(earlyKey.result)),
    JSON.stringify({ calls: hookCalls.pixel, result: String(earlyKey.result).slice(0, 120) }))

  // D10/D11：显式零阈值保留，逆序阈值拒绝
  const zero = evaluatePixelStats({ totalPixels: 1000, changedPixels: 1, maxDelta: 1 }, { channelTolerance: 0, changedAt: 0.01, noiseAt: 0 })
  check('D10 pixelEffect 显式零阈值保留（channelTolerance=0 / noiseAt=0）',
    zero.channelTolerance === 0 && zero.noiseAt === 0 && zero.changedAt === 0.01 && zero.status === 'undecidable',
    JSON.stringify({ channelTolerance: zero.channelTolerance, noiseAt: zero.noiseAt, changedAt: zero.changedAt, status: zero.status }))
  const invCfg = await fresh()
  const inverted = await invCfg.call('computer_verify', {
    window_id: 7, pid: 42,
    visual_expect: [{ type: 'region_changed', region: '0,0,10,10', changed_at: 0.001, noise_at: 0.5 }],
  })
  check('D11 逆序阈值被拒（noise_at > changed_at）',
    inverted.ok === false && /阈值无效/.test(String(inverted.result)), String(inverted.result).slice(0, 130))

  const changed = evaluatePixelStats({ totalPixels: 10000, changedPixels: 50 }, PIXEL_DEFAULTS)
  const undecidable = evaluatePixelStats({ totalPixels: 10000, changedPixels: 10 }, PIXEL_DEFAULTS)
  const unchanged = evaluatePixelStats({ totalPixels: 10000, changedPixels: 0 }, PIXEL_DEFAULTS)
  const tooFew = evaluatePixelStats({ totalPixels: 10, changedPixels: 10 }, PIXEL_DEFAULTS)
  check('D8 pixelEffect 三态边界',
    changed.status === 'changed' && undecidable.status === 'undecidable'
      && unchanged.status === 'unchanged' && tooFew.status === 'unavailable',
    JSON.stringify({ changed: changed.status, undecidable: undecidable.status, unchanged: unchanged.status, tooFew: tooFew.status }))
}

// ── E. visual_expect ──────────────────────────────────────────────
{
  const { call } = await fresh()
  ocrImpl = async () => ({ ok: true, lines: [{ text: 'Save As Dialog', x: 1, y: 1, w: 80, h: 12 }], width: 800, height: 600, source: 'winrt-ocr' })
  const ok = await call('computer_verify', { window_id: 7, visual_expect: [{ type: 'text_contains', text: 'save as' }] })
  check('E1 text_contains 满足（OCR；零 verify_state 驱动调用）',
    ok.ok === true && ok.status === 'satisfied' && ok.visual?.status === 'satisfied'
      && ok.results?.length === 0 && stub.verifyCalls === 0 && /视觉验证 satisfied/.test(ok.result),
    JSON.stringify({ ok: ok.ok, status: ok.status, visual: ok.visual, verifyCalls: stub.verifyCalls }))
  const issues = validateSchema(defOf('computer_verify').output.schema, ok)
  check('E2 visual_expect 回执通过输出 schema', issues.length === 0, issues.join(' | '))
  const miss = await call('computer_verify', { window_id: 7, visual_expect: [{ type: 'text_absent', text: 'save' }] })
  check('E3 text_absent 命中文本 → unsatisfied 且 ok:false',
    miss.ok === false && miss.status === 'unsatisfied' && miss.visual?.status === 'unsatisfied',
    JSON.stringify(miss.visual))

  const failOcr = await call('computer_verify', { window_id: 7, visual_expect: [{ type: 'text_contains', text: 'x' }] })
  ocrImpl = async () => ({ ok: false, code: 'ocr_unavailable', error: 'no engine' })
  const un = await call('computer_verify', { window_id: 7, visual_expect: [{ type: 'text_contains', text: 'x' }] })
  check('E4 OCR 不可用 → visual unavailable（fail-closed）',
    un.ok === false && un.status === 'unavailable' && un.visual?.status === 'unavailable', JSON.stringify(un.visual))

  // region_changed：基线 unknown → 未变 unsatisfied → 变化 satisfied
  const r = await fresh()
  let changedPixels = 0
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    if (req.op === 'capture_before') return { ok: true, width: 100, height: 100 }
    if (req.op === 'compare_after') return { ok: true, width: 100, height: 100, totalPixels: 10000, changedPixels, bounds: changedPixels ? { x: 5, y: 5, w: 20, h: 20 } : null, maxDelta: changedPixels ? 120 : 0 }
    return { ok: false, code: 'pixel_probe_unavailable', error: 'x' }
  }
  const base = await r.call('computer_verify', { window_id: 7, visual_expect: [{ type: 'region_changed', region: '10,10,100,100' }] })
  check('E5 region_changed 首次抓基线 → unknown(baseline_captured)',
    base.ok === false && base.status === 'unknown' && base.visual?.results?.[0]?.code === 'baseline_captured',
    JSON.stringify(base.visual))
  const same = await r.call('computer_verify', { window_id: 7, visual_expect: [{ type: 'region_changed', region: '10,10,100,100' }] })
  check('E6 region_changed 未变化 → unsatisfied', same.ok === false && same.status === 'unsatisfied', JSON.stringify(same.visual))
  changedPixels = 500
  const changed = await r.call('computer_verify', { window_id: 7, visual_expect: [{ type: 'region_changed', region: '10,10,100,100' }] })
  check('E7 region_changed 变化 → satisfied', changed.ok === true && changed.status === 'satisfied', JSON.stringify(changed.visual))

  // wait_for：第一次基线 unknown，第二次轮询比较命中
  const w = await fresh()
  let polls = 0
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    if (req.op === 'capture_before') return { ok: true, width: 100, height: 100 }
    if (req.op === 'compare_after') {
      polls++
      return { ok: true, width: 100, height: 100, totalPixels: 10000, changedPixels: 500, bounds: { x: 1, y: 1, w: 5, h: 5 }, maxDelta: 100 }
    }
    return { ok: false, code: 'pixel_probe_unavailable', error: 'x' }
  }
  const wf = await w.call('computer_wait_for', { window_id: 7, timeoutMs: 1500, pollMs: 250, visual_expect: [{ type: 'region_changed', region: '0,0,100,100' }] })
  check('E8 wait_for visual_expect 轮询收敛（基线后下一次满足）',
    wf.ok === true && wf.attempts === 2 && polls === 1 && wf.visual?.status === 'satisfied',
    JSON.stringify({ ok: wf.ok, attempts: wf.attempts, polls, visual: wf.visual }))

  const invalid = await w.call('computer_verify', { window_id: 7, visual_expect: [{ type: 'bogus' }] })
  check('E9 非法 visual_expect 拒绝', invalid.ok === false && /visual_expect/.test(invalid.result), String(invalid.result).slice(0, 110))
  const neither = await w.call('computer_verify', { window_id: 7 })
  check('E10 expect/visual_expect 至少一个', neither.ok === false && /expect/.test(neither.result), String(neither.result).slice(0, 110))
}

// ── E2. visual_expect 脱敏 / 截断 / region 基线生命周期 ─────────────
{
  const { call } = await fresh()
  ocrImpl = async () => ({
    ok: true,
    lines: [
      { text: 'Visible Save', x: 20, y: 20, w: 80, h: 12 },
      { text: 'DOC-SECRET', x: 20, y: 150, w: 100, h: 12 },
      { text: 'PWD-SECRET', x: 20, y: 370, w: 100, h: 12 },
    ],
    width: 800, height: 600, source: 'winrt-ocr',
  })
  const vis = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_contains', text: 'visible' }] })
  check('E11 脱敏后非敏感文本可匹配',
    vis.ok === true && vis.status === 'satisfied' && vis.visual?.results?.[0]?.redacted === 2,
    JSON.stringify(vis.visual))
  const red = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_contains', text: 'DOC-SECRET' }] })
  check('E12 脱敏文本不作为命中：未命中 + redacted → unknown(ocr_redacted)',
    red.ok === false && red.status === 'unknown' && red.visual?.results?.[0]?.status === 'unknown'
      && red.visual?.results?.[0]?.code === 'ocr_redacted',
    JSON.stringify(red.visual))
  const abs = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_absent', text: 'Anything' }] })
  check('E13 存在脱敏行时 text_absent 未命中不判 satisfied → unknown',
    abs.ok === false && abs.status === 'unknown' && abs.visual?.results?.[0]?.code === 'ocr_redacted',
    JSON.stringify(abs.visual))

  stub.elements = [{ element_index: 0, element_token: 'tok-doc', role: 'Document', label: 'Doc', value: 'body' }]
  const unredacted = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_contains', text: 'Visible' }] })
  check('E14 敏感元素无可用矩形 → redaction_unavailable（不匹配原始 OCR）',
    unredacted.ok === false && unredacted.status === 'unavailable' && unredacted.visual?.results?.[0]?.code === 'redaction_unavailable',
    JSON.stringify(unredacted.visual))

  stub.elements = defaultElements()
  ocrImpl = async () => ({
    ok: true,
    lines: [{ text: 'X'.repeat(250) + 'Needle', x: 20, y: 20, w: 80, h: 12 }],
    width: 800, height: 600, source: 'winrt-ocr',
  })
  const tr = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_contains', text: 'Needle' }] })
  check('E15 OCR 单行截断后未命中 → unknown(ocr_truncated) 且 truncated=true',
    tr.ok === false && tr.status === 'unknown' && tr.visual?.results?.[0]?.code === 'ocr_truncated'
      && tr.visual?.results?.[0]?.truncated === true,
    JSON.stringify(tr.visual))
  const trAbs = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: [{ type: 'text_absent', text: 'Needle' }] })
  check('E16 OCR 截断后 text_absent 不判 satisfied → unknown',
    trAbs.ok === false && trAbs.status === 'unknown' && trAbs.visual?.results?.[0]?.code === 'ocr_truncated',
    JSON.stringify(trAbs.visual))
}

{
  const { call } = await fresh()
  let mode = 'same'
  let calls = []
  pixelImpl = async (req) => {
    hookCalls.pixel.push(req.op)
    calls.push(req.op)
    if (req.op === 'capture_before') return { ok: true, width: 100, height: 100 }
    if (req.op === 'discard_baseline') return { ok: true, token: req.token, discarded: true }
    if (req.op === 'compare_after') {
      if (mode === 'no_baseline') { mode = 'same'; return { ok: false, code: 'no_baseline', error: 'lost' } }
      if (mode === 'changed') return { ok: true, width: 100, height: 100, totalPixels: 10000, changedPixels: 500, bounds: { x: 1, y: 1, w: 5, h: 5 }, maxDelta: 120 }
      return { ok: true, width: 100, height: 100, totalPixels: 10000, changedPixels: 0, bounds: null, maxDelta: 0 }
    }
    return { ok: false, code: 'pixel_probe_unavailable', error: 'x' }
  }
  const vcond = [{ type: 'region_changed', region: '10,10,100,100' }]
  const r1 = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: vcond })
  check('E17 region_changed 首次基线 unknown', r1.status === 'unknown' && r1.visual?.results?.[0]?.code === 'baseline_captured', JSON.stringify(r1.visual))
  mode = 'no_baseline'
  calls = []
  const r2 = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: vcond })
  check('E18 sidecar 丢基线（no_baseline）→ 清除旧条目并重抓 baseline',
    r2.status === 'unknown' && r2.visual?.results?.[0]?.code === 'baseline_captured'
      && calls.join(',') === 'compare_after,capture_before',
    JSON.stringify({ calls, visual: r2.visual }))
  calls = []
  const r3 = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: vcond })
  check('E19 重抓后可继续比较', r3.status === 'unsatisfied' && calls[0] === 'compare_after', JSON.stringify({ calls, visual: r3.visual }))
  await call('computer_stop', {})
  await call('computer_resume', {})
  calls = []
  const r4 = await call('computer_verify', { window_id: 7, pid: 42, visual_expect: vcond })
  check('E20 stop/resume 清理 region 基线并重抓', r4.status === 'unknown' && r4.visual?.results?.[0]?.code === 'baseline_captured'
    && calls.join(',') === 'capture_before', JSON.stringify({ calls, visual: r4.visual }))
}

// ── F. computer_popup 只读弹窗 ────────────────────────────────────
{
  const { call } = await fresh()
  const scans = []
  popupMod.__setPopupHooksForTests({
    scan: async (args) => {
      scans.push(args)
      if (args.includes('-Capture')) return { status: 'ok', value: { ok: true, hwnd: 70, width: 120, height: 80, pngBase64: PNG } }
      return {
        status: 'ok',
        value: {
          ok: true, pid: 42,
          windows: [
            { hwnd: 70, pid: 42, title: 'Confirm', className: '#32770', owner: 7, rect: { x: 1, y: 2, width: 100, height: 80 } },
            { hwnd: 71, pid: 42, title: 'Toast', className: 'Popup', owner: 7, rect: { x: 5, y: 6, width: 50, height: 20 } },
          ],
        },
      }
    },
    driverIds: async () => [70],
  })
  const list = await call('computer_popup', { action: 'list', pid: 42, exclude_window_id: 7 })
  check('F1 list 枚举弹窗并区分 actionable（不直接操作）',
    list.ok === true && list.popup?.status === 'ok' && list.popup?.count === 2
      && list.popup.windows[0].actionable === true && list.popup.windows[0].window_id === 70
      && list.popup.windows[1].actionable === false && list.popup.windows[1].window_id === null
      && /screen_observe\(window_id=70\)/.test(list.result) && /actionable=false/.test(list.result)
      && scans[0].join(' ') === '-TargetPid 42 -ExcludeHwnd 7',
    JSON.stringify({ popup: list.popup, scans }))
  const issues = validateSchema(defOf('computer_popup').output.schema, list)
  check('F2 list 回执通过输出 schema', issues.length === 0, issues.join(' | '))

  ocrImpl = async () => ({ ok: true, lines: [{ text: 'Are you sure?', x: 2, y: 2, w: 60, h: 12 }], width: 120, height: 80, source: 'winrt-ocr' })
  scans.length = 0
  const cap = await call('computer_popup', { action: 'capture', hwnd: 70, ocr: true })
  check('F3 capture 同 pid 校验 + 仅返回 OCR 摘要（不回显原始行）',
    cap.ok === true && cap.popup?.actionable === true && cap.popup?.width === 120 && cap.popup?.pid === 42
      && Boolean(cap.image?.attachmentId) && cap.ocr?.status === 'ok' && cap.ocr?.lineCount === 1
      && cap.ocr?.truncated === false && cap.ocr?.lines === undefined
      && !/Are you sure/.test(String(cap.result)) && /OCR 摘要：1 行/.test(String(cap.result))
      && scans[0]?.join(' ') === '-TargetPid 42 -Hwnd 70 -Capture',
    JSON.stringify({ popup: cap.popup, ocr: cap.ocr, scans, hasImage: Boolean(cap.image) }))
  const issues2 = validateSchema(defOf('computer_popup').output.schema, cap)
  check('F4 capture 回执通过输出 schema', issues2.length === 0, issues2.join(' | '))
  const ocrBefore = hookCalls.ocr
  popupMod.__setPopupHooksForTests({
    scan: async () => ({ status: 'ok', value: { ok: false, code: 'hwnd_not_target', error: 'hwnd does not belong to TargetPid' } }),
    driverIds: async () => [],
  })
  const wrongTarget = await call('computer_popup', { action: 'capture', hwnd: 71, pid: 43, ocr: true })
  check('F7 capture 跨 pid/非可见目标被 helper 拒绝：无 OCR/无附件',
    wrongTarget.ok === false && /\[popup_capture_unavailable\]/.test(String(wrongTarget.result))
      && /hwnd_not_target/.test(String(wrongTarget.result)) && wrongTarget.image === undefined
      && wrongTarget.popup?.status === 'unavailable' && hookCalls.ocr === ocrBefore,
    JSON.stringify({ result: String(wrongTarget.result).slice(0, 120), ocrCalls: hookCalls.ocr }))
  const badPid = await call('computer_popup', { action: 'capture', hwnd: 70, pid: 0 })
  check('F8 capture 缺有效 pid 时拒绝（或需显式 pid）',
    badPid.ok === false && /pid/.test(String(badPid.result)), String(badPid.result).slice(0, 120))

  popupMod.__setPopupHooksForTests({
    scan: async () => ({ status: 'error', code: 'exit', error: 'boom' }),
    driverIds: async () => [],
  })
  const un = await call('computer_popup', { action: 'list', pid: 42 })
  check('F5 弹窗扫描失败 → 明确 unavailable',
    un.ok === false && /\[popup_scan_unavailable\]/.test(un.result) && un.popup?.status === 'unavailable',
    String(un.result).slice(0, 120))
  const inheritScans = []
  popupMod.__setPopupHooksForTests({
    scan: async (args) => {
      inheritScans.push(args)
      return { status: 'ok', value: { ok: true, pid: 42, windows: [] } }
    },
    driverIds: async () => [],
  })
  const noPid = await call('computer_popup', { action: 'list' })
  // 当前仍有快照 pid=42/window=7，因此无 pid 参数会沿用快照 pid 与排除窗口
  check('F6 省略 pid 时沿用当前快照 pid 与窗口',
    noPid.ok === true && noPid.popup?.status === 'ok' && noPid.popup?.pid === 42
      && inheritScans[0]?.join(' ') === '-TargetPid 42 -ExcludeHwnd 7',
    JSON.stringify({ result: String(noPid.result).slice(0, 120), scans: inheritScans }))
}

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (!state.failures) cleanupWork(work)
process.exit(state.failures ? 1 : 0)
