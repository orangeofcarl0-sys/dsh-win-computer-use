/**
 * UIA 语义模式投递测试（uiaPatterns: off|auto）。
 *
 * 覆盖：
 *  - 纯规划：角色映射、左键单次无修饰/非前台/非密码/需矩形；
 *  - 真实 cuaDeliver 链（注入 fake transport + fake pattern runner）：
 *    驱动 L1 background_unavailable → 语义模式接管（confirmed/unverified/未知），
 *    安全不适用（pattern_missing）→ 继续原 L2 前台重试；off 默认零调用；
 *  - 已知失败/超时不自动前台、不重复派发；
 *  - 指标计数与 lifecycle stop 调用。
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeWorkCopy, loadPlugin, makeCtx, makeChecks, cleanupWork } from './lib/harness.mjs'

const work = makeWorkCopy('uia-patterns')
const cua = await import(pathToFileURL(join(work, 'lib', 'cua.js')).href)
const uia = await import(pathToFileURL(join(work, 'lib', 'uiaPatterns.js')).href)
const rs = await import(pathToFileURL(join(work, 'lib', 'runtimeState.js')).href)
const { ACTION_META } = await import(pathToFileURL(join(work, 'lib', 'actionMeta.js')).href)
const plugin = await loadPlugin(work)
const mod = await import(pathToFileURL(join(work, 'index.js')).href)
const { check, state } = makeChecks()

const WINDOW = {
  window_id: 7, pid: 42, title: 'Form', app_name: 'fixture.exe',
  bounds: { x: 100, y: 100, width: 800, height: 600 }, z_index: 5, is_on_screen: true,
}
const ELEMENTS = [
  { element_index: 0, element_token: 'tok-0', role: 'CheckBox', label: 'Accept', frame: { x: 120, y: 150, w: 24, h: 24 }, enabled: true },
  { element_index: 1, element_token: 'tok-1', role: 'Button', label: 'OK', frame: { x: 200, y: 150, w: 80, h: 28 }, enabled: true },
  { element_index: 2, element_token: 'tok-2', role: 'Edit', label: 'Note', value: 'x', frame: { x: 120, y: 200, w: 200, h: 28 }, enabled: true },
  { element_index: 3, element_token: 'tok-3', role: 'Edit', label: 'Password', value: 'secret', is_password: true, frame: { x: 120, y: 240, w: 200, h: 28 }, enabled: true },
]

// ── 纯规划函数 ───────────────────────────────────────────────────────
{
  const rect = { x: 120, y: 150, w: 24, h: 24 }
  check('UP1 CheckBox→Toggle', uia.planClickPattern({ role: 'CheckBox', rect })?.action === 'toggle'
    && uia.planClickPattern({ role: 'CheckBox', rect })?.pattern === 'Toggle')
  check('UP2 Button→Invoke / Radio→SelectionItem / ComboBox→ExpandCollapse',
    uia.planClickPattern({ role: 'Button', rect })?.pattern === 'Invoke'
      && uia.planClickPattern({ role: 'RadioButton', rect })?.action === 'select'
      && uia.planClickPattern({ role: 'ComboBox', rect })?.action === 'toggleExpand')
  check('UP3 非单次左键/修饰键/前台/按住/密码/无矩形/未知角色 → 不接管',
    uia.planClickPattern({ role: 'CheckBox', rect }, { tool: 'double_click' }) === null
      && uia.planClickPattern({ role: 'CheckBox', rect }, { button: 'right' }) === null
      && uia.planClickPattern({ role: 'CheckBox', rect }, { count: 2 }) === null
      && uia.planClickPattern({ role: 'CheckBox', rect }, { hasModifier: true }) === null
      && uia.planClickPattern({ role: 'CheckBox', rect }, { foreground: true }) === null
      && uia.planClickPattern({ role: 'CheckBox', rect }, { holdMs: 100 }) === null
      && uia.planClickPattern({ role: 'Edit', label: 'Password', is_password: true, rect }) === null
      && uia.planClickPattern({ role: 'CheckBox' }) === null
      && uia.planClickPattern({ role: 'Edit', rect }) === null)
}

// ── 真实 cuaDeliver/actions 链（fake transport + fake runner） ───────
let clickCalls = []
let patternCalls = []
let patternResult = null
const transport = {
  async runOnce(argv) {
    if (argv?.[0] === '--version') return { code: 0, stdout: 'cua-driver 0.87.0\n', stderr: '' }
    if (argv?.[0] === 'status') return { code: 0, stdout: 'contract: 0.8.0\nSDK: 0.8.0', stderr: '' }
    return { code: 1, stdout: '', stderr: '' }
  },
  async rawCall(tool, args = {}) {
    if (tool === 'click') {
      clickCalls.push({ args: { ...args } })
      if (args.delivery_mode === 'foreground') {
        return { ok: true, effect: 'confirmed', delivery: { mode: 'foreground' } }
      }
      return { ok: false, effect: 'refused', code: 'background_unavailable', reason: 'background unavailable', delivered: false }
    }
    if (tool === 'list_windows') return { windows: [{ ...WINDOW, bounds: { ...WINDOW.bounds } }] }
    if (tool === 'get_window_state') {
      return {
        window: { ...WINDOW, bounds: { ...WINDOW.bounds } },
        window_id: 7, pid: 42, window_title: 'Form', app_name: 'fixture.exe',
        window_bounds: { ...WINDOW.bounds },
        elements: ELEMENTS.map((e) => ({ ...e, frame: { ...e.frame } })),
        element_count: ELEMENTS.length, total_element_count: ELEMENTS.length,
        snapshot_id: 'uia-snap', screenshot_width: 800, screenshot_height: 600,
      }
    }
    if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, post_message: true }
    if (tool === 'start_session' || tool === 'set_agent_cursor_theme') return { ok: true }
    return { ok: true, effect: 'confirmed', delivery: { mode: 'background' } }
  },
}
cua.__setTransportForTests(transport)
uia.__setUiaPatternRunnerForTests(async (req, opts) => {
  patternCalls.push({ req: { ...req }, opts: { ...opts } })
  return typeof patternResult === 'function' ? patternResult(req) : patternResult
})

const defOf = (name) => mod.toolDefinitions().find((d) => d.name === name)

async function runClick({ cfg = {}, element = 0, runner = null } = {}) {
  clickCalls = []
  patternCalls = []
  if (runner !== null) patternResult = runner
  const { ctx, exec } = makeCtx({ agent: { id: 'uia-pattern-agent' } })
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'auto', cursorMotion: 'off',
    actionGuard: 'off', visualEnhance: 'off', batchMode: 'off', imageDedup: 'off',
    hostWindowGuard: 'off', supersession: 'note', verifyAfterAction: 'off',
    uiaPatterns: 'off', ...cfg,
  })
  const obs = await defOf('screen_observe').execute({ window_id: 7, mode: 'ax', force: true }, exec)
  const res = await defOf('computer_click').execute({ element, snapshot_id: obs.snapshotId }, exec)
  return { obs, res, meta: res?.[ACTION_META] || {}, metrics: JSON.parse(JSON.stringify(rs.runtimeFor(exec).fastMetrics)) }
}

{
  patternResult = { ok: true, dispatched: true, pattern: 'Toggle', action: 'toggle', effect: 'confirmed', confirmed: true, stateBefore: 'Off', stateAfter: 'On' }
  const { res, meta, metrics } = await runClick({ cfg: { uiaPatterns: 'auto' } })
  check('UP4 auto + background_unavailable → Toggle 语义接管并状态确认；不派发前台', res.ok === true
    && meta.effect === 'confirmed' && meta.delivery === 'uia-pattern' && meta.dispatchStatus === 'accepted'
    && /语义模式 · 已确认/.test(res.result)
    && /UIA 语义模式 Toggle：已读回状态确认/.test(res.result)
    && clickCalls.length === 1 && clickCalls[0].args.delivery_mode === 'background'
    && patternCalls.length === 1
    && patternCalls[0].req.role === 'CheckBox' && patternCalls[0].req.name === 'Accept'
    && patternCalls[0].req.hwnd === 7 && patternCalls[0].req.pid === 42
    && patternCalls[0].req.rect.x === 120 && patternCalls[0].req.rect.y === 150
    && metrics.uiaPatternCalls === 1 && metrics.uiaPatternConfirmed === 1
    && metrics.deliveryLayers['uia-pattern'] === 1,
    JSON.stringify({ result: res.result, delivery: res.delivery, clickCalls, patternCalls: patternCalls[0]?.req, metrics }))
}

{
  patternResult = { ok: true, dispatched: true, pattern: 'Toggle', action: 'toggle', effect: 'unverifiable', confirmed: false, stateBefore: 'Off', stateAfter: 'Off' }
  const { res, meta, metrics } = await runClick({ cfg: { uiaPatterns: 'auto' } })
  check('UP5 已派发未确认 → unverifiable/未验证，不重试不升级前台', res.ok === true
    && meta.effect === 'unverifiable' && meta.delivery === 'uia-pattern' && meta.dispatchStatus === 'possibly_sent'
    && /不重试、不升级前台/.test(res.result) && /不要立即加 foreground=true 重试/.test(res.result)
    && clickCalls.length === 1 && clickCalls[0].args.delivery_mode === 'background'
    && patternCalls.length === 1 && metrics.uiaPatternUnverified === 1,
    JSON.stringify({ result: res.result, clickCalls, metrics }))
}

{
  patternResult = { ok: false, code: 'timeout', unknown: true, error: 'helper timeout' }
  const { res, meta, metrics } = await runClick({ cfg: { uiaPatterns: 'auto' } })
  check('UP6 超时结果未知 → unverifiable，零前台重试', res.ok === true
    && meta.effect === 'unverifiable' && meta.delivery === 'uia-pattern'
    && /结果未知/.test(res.result) && /不要重复动作/.test(res.result) && /不要立即加 foreground=true 重试/.test(res.result)
    && clickCalls.length === 1 && clickCalls[0].args.delivery_mode === 'background'
    && metrics.uiaPatternUnverified === 1
    && metrics.uiaPatternFallbackReasons['unknown:timeout'] >= 1,
    JSON.stringify({ result: res.result, clickCalls, metrics }))
}

{
  patternResult = { ok: false, code: 'pattern_missing', dispatched: false, error: 'TogglePattern not available' }
  const { res, meta, metrics } = await runClick({ cfg: { uiaPatterns: 'auto' } })
  check('UP7 安全不适用 → 继续原 L2 前台升级，回执注明前台重试', res.ok === true
    && meta.delivery === 'foreground' && /已前台重试一次/.test(res.result)
    && clickCalls.length === 2
    && clickCalls[0].args.delivery_mode === 'background' && clickCalls[1].args.delivery_mode === 'foreground'
    && metrics.uiaPatternFallbackReasons.pattern_missing === 1,
    JSON.stringify({ result: res.result, clickCalls, metrics }))
}

{
  patternResult = { ok: true, dispatched: true, pattern: 'Toggle', action: 'toggle', effect: 'confirmed', confirmed: true }
  const { res, meta, metrics } = await runClick({ cfg: { uiaPatterns: 'off' } })
  check('UP8 off 默认：零语义 runner 调用，保持原 L2 前台链', patternCalls.length === 0
    && clickCalls.length === 2 && clickCalls[1].args.delivery_mode === 'foreground'
    && res.ok === true && meta.delivery === 'foreground'
    && metrics.uiaPatternCalls === 0, JSON.stringify({ clickCalls, metrics }))
}

{
  patternResult = { ok: true, dispatched: true, pattern: 'Invoke', action: 'invoke', effect: 'unverifiable', confirmed: false }
  const { res, meta } = await runClick({ cfg: { uiaPatterns: 'auto' }, element: 1 })
  check('UP9 Button→Invoke 语义派发（未读回确认，不升级）', res.ok === true
    && meta.effect === 'unverifiable' && meta.delivery === 'uia-pattern'
    && patternCalls.length === 1 && patternCalls[0].req.role === 'Button' && patternCalls[0].req.action === 'invoke'
    && clickCalls.length === 1, JSON.stringify({ result: res.result, patternCalls: patternCalls[0]?.req, clickCalls }))
}

{
  patternResult = { ok: true, dispatched: true, pattern: 'Toggle', action: 'toggle', effect: 'confirmed', confirmed: true }
  const { res } = await runClick({ cfg: { uiaPatterns: 'auto' }, element: 2 })
  check('UP10 Edit/密码/非语义角色不接管（Edit 直接走原 L2）', patternCalls.length === 0
    && clickCalls.length === 2 && clickCalls[1].args.delivery_mode === 'foreground'
    && res.ok === true, JSON.stringify({ clickCalls, patternCalls }))
}

{
  const r = uia.createUiaPatternRunner({ platform: 'linux' })
  const out = await r({ cmd: 'act' }, { timeoutMs: 50 })
  check('UP11 runner 不可用返回结构化 unavailable', out.ok === false && out.code === 'unavailable' && out.dispatched === false, JSON.stringify(out))
}

check('UP12 stopUiaPatterns 可由 lifecycle 安全调用', (() => {
  try { uia.stopUiaPatterns(); return true } catch { return false }
})())

cleanupWork(work)
console.log('')
if (state.failures) { console.log(`❌ uia-patterns：${state.failures} 项失败`); process.exit(1) }
console.log('✅ uia-patterns 全部通过')
