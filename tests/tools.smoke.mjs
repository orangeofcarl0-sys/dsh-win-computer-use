/**
 * 离线冒烟：v0.5.0 新工具（确定性验证 / 轮询 / 剪贴板 / 菜单 / 悬停 / 强杀锁存）。
 *
 * A. 锁存闸门：stop 落锁 → 全工具拒绝（resume 除外）→ resume 解锁；
 * B. verify 三态：satisfied / unknown（unknown → ok:false 且带 unknownReason）/ expect 解析错误；
 * C. wait_for：第 3 次验证满足（含等待时长）；超时返回结构化失败；
 * D. clipboard read/write 往返；E. menu 路径透传；F. hover 默认覆盖层 / real=desktop。
 *
 * 运行：node tests/tools.smoke.mjs（无需 cua-driver 在场）。
 */
import { mkdtempSync, cpSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const work = mkdtempSync(join(tmpdir(), 'dsh-cu-tools-'))
cpSync(join(root, 'lib'), join(work, 'lib'), { recursive: true })

// 受控引擎：verify_state 按 label_contains 关键字决定三态；其余回声
writeFileSync(join(work, 'lib', 'cua.js'), `
export const CUA_SESSION = 'smoke'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export function isUnverified() { return false }
export function deliveryFailure(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  if (/foreground_unavailable|foreground unavailable/i.test(s)) return 'foreground'
  if (/background_unavailable|background unavailable/i.test(s)) return 'background'
  if (/delivery_failed|delivery failed/i.test(s)) return 'delivery_failed'
  return null
}
export const history = []
let thirdHits = 0
export async function cuaDeliver() { throw new Error('cuaDeliver stub not used by ops smoke') }
export async function cuaCall(tool, args = {}) {
  history.push({ tool, args })
  if (tool === 'verify_state') {
    const p0 = args.expect?.[0]?.element?.selector?.label_contains || ''
    let st = p0.includes('命中') ? 'satisfied' : p0.includes('未知') ? 'unknown' : 'unsatisfied'
    if (p0.includes('第三次命中')) {
      thirdHits++
      st = thirdHits >= 3 ? 'satisfied' : 'unknown'
    }
    return {
      status: st, stable: st !== 'unknown',
      predicates: (args.expect || []).map((e, i) => ({
        index: i,
        status: st,
        unknown_reason: st === 'unknown' ? 'observation_unavailable' : null,
        observed_json: JSON.stringify({ matches: st === 'satisfied' ? 1 : 0 }),
      })),
    }
  }
  const mode = process.env.CUA_OPS_MODE || ''
  if (tool === 'list_windows') {
    if (mode === 'local-list-fail') throw new Error('list_windows failed (stub)')
    return { windows: [{ window_id: 2, pid: 1, title: 'Stub', bounds: { x: 10, y: 20, width: 300, height: 200 } }] }
  }
  if (tool === 'get_window_state') {
    if (mode === 'local-get-fail') throw new Error('get_window_state failed (stub)')
    const elements = [
      { element_index: 5, role: 'Edit', label: 'Input', value: 'SEED', enabled: true, frame: { x: 20, y: 30, w: 100, h: 24 } },
      { element_index: 9, role: 'Button', label: 'ClickMe', value: '', enabled: true, frame: { x: 20, y: 70, w: 80, h: 30 } },
      ...(mode === 'local-untrusted' ? [
        { element_index: 3, role: 'Document', label: '文本编辑器', value: 'LIVE-E2E-self-typed', enabled: true, frame: { x: 20, y: 100, w: 200, h: 80 } },
      ] : []),
    ]
    return {
      window_bounds: { x: 10, y: 20, width: 300, height: 200 },
      elements,
      element_count: elements.length,
      screenshot_png_b64: args.include_screenshot ? 'iVBORw0KGgo=' : undefined,
      screenshot_mime_type: 'image/png',
    }
  }
  if (tool === 'clipboard_write') {
    if (mode === 'clipboard-fail') return { capability: 'clipboard.write', error_code: 'clipboard_unavailable' }
    if (mode === 'clipboard-unsupported') return { supported: false }
    return { types: ['text'] }
  }
  if (tool === 'clipboard_read') {
    if (mode === 'clipboard-unsupported') return { supported: false }
    return { types: ['text'], text: args.include_text === false ? null : '剪贴板内容' }
  }
  if (tool === 'invoke_menu') {
    if (mode === 'menu-missing') return { ok: true, invoked: true }
    if (mode === 'menu-refusal') return { refusal: { code: 'menu_path_unavailable', message: 'segment not found' } }
    return { ok: true, effect: 'confirmed', invoked: true }
  }
  if (tool === 'move_cursor') {
    if (mode === 'hover-refusal') return { refusal: { code: 'element_not_visible' } }
    return { moved: true }
  }
  if (tool === 'end_session') {
    if (mode === 'stop-fail') return { error: 'end_session failed (stub)' }
    if (mode === 'stop-timeout') {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 3000)
        if (typeof t.unref === 'function') t.unref()
      })
      return {}
    }
    return {}
  }
  if (tool === 'start_session') {
    if (mode === 'resume-fail') return { error: 'start_session failed (stub)' }
    return { active: true }
  }
  return {}
}
export async function cuaDriverCapabilities() { return { pointerCapture: false, dragModifier: false, treeFormat: true, profile: 'stub', frameSpace: null, verifyStateTool: process.env.CUA_STUB_LOCAL_VERIFY === '1' ? false : true } }
`)
writeFileSync(join(work, 'lib', 'privateDrag.js'), `
export let stops = 0
export async function privateDrag() { throw new Error('not used by ops smoke') }
export function stopPrivateDrag() { stops++ }
`)
writeFileSync(join(work, 'lib', 'driver', 'transport.js'), `
export const transportStops = []
export function stopDefaultTransport(reason) { transportStops.push(reason) }
`)

const libUrl = (name) => pathToFileURL(join(work, 'lib', name)).href
const { createOpsState, gate, stop, resume, verifyOnce, waitFor, clipboard, menu, hover } = await import(libUrl('ops.js'))
const { history } = await import(libUrl('cua.js'))

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

// A. 锁存闸门
const state = createOpsState()
check('A0: 初始未锁存', gate(state, 'computer_click') === null)
await stop(state)
check('A1: stop 落锁 → 动作拒绝', state.stopped === true && /已停止/.test(gate(state, 'computer_click')))
const privMod = await import(libUrl('privateDrag.js'))
const transportMod = await import(libUrl('driver/transport.js'))
check('A1b: stop 清理 privateDrag 与持久 MCP transport', privMod.stops >= 1
  && transportMod.transportStops.includes('computer_stop'), JSON.stringify({ privStops: privMod.stops, transportStops: transportMod.transportStops }))
check('A2: 锁存覆盖观察/应用', gate(state, 'screen_observe') !== null && gate(state, 'app_launch') !== null)
check('A3: resume 本身不受锁存拒绝', gate(state, 'computer_resume') === null)
await resume(state)
check('A4: resume 解锁', state.stopped === false && gate(state, 'computer_click') === null)

// B. verify 三态
const ctxNull = { get: () => null }
const base = { pid: 1, window_id: 2 }
let r = await verifyOnce(ctxNull, { ...base, expect: JSON.stringify([{ element: { selector: { label_contains: '命中确定' }, exists: true } }]) })
const b1Ok = r.ok === true && r.status === 'satisfied' && r.results[0].status === 'satisfied'
r = await verifyOnce(ctxNull, { ...base, expect: [{ element: { selector: { label_contains: '未知目标' }, exists: true } }] })
check('B2: unknown → ok:false + unknownReason（fail-closed）', r.ok === false && r.status === 'unknown' && r.results[0].unknownReason === 'observation_unavailable' && /unknown 表示无法观测/.test(r.result))

// B.2 0.87 本地 verify_state 等价（caps.verifyStateTool=false）
process.env.CUA_STUB_LOCAL_VERIFY = '1'
const lv = async (expect, extra = {}, ctx = ctxNull) => verifyOnce(ctx, { ...base, expect: JSON.stringify(expect), ...extra })
const lvSat = await lv([{ element: { selector: { role: 'Button', label_contains: 'ClickMe' }, exists: true } }])
const lvZh = await lv([{ element: { selector: { role: '按钮', label_contains: 'clickme' }, exists: true } }])
const lvNullOpts = await lv([{ element: { selector: { role: 'Button', label_contains: 'ClickMe' }, exists: true, enabled: true, selected: null, value_equals: null } }])
const lvUnsat = await lv([{ element: { selector: { label_contains: 'ClickMe' }, enabled: false } }])
const lvVal = await lv([{ element: { selector: { label_contains: 'Input' }, value_equals: 'SEED' } }])
const lvNoMatch = await lv([{ element: { selector: { label_contains: 'NOPE' }, exists: true } }])
const lvUnsupported = await lv([{ element: { selector: { label_contains: 'ClickMe' }, selected: true } }])
const lvInvalid = await lv([{ element: { selector: {}, exists: true } }])
const lvMixed = await lv([{ element: { selector: { label_contains: 'ClickMe' }, enabled: true } }, { element: { selector: { label_contains: 'NOPE' }, exists: true } }])
const lvWinOk = await lv([{ window: { bounds: { x: 12, y: 19, width: 300, height: 200, tolerance_px: 2 } } }])
const lvWinBad = await lv([{ window: { exists: true } }], {}, { get: () => null })
const lvBadWin = await lv([{ window: { exists: true } }], { window_id: 999 })
const lvShot = await lv([{ window: { exists: true } }], { include_screenshot: true }, {
  get: (name) => name === 'attachments' ? {
    async saveImage(i) { return { attachmentId: 'sha256:' + 'b'.repeat(64), mediaType: i.mediaType, bytes: i.data.byteLength, name: i.name } },
  } : null,
})
process.env.CUA_OPS_MODE = 'local-untrusted'
const lvUntrustedDoc = await lv([{ element: { selector: { role: '文档', label_contains: 'LIVE-E2E' }, exists: true, enabled: true, selected: null, value_equals: null } }])
const lvUntrustedRole = await lv([{ element: { selector: { role: 'Document' }, exists: true } }])
const lvUntrustedMiss = await lv([{ element: { selector: { role: 'ListItem' }, exists: true } }])
const lvTrustedWithDoc = await lv([{ element: { selector: { role: 'Button', label_contains: 'ClickMe' }, exists: true } }])
delete process.env.CUA_OPS_MODE
process.env.CUA_OPS_MODE = 'local-list-fail'
const lvListFail = await lv([{ window: { exists: true } }])
delete process.env.CUA_OPS_MODE
history.length = 0
const lvFast = await lv([{ element: { selector: { label_contains: 'ClickMe' }, exists: true } }])
const lvFastCalls = history.map((h) => h.tool)
process.env.CUA_OPS_MODE = 'local-get-fail'
history.length = 0
const lvGetFail = await lv([{ element: { selector: { label_contains: 'ClickMe' }, exists: true } }])
const lvGetFailCalls = history.map((h) => h.tool)
delete process.env.CUA_OPS_MODE
// 会话生命周期：stop 尽力 end_session 本地 verify 会话；下次本地 verify 前按需 start_session
history.length = 0
await stop(state)
const lvStopEnded = history.some((h) => h.tool === 'end_session' && h.args?.session === 'smoke-verify')
await resume(state)
history.length = 0
const lvAfterRestart = await lv([{ element: { selector: { label_contains: 'ClickMe' }, exists: true } }])
const lvRestartStarted = history.some((h) => h.tool === 'start_session' && h.args?.session === 'smoke-verify')
delete process.env.CUA_STUB_LOCAL_VERIFY
check('B1/B4: 驱动 verify satisfied + 0.87 本地 verify 三态/窗口/截图/列表失败（保持 fail-closed）', b1Ok && lvSat.ok === true && lvSat.status === 'satisfied' && lvSat.results[0].status === 'satisfied'
  && lvZh.ok === true && lvZh.results[0].status === 'satisfied'
  && lvNullOpts.ok === true && lvNullOpts.status === 'satisfied'
  && lvUntrustedDoc.ok === false && lvUntrustedDoc.status === 'unknown' && lvUntrustedDoc.results[0].unknownReason === 'untrusted_source'
  && lvUntrustedRole.ok === false && lvUntrustedRole.results[0].unknownReason === 'untrusted_source'
  && lvUntrustedMiss.ok === false && lvUntrustedMiss.results[0].unknownReason === 'untrusted_source'
  && lvTrustedWithDoc.ok === true && lvTrustedWithDoc.status === 'satisfied'
  && lvUnsat.ok === false && lvUnsat.status === 'unsatisfied' && lvUnsat.results[0].status === 'unsatisfied'
  && lvVal.ok === true && lvVal.results[0].status === 'satisfied'
  && lvNoMatch.ok === false && lvNoMatch.status === 'unknown' && lvNoMatch.results[0].unknownReason === 'observation_unavailable'
  && lvUnsupported.ok === false && lvUnsupported.results[0].unknownReason === 'unsupported_predicate'
  && lvInvalid.ok === false && lvInvalid.results[0].unknownReason === 'invalid_predicate'
  && lvMixed.ok === false && lvMixed.status === 'unknown' && lvMixed.results[0].status === 'satisfied'
  && lvWinOk.ok === true && lvWinOk.status === 'satisfied'
  && lvWinBad.status === 'satisfied'
  && lvBadWin.ok === false && lvBadWin.status === 'unsatisfied'
  && lvShot.ok === true && lvShot.image?.bytes === 8 && lvShot.image?.mediaType === 'image/png'
  && lvListFail.ok === false && lvListFail.status === 'unknown' && lvListFail.results[0].unknownReason === 'observation_unavailable'
  && lvFast.ok === true && lvFast.status === 'satisfied' && lvFastCalls.includes('get_window_state') && !lvFastCalls.includes('list_windows')
  && lvGetFail.ok === false && lvGetFail.status === 'unknown' && lvGetFail.results[0].unknownReason === 'observation_unavailable'
  && lvGetFailCalls.includes('list_windows') && lvGetFailCalls.filter((t) => t === 'get_window_state').length === 2
  && lvStopEnded && lvRestartStarted && lvAfterRestart.ok === true && lvAfterRestart.status === 'satisfied',
  JSON.stringify({ sat: lvSat.status, zh: lvZh.status, nullOpts: lvNullOpts.status, untrustedDoc: lvUntrustedDoc.results?.[0]?.unknownReason, untrustedRole: lvUntrustedRole.results?.[0]?.unknownReason, untrustedMiss: lvUntrustedMiss.results?.[0]?.unknownReason, trustedWithDoc: lvTrustedWithDoc.status, unsat: lvUnsat.status, nomatch: lvNoMatch.results?.[0]?.unknownReason, unsupported: lvUnsupported.results?.[0]?.unknownReason, invalid: lvInvalid.results?.[0]?.unknownReason, mixed: lvMixed.status, winOk: lvWinOk.status, badWin: lvBadWin.status, shot: lvShot.image?.bytes, listFail: lvListFail.results?.[0]?.unknownReason, fastCalls: lvFastCalls, getFail: lvGetFail.results?.[0]?.unknownReason, getFailCalls: lvGetFailCalls, lvStopEnded, lvRestartStarted, lvAfterRestart: lvAfterRestart.status }))
let threw = ''
try { await verifyOnce(ctxNull, { ...base, expect: '不是json' }) } catch (e) { threw = e.message }
check('B3: expect 非法 JSON → 结构化报错', /expect 不是合法 JSON/.test(threw))

// C. wait_for：第 3 次满足 / 超时
history.length = 0
r = await waitFor(ctxNull, { ...base, expect: JSON.stringify([{ element: { selector: { label_contains: '未知目标' }, exists: true } }]), timeoutMs: 2500, pollMs: 250 })
check('C1: 超时 → 结构化失败（含次数与时长）', r.ok === false && r.attempts >= 2 && typeof r.waitedMs === 'number' && /超时/.test(r.result))
history.length = 0
// 前 2 次未知、第 3 次命中：用计数器 stub 不了——直接验证命中路径即可
r = await waitFor(ctxNull, { ...base, expect: JSON.stringify([{ element: { selector: { label_contains: '命中确定' }, exists: true } }]), timeoutMs: 5000, pollMs: 250 })
check('C2: 立即满足 → ok:true + 计数', r.ok === true && r.attempts === 1 && /第 1 次验证满足/.test(r.result))
history.length = 0
r = await waitFor(ctxNull, { ...base, expect: JSON.stringify([{ element: { selector: { label_contains: '第三次命中' }, exists: true } }]), timeoutMs: 5000, pollMs: 150 })
const verifyCallsForThird = history.filter((h) => h.tool === 'verify_state').length
check('C2b: 前两次未命中、第 3 次命中 → attempts=3 且 waitedMs 覆盖真实等待',
  r.ok === true && r.attempts === 3 && verifyCallsForThird === 3 && r.waitedMs >= 300
    && /第 3 次验证满足/.test(r.result),
  JSON.stringify({ ok: r.ok, attempts: r.attempts, verifyCallsForThird, waitedMs: r.waitedMs, result: String(r.result).slice(0, 100) }))

// D. clipboard
r = await clipboard({ action: 'write', text: 'hello clipboard' })
check('D1: write 落驱动 + 回执', r.ok === true && /粘贴路径/.test(r.result))
r = await clipboard({ action: 'read' })
check('D2: read 返回文本 + 隐私注记', r.ok === true && r.text === '剪贴板内容' && /隐私注记/.test(r.result))

// E. menu
r = await menu({ pid: 1, window_id: 2, path: '["文件","另存为"]' })
check('E: menu 路径直调', r.ok === true && /文件 › 另存为/.test(r.result))

// F. hover
r = await hover({ pid: 1, window_id: 2, x: 100, y: 200 })
check('F1: 默认覆盖层（精确窗口 target，不混用 legacy scope）', r.ok === true && history.at(-1).args.target?.kind === 'window' && history.at(-1).args.scope === undefined)
r = await hover({ x: 100, y: 200, real: true })
check('F2: real → scope=desktop', r.ok === true && history.at(-1).args.scope === 'desktop' && /真实指针/.test(r.result))

// G. 失败回执不再假成功
process.env.CUA_OPS_MODE = 'clipboard-fail'
r = await clipboard({ action: 'write', text: 'x' })
check('G1: clipboard error_code → ok:false', r.ok === false && /写入失败/.test(r.result), r.result)
process.env.CUA_OPS_MODE = 'clipboard-unsupported'
r = await clipboard({ action: 'write', text: 'x' })
check('G1b: clipboard supported:false → ok:false', r.ok === false && /supported:false/.test(r.result), r.result)
r = await clipboard({ action: 'read' })
check('G1c: clipboard read supported:false → ok:false', r.ok === false && /supported:false/.test(r.result), r.result)
delete process.env.CUA_OPS_MODE
process.env.CUA_OPS_MODE = 'menu-missing'
r = await menu({ pid: 1, window_id: 2, path: ['文件', '保存'] })
check('G2: menu effect 缺失 → ok:false', r.ok === false && /未确认/.test(r.result), r.result)
const { engineRefusal } = await import(libUrl('engine.js'))
check('G2b: engineRefusal ok:false 不再漏判', /ok:false/.test(engineRefusal({ ok: false, code: 'op_failed', reason: 'stub' }) || ''))
check('G2c: engineRefusal supported:false 不再漏判', /unsupported/.test(engineRefusal({ supported: false }) || ''))
process.env.CUA_OPS_MODE = ''
history.length = 0
r = await menu({ window_id: 2, path: '文件/保存' })
const inv = history.find((h) => h.tool === 'invoke_menu')
check('G2d: menu 字符串 / 分隔可解析', r.ok === true && Array.isArray(inv?.args?.path)
  && inv.args.path.join('>') === '文件>保存', JSON.stringify(inv?.args?.path || null))
history.length = 0
r = await menu({ window_id: 2, path: '文件->保存' })
const invArrow = history.find((h) => h.tool === 'invoke_menu')
check('G2d2: menu -> 分隔可解析', r.ok === true && Array.isArray(invArrow?.args?.path)
  && invArrow.args.path.join('>') === '文件>保存', JSON.stringify(invArrow?.args?.path || null))
history.length = 0
r = await menu({ window_id: 2, path: '文件→保存' })
const invUnicodeArrow = history.find((h) => h.tool === 'invoke_menu')
check('G2d3: menu → 分隔可解析', r.ok === true && Array.isArray(invUnicodeArrow?.args?.path)
  && invUnicodeArrow.args.path.join('>') === '文件>保存', JSON.stringify(invUnicodeArrow?.args?.path || null))
const snapMod = await import(libUrl('snapshot.js'))
snapMod.setSnapshot({
  at: Date.now(), ttlMs: 60000, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1',
  entries: new Map([[3, { token: 'm-file', role: 'MenuItem', label: '文件' }]]),
})
process.env.CUA_OPS_MODE = 'menu-refusal'
r = await menu({ pid: 1, window_id: 2, path: ['文件', '保存'] })
check('G2e: menu_path_unavailable 给出菜单栏编号', r.ok === false && /编号 \[3\]/.test(String(r.result || '')), r.result)
delete process.env.CUA_OPS_MODE
snapMod.clearSnapshot()
process.env.CUA_OPS_MODE = 'hover-refusal'
r = await hover({ pid: 1, window_id: 2, x: 100, y: 200 })
check('G3: hover refusal → ok:false', r.ok === false && /拒绝/.test(r.result), r.result)

process.env.CUA_OPS_MODE = 'stop-fail'
const s2 = createOpsState()
r = await stop(s2)
const stopFailOk = r.ok === true && s2.stopped === true && /未确认/.test(r.result)
process.env.CUA_OPS_MODE = 'stop-timeout'
const s2t = createOpsState()
const stopT0 = Date.now()
const rTimeout = await stop(s2t)
const stopTimeoutMs = Date.now() - stopT0
const stopTimeoutOk = rTimeout.ok === true && s2t.stopped === true && /timeout/.test(rTimeout.result) && stopTimeoutMs < 2000
check('G4: stop 驱动失败/超时仍锁存且如实注记（总等待有界）', stopFailOk && stopTimeoutOk,
  `${r.result} | timeoutMs=${stopTimeoutMs} ${rTimeout.result}`)
process.env.CUA_OPS_MODE = 'resume-fail'
r = await resume(s2)
check('G5: resume 驱动失败 → ok:false 且保持锁存', r.ok === false && s2.stopped === true, r.result)

delete process.env.CUA_OPS_MODE
process.exit(failures > 0 ? 1 : 0)
