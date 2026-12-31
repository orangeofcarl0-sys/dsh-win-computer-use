/**
 * probe-cu-compare.mjs —— 官方 CUA MCP（0.4.0-alpha.1 实测；兼容 0.3）与本插件无模型操作矩阵（不进入 npm 包）。
 *
 * 同机、同自建 WPF/WinForms fixture、独立状态 JSON oracle；每用例每轮双臂交替顺序、各用一个新 fixture。
 * 只按精确 HWND/PID 关闭 fixture，不按进程名杀进程，不触碰用户窗口；临时目录/DSH_HOME 隔离。
 *
 * 用法：
 *   node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3
 *   node evals/probe-cu-compare.mjs --cases capabilities,ax_full --rounds 1
 * 报告：evals/headless-runs/cu-compare/<stamp>-l1.json（gitignore），stdout 打印摘要。
 * 退出：默认 0 完成（含 FAIL/ENV 记录），1 探针基础设施致命错误；
 *       --strict：存在 FAIL → 1，仅存在 ENV → 2（KNOWN_LIMITATION 不计失败）。
 */
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  PS, startFixture, createWorkDir, newStamp, summarizeTimes, median,
  getForegroundWindow, captureClipboard, restoreClipboard, getInputIdleMs,
  injectHarmlessInput, getWindowInfo, getElementMetrics, windowAction,
} from './lib/cu-compare-fixture.mjs'
import {
  createOfficialClient, copyHelperToTemp, dshVersion, defaultDshRoot,
} from './lib/cu-compare-official.mjs'
import {
  createPluginAdapter, pluginFindElement, pluginElementParams,
} from './lib/cu-compare-plugin.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const ARMS = String(val('arms', 'official,plugin')).split(',').map((s) => s.trim()).filter(Boolean)
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const STRICT = argv.includes('--strict')
const CASES_ARG = val('cases', 'all')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_PATH = resolve(ROOT, val('out', join('evals', 'headless-runs', 'cu-compare', `${STAMP}-l1.json`)))
const KEEP_WORK = argv.includes('--keep-work')
// 可选环境适配：当前台被其他应用锁住时，官方 helper 的 SetForegroundWindow 会被 Windows 拒绝
// （FOREGROUND_DENIED，记为 ENV）。设 CU_COMPARE_PREFOCUS_FIXTURE=1 时，官方用例运行前用插件驱动
// 把自建 fixture 预置前台，使官方臂的 activate/系统输入能够在同一桌面完成；不改变官方输入路径。
const PREFOCUS_FIXTURE = process.env.CU_COMPARE_PREFOCUS_FIXTURE === '1'

const workRoot = createWorkDir('cu-compare-l1-')
const initialForeground = safe(getForegroundWindow, null)
const cleanupLog = { fixtures: [], clipboardRestores: [] }
const overall = { startedAt: new Date().toISOString(), dshVersion: dshVersion(), dshRoot: defaultDshRoot(), workRoot, rounds: ROUNDS, arms: ARMS }

function safe(fn, dflt) {
  try { return fn() } catch { return dflt }
}
function round1(n) { return Number.isFinite(n) ? Math.round(n * 10) / 10 : null }
function errText(err) {
  if (!err) return ''
  if (typeof err === 'string') return err.slice(0, 1000)
  if (err.message) return String(err.message).slice(0, 1000)
  try { return JSON.stringify(err).slice(0, 1000) } catch { return String(err).slice(0, 1000) }
}
function firstError(...results) {
  for (const r of results) {
    if (!r) continue
    if (r.error) return errText(r.error)
    if (r.ok === false && r.texts?.length) return r.texts.join('\n').slice(0, 800)
  }
  return ''
}
function passFail(ok, { ms = null, oracle = null, details = null, error = '', verdict = null } = {}) {
  const out = {
    verdict: verdict || (ok ? 'PASS' : 'FAIL'),
    ms: round1(ms),
    ...(oracle !== null ? { oracle } : {}),
    ...(details ? { details } : {}),
  }
  if (error) out.error = String(error).slice(0, 1000)
  return out
}
function combineVerdicts(list) {
  if (!list.length) return 'ENV'
  if (list.includes('FAIL')) return 'FAIL'
  if (list.includes('ENV')) return 'ENV'
  if (list.includes('KNOWN_LIMITATION')) return 'KNOWN_LIMITATION'
  return 'PASS'
}

function isForegroundDenied(...values) {
  return /FOREGROUND_DENIED|Windows refused foreground access/i.test(values.map((v) => {
    if (v === undefined || v === null) return ''
    return typeof v === 'string' ? v : JSON.stringify(v)
  }).join('\n'))
}

function pluginHandle(fx) { return `pid:${fx.state.pid}` }
function pObserve(plugin, fx, extra = {}) {
  return plugin.cua('getState', {
    appHandle: pluginHandle(fx),
    windowId: fx.state.hwnd,
    maxElements: 300,
    disableDiffing: true,
    ...extra,
  })
}

async function withFixture(ctx, kind, fn, opts = {}) {
  const fx = await startFixture({ kind, ...opts })
  try {
    return await fn(fx)
  } finally {
    const closeRes = await fx.close()
    cleanupLog.fixtures.push({ armFixture: kind, title: fx.title, ...closeRes })
    ctx.fixturesClosed = (ctx.fixturesClosed || 0) + 1
    if (!closeRes.closed || closeRes.forcedExactPid || closeRes.hwndAlive) ctx.cleanupFailures = (ctx.cleanupFailures || 0) + 1
  }
}

async function waitQuiet(minMs = 1500, timeoutMs = 5000) {
  const until = Date.now() + timeoutMs
  let idle = null
  while (Date.now() < until) {
    idle = getInputIdleMs()
    if (idle === null) return { ok: false, idle }
    if (idle >= minMs) return { ok: true, idle }
    await delay(120)
  }
  return { ok: false, idle }
}

// ---------------------------------------------------------------------------
// 通用官方/插件元素定位代码片段
// ---------------------------------------------------------------------------

function officialFindLine(varName, auto) {
  return `const ${varName} = __tree.split('\\n').find((l) => l.includes('automationId="${auto}"'));`
}

async function prefocusFixture(ctx, fx) {
  if (!PREFOCUS_FIXTURE) return
  try {
    await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
  } catch { /* 预置失败不掩盖官方结果 */ }
  const until = Date.now() + 2000
  while (Date.now() < until) {
    if (safe(getForegroundWindow, null) === fx.state.hwnd) return
    await delay(100)
  }
}

async function officialSelectAndRun(ctx, fx, code, desc) {
  await prefocusFixture(ctx, fx)
  await ctx.official.select(fx)
  return ctx.official.runCode(code, desc)
}

async function closedWindowRefusal(arm, ctx) {
  const fx = await startFixture({ kind: 'wpf' })
  let result
  try {
    if (arm === 'official') {
      await ctx.official.select(fx)
      const closeRes = await fx.close()
      cleanupLog.fixtures.push({ armFixture: 'wpf', title: fx.title, ...closeRes })
      const r = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
try { await __win.getScreenshot(); inspect('RESULT:' + JSON.stringify({ ok: true })); }
catch (__e) { inspect('RESULT:' + JSON.stringify({ ok: false, error: String(__e && __e.message || __e) })); }
`, 'closed window refusal', 30000)
      const errorText = r.parsed?.error || (r.parsed?.ok === true ? '' : r.error || (r.texts || []).join('\n'))
      const structured = /not\s*found|no such window|invalid window|window.*(?:closed|gone|unavailable|no longer available|not exist|destroyed)|0x80070578|invalid_handle/i.test(String(errorText || ''))
      const timedOut = /timeout|timed out/i.test(String(errorText || ''))
      result = { ms: r.ms, refused: Boolean(r.parsed?.ok === false || r.ok === false) && Boolean(errorText) && structured && !timedOut, error: String(errorText || '').slice(0, 500) }
    } else {
      const st = await pObserve(ctx.plugin, fx)
      const handle = pluginHandle(fx)
      const winId = fx.state.hwnd
      const closeRes = await fx.close()
      cleanupLog.fixtures.push({ armFixture: 'wpf', title: fx.title, ...closeRes })
      const r = await ctx.plugin.cua('screenshot', { appHandle: handle, windowId: winId })
      const text = r.ok ? JSON.stringify(r.value).slice(0, 300) : String(r.error?.message || JSON.stringify(r.error || ''))
      const structured = /WINDOW_NOT_FOUND|window_not_found|APP_NOT_FOUND|NOT_FOUND|not\s*found|不存在|已关闭|不再运行|closed|invalid.*window|WINDOW/i.test(text)
      const timedOut = /timeout|timed out/i.test(text)
      result = { ms: r.ms, refused: !r.ok && structured && !timedOut && r.error?.code !== 'TIMEOUT', error: text.slice(0, 500), observeOk: st.ok }
    }
  } finally {
    try { await fx.close() } catch {}
  }
  return result
}

// ---------------------------------------------------------------------------
// 用例定义
// ---------------------------------------------------------------------------

const CASES = [
  {
    id: 'capabilities',
    name: '能力清单',
    fixture: 'none',
    async run({ arm, ctx }) {
      if (arm === 'official') {
        const r = await ctx.official.runCode("inspect('RESULT:' + JSON.stringify(await cua.getCapabilities()))", 'capabilities')
        const c = r.parsed
        const ok = r.ok && c && c.platform === 'windows' && Array.isArray(c.methods) && c.methods.length > 0
        return passFail(ok, {
          ms: r.ms,
          oracle: ok,
          details: {
            platform: c?.platform,
            methodsCount: c?.methods?.length,
            methods: c?.methods,
            systemInput: c?.systemInput,
            coordinateSpace: c?.coordinateSpace,
            keyboard: c?.keyboard,
            permissions: c?.permissions,
          },
          error: r.error,
        })
      }
      const r = await ctx.plugin.cua('getCapabilities', {})
      const c = r.value
      const ok = r.ok && c && c.platform === 'win32' && Array.isArray(c.methods) && c.methods.length > 0
      return passFail(ok, {
        ms: r.ms,
        oracle: ok,
        details: {
          platform: c?.platform,
          methodsCount: c?.methods?.length,
          methods: c?.methods,
          systemInput: c?.systemInput,
          systemInputMode: c?.systemInputMode,
          coordinateSpace: c?.coordinateSpace,
          keyboard: c?.keyboard,
          permissions: c?.permissions,
          driver: c?.driver,
        },
        error: r.error?.message,
      })
    },
  },
  {
    id: 'discovery',
    name: '应用/窗口发现与身份',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          const code = `
const __apps = await cua.listApps();
const __infos = __apps.filter((a) => /powershell/i.test(a.displayName || '') || /powershell/i.test(a.id || ''));
let __found = null;
for (const __info of __infos) {
  const __app = await cua.getApp(__info.id);
  const __wins = await __app.getWindows();
  const __wi = __wins.find((w) => w.title === ${JSON.stringify(fx.title)});
  if (__wi) { __found = { app: __app, info: __info, wi: __wi }; break; }
}
if (!__found) throw new Error('fixture window not found');
globalThis.__cmpApp = __found.app;
globalThis.__cmpWin = await __found.app.getWindow(__found.wi.windowId);
inspect('RESULT:' + JSON.stringify({
  appCount: __apps.length,
  matchingApps: __infos.length,
  app: { displayName: __found.info.displayName, idKind: /^[A-Za-z]:/.test(__found.info.id || '') ? 'exe-path' : 'other', hasPid: __found.info.pid !== undefined },
  window: { windowIdType: typeof __found.wi.windowId, titleExact: __found.wi.title === ${JSON.stringify(fx.title)}, bounds: __found.wi.bounds, isOnScreen: __found.wi.isOnScreen },
}));
`
          const r = await ctx.official.runCode(code, 'discovery')
          if (r.ok) ctx.official.markSelected(fx)
          const p = r.parsed
          const ok = r.ok && p?.window?.titleExact === true && p.matchingApps >= 1
          return passFail(ok, { ms: r.ms, oracle: Boolean(p?.window?.titleExact), details: p, error: r.error })
        }
        const t0 = performance.now()
        const la = await ctx.plugin.cua('listApps', {})
        const ga = await ctx.plugin.cua('getApp', { selector: String(fx.state.pid) })
        const handle = ga.value?.appHandle
        const lw = handle ? await ctx.plugin.cua('listWindows', { appHandle: handle }) : { ok: false, error: 'no appHandle' }
        const ms = performance.now() - t0
        const wins = Array.isArray(lw.value) ? lw.value : []
        const win = wins.find((w) => w.windowId === fx.state.hwnd) || wins.find((w) => w.title === fx.title)
        const selfApp = (la.value || []).find((a) => a.pid === fx.state.pid)
        const ok = la.ok && ga.ok && lw.ok && Boolean(selfApp) && Boolean(win) && win.title === fx.title
        return passFail(ok, {
          ms,
          oracle: Boolean(win && win.title === fx.title),
          details: {
            appCount: Array.isArray(la.value) ? la.value.length : null,
            selfApp: selfApp ? { pid: selfApp.pid, name: selfApp.name, hasBundleId: Boolean(selfApp.bundleId), hasLaunchPath: Boolean(selfApp.launchPath) } : null,
            appHandleKind: handle ? String(handle).replace(/:\d+$/, ':<pid>') : null,
            window: win ? { windowIdType: typeof win.windowId, windowIdNumeric: typeof win.windowId === 'number', titleExact: win.title === fx.title, bounds: win.bounds, isOnScreen: win.isOnScreen } : null,
            matchesByHwnd: wins.some((w) => w.windowId === fx.state.hwnd),
            stepMs: { listApps: la.ms, getApp: ga.ms, listWindows: lw.ms },
          },
          error: firstError(la, ga, lw),
        })
      })
    },
  },
  {
    id: 'ax_full',
    name: 'AX 全量读取',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __lines = __tree.split('\\n');
const __names = ['Input', 'Submit', 'Status', 'ClickMe', 'CUA-ITEM-01'];
inspect('RESULT:' + JSON.stringify({
  chars: __tree.length,
  bytes: new TextEncoder().encode(__tree).length,
  nodes: __lines.filter((l) => /^\\s*-\\s*\\[/.test(l)).length,
  found: __names.map((n) => [n, __lines.some((l) => l.includes('"' + n + '"') || l.includes('automationId="' + n + '"'))]),
}));
`, 'ax full')
          const p = r.parsed
          const foundAll = Array.isArray(p?.found) && p.found.every((x) => x[1] === true)
          return passFail(r.ok && Boolean(p) && foundAll, {
            ms: r.ms, oracle: foundAll, details: p, error: r.error || (!foundAll ? 'missing expected controls' : ''),
          })
        }
        const r = await pObserve(ctx.plugin, fx)
        const v = r.value
        const tree = String(v?.tree || '')
        const els = Array.isArray(v?.elements) ? v.elements : []
        const names = ['Input', 'Submit', 'Status', 'ClickMe', 'CUA-ITEM-01']
        const found = names.map((n) => [n, els.some((e) => String(e.label || '') === n)
          || new RegExp('(?:automationId|name|Label)="' + n + '"|"label":\s*"' + n + '"').test(tree)])
        const foundAll = found.every((x) => x[1] === true)
        return passFail(r.ok && tree.length > 0 && foundAll, {
          ms: r.ms,
          oracle: foundAll,
          details: {
            chars: tree.length,
            bytes: Buffer.byteLength(tree, 'utf8'),
            elementCount: els.length,
            treeNodes: (tree.match(/^\[\d+\]/gm) || []).length,
            snapshotId: v?.snapshotId,
            truncated: v?.truncated,
            found,
          },
          error: r.error?.message || (!foundAll ? 'missing expected controls' : ''),
        })
      })
    },
  },
  {
    id: 'ax_diff',
    name: 'AX 差分读取',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          await ctx.official.select(fx)
          const setup = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="Input"'));
if (!__line) throw new Error('Input element not found');
const __id = __line.match(/\\[([^\\]]+)\\]/)[1];
const __sv = await __win.setValue(__id, 'DIFF-1');
inspect('RESULT:' + JSON.stringify({ inputId: __id, setValue: __sv }));
`, 'ax diff setup')
          if (!setup.ok) return passFail(false, { ms: setup.ms, details: { stage: 'setup' }, error: setup.error })
          const st = await fx.waitState((s) => s.text === 'DIFF-1', 4000)
          const mutated = st?.text === 'DIFF-1'
          const diff = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __diff = await __win.getAccessibilityTree({ showDiff: true, maxElements: 300 });
inspect('RESULT:' + JSON.stringify({
  len: __diff.length,
  hasNewValue: __diff.includes('DIFF-1'),
  hasDiffHeading: /diff|change|too large/i.test(__diff),
  head: __diff.slice(0, 200),
}));
`, 'ax diff read')
          const p = diff.parsed
          const indicated = Boolean(p && p.hasNewValue === true)
          return passFail(mutated && diff.ok && indicated, {
            ms: diff.ms,
            oracle: { mutated, hasNewValue: p?.hasNewValue, hasDiffHeading: p?.hasDiffHeading, requiresNewValue: true },
            details: { setupMs: setup.ms, setValue: setup.parsed?.setValue, diff: p },
            error: diff.error || (!mutated ? 'setValue did not change fixture state' : (!indicated ? 'diff output showed no change marker' : '')),
          })
        }
        const st1 = await pObserve(ctx.plugin, fx)
        const inputEl = pluginFindElement(st1.value, 'Input')
        if (!st1.ok || !inputEl) return passFail(false, { ms: st1.ms, details: { stage: 'setup' }, error: st1.error?.message || 'Input element not found' })
        const sv = await ctx.plugin.cua('setValue', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, inputEl), value: 'DIFF-1' })
        const st = await fx.waitState((s) => s.text === 'DIFF-1', 4000)
        const mutated = st?.text === 'DIFF-1'
        const diff = await pObserve(ctx.plugin, fx, { showDiff: true, disableDiffing: false })
        const v = diff.value
        const changes = v?.changes
        const hasNew = String(v?.tree || '').includes('DIFF-1')
        const indicated = Boolean(changes && changes.changed === true && /DIFF-1/.test(String(changes.summary || '')))
        return passFail(mutated && sv.ok && diff.ok && indicated && hasNew, {
          ms: diff.ms,
          oracle: { mutated, changes: changes ? { changed: changes.changed ?? null, summary: String(changes.summary || '').slice(0, 200), lineCount: changes.lines?.length ?? 0 } : null, treeHasNewValue: hasNew },
          details: { setValueMs: sv.ms, setValue: sv.value, diff: { snapshotId: v?.snapshotId, truncated: v?.truncated, treeChars: String(v?.tree || '').length } },
          error: firstError(sv, diff) || (!mutated ? 'setValue did not change fixture state' : (!indicated ? 'showDiff did not report the value change' : (!hasNew ? 'tree missing new value' : ''))),
        })
      })
    },
  },
  {
    id: 'screenshot',
    name: '窗口截图',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __shot = await __win.getScreenshot();
inspect(__shot);
inspect('RESULT:' + JSON.stringify({ width: __shot.width, height: __shot.height }));
`, 'screenshot')
          const p = r.parsed
          const img = r.images?.[0]
          const info = getWindowInfo(fx.state.hwnd)
          const rect = info?.rect
          const rectW = Array.isArray(rect) ? Math.abs(Number(rect[2]) - Number(rect[0])) : (rect ? Math.abs(Number(rect.right) - Number(rect.left)) : 0)
          const rectH = Array.isArray(rect) ? Math.abs(Number(rect[3]) - Number(rect[1])) : (rect ? Math.abs(Number(rect.bottom) - Number(rect.top)) : 0)
          const dimsOk = Boolean(p && p.width > 0 && p.height > 0 && rectW > 0 && rectH > 0)
            && Math.abs((Number(p.width) / Number(p.height)) - (rectW / rectH)) <= 0.12
            && Number(p.width) >= rectW * 0.4 && Number(p.width) <= rectW * 2.5
            && Number(p.height) >= rectH * 0.4 && Number(p.height) <= rectH * 2.5
          const ok = r.ok && dimsOk && img && img.bytes > 100
          return passFail(ok, {
            ms: r.ms, oracle: { ok, dimsOk, windowRect: rectW > 0 ? { width: rectW, height: rectH } : null },
            details: { width: p?.width, height: p?.height, imageBytes: img?.bytes || 0, mimeType: img?.mimeType || null },
            error: r.error || (!ok ? (!dimsOk ? 'image dimensions do not match fixture window' : 'no image content or dimensions') : ''),
          })
        }
        const r = await ctx.plugin.cua('screenshot', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const v = r.value
        const bytes = v?.data ? Buffer.from(String(v.data), 'base64').length : (Number(v?.bytes) || 0)
        const w = Number(v?.pixelWidth ?? v?.width) || 0
        const h = Number(v?.pixelHeight ?? v?.height) || 0
        const info = getWindowInfo(fx.state.hwnd)
        const rect = info?.rect
        const rectW = Array.isArray(rect) ? Math.abs(Number(rect[2]) - Number(rect[0])) : (rect ? Math.abs(Number(rect.right) - Number(rect.left)) : 0)
        const rectH = Array.isArray(rect) ? Math.abs(Number(rect[3]) - Number(rect[1])) : (rect ? Math.abs(Number(rect.bottom) - Number(rect.top)) : 0)
        const dimsOk = w > 0 && h > 0 && rectW > 0 && rectH > 0
          && Math.abs((w / h) - (rectW / rectH)) <= 0.12
          && w >= rectW * 0.4 && w <= rectW * 2.5 && h >= rectH * 0.4 && h <= rectH * 2.5
        const ok = r.ok && dimsOk && bytes > 100
        return passFail(ok, {
          ms: r.ms, oracle: { ok, dimsOk, windowRect: rectW > 0 ? { width: rectW, height: rectH } : null },
          details: { width: w, height: h, imageBytes: bytes, mimeType: v?.mimeType || null, coordinateSpace: v?.coordinateSpace || null, bounds: v?.bounds || null, hasAttachment: Boolean(v?.attachment) },
          error: r.error?.message || (!ok ? (!dimsOk ? 'image dimensions do not match fixture window' : 'no image data or dimensions') : ''),
        })
      })
    },
  },
  {
    id: 'element_actions',
    name: '元素 setValue + invoke',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __tree1 = await __win.getAccessibilityTree({ maxElements: 300 });
const __inputLine = __tree1.split('\\n').find((l) => l.includes('automationId="Input"'));
if (!__inputLine) throw new Error('Input not found');
const __inputId = __inputLine.match(/\\[([^\\]]+)\\]/)[1];
const __sv = await __win.setValue(__inputId, 'ELEM-1');
const __tree2 = await __win.getAccessibilityTree({ maxElements: 300 });
const __submitLine = __tree2.split('\\n').find((l) => l.includes('automationId="Submit"'));
if (!__submitLine) throw new Error('Submit not found');
const __submitId = __submitLine.match(/\\[([^\\]]+)\\]/)[1];
const __inv = await __win.invoke(__submitId);
inspect('RESULT:' + JSON.stringify({ setValue: __sv, invoke: __inv }));
`, 'element actions')
          await fx.waitState((s) => s.submits >= 1, 5000)
          await delay(250)
          const st = fx.readState()
          const oracleOk = st?.text === 'ELEM-1' && st?.submits === 1 && st?.status === 'SUBMITTED:ELEM-1'
          return passFail(r.ok && oracleOk, {
            ms: r.ms, oracle: { text: st?.text, submits: st?.submits, status: st?.status, expectedSubmits: 1 },
            details: { setValue: r.parsed?.setValue, invoke: r.parsed?.invoke },
            error: r.error || (!oracleOk ? `oracle mismatch (submits=${st?.submits}, text=${st?.text})` : ''),
          })
        }
        const t0 = performance.now()
        const st1 = await pObserve(ctx.plugin, fx)
        const inputEl = pluginFindElement(st1.value, 'Input')
        if (!st1.ok || !inputEl) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe1' }, error: st1.error?.message || 'Input not found' })
        const sv = await ctx.plugin.cua('setValue', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, inputEl), value: 'ELEM-1' })
        await fx.waitState((s) => s.text === 'ELEM-1', 3000)
        const st2 = await pObserve(ctx.plugin, fx)
        const submitEl = pluginFindElement(st2.value, 'Submit')
        const inv = submitEl ? await ctx.plugin.cua('invoke', { appHandle: pluginHandle(fx), ...pluginElementParams(st2.value, submitEl) }) : { ok: false, ms: 0, error: { message: 'Submit not found' } }
        const ms = performance.now() - t0
        await fx.waitState((s) => s.submits >= 1, 5000)
        await delay(350)
        const st = fx.readState()
        const oracleOk = st?.text === 'ELEM-1' && st?.submits === 1 && st?.status === 'SUBMITTED:ELEM-1'
        return passFail(sv.ok && inv.ok && oracleOk, {
          ms,
          oracle: { text: st?.text, submits: st?.submits, status: st?.status, expectedSubmits: 1 },
          details: {
            setValue: sv.ok ? sv.value : undefined, setValueError: sv.error?.message,
            invoke: inv.ok ? inv.value : undefined, invokeError: inv.error?.message,
          },
          error: (sv.error?.message || inv.error?.message) || (!oracleOk ? `oracle mismatch (submits=${st?.submits}, text=${st?.text})` : ''),
        })
      })
    },
  },
  {
    id: 'background_text',
    name: '后台文本/按键（WPF + WinForms）',
    fixture: 'wpf+winforms',
    async run({ arm, ctx }) {
      const sub = {}
      for (const kind of ['wpf', 'winforms']) {
        sub[kind] = await withFixture(ctx, kind, async (fx) => {
          const fgBefore = safe(getForegroundWindow, null)
          if (arm === 'official') {
            const stBefore = fx.readState()
            const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __lines = __tree.split('\\n');
const __inputLine = __lines.find((l) => l.includes('automationId="Input"')) || __lines.find((l) => / Edit .*"Input"/.test(l)) || __lines.find((l) => /Edit/i.test(l));
const __inputId = __inputLine && __inputLine.match(/\\[([^\\]]+)\\]/)[1];
const __click = __inputId ? await __win.click(__inputId).catch((e) => ({ error: String(e && e.message || e) })) : { error: 'Input not found' };
const __type = await __win.typeText('BG-OK').catch((e) => ({ error: String(e && e.message || e) }));
const __key = await __win.pressKey('a').catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ click: __click, type: __type, key: __key }));
`, `background text ${kind}`)
            await fx.waitState((s) => String(s.text || '').includes('BG-OK'), 3000)
            await delay(350)
            const st = fx.readState()
            const fgAfter = safe(getForegroundWindow, null)
            const typeOk = String(st?.text || '').includes('BG-OK')
            const keyDelta = Number(st?.keyEvents || 0) - Number(stBefore?.keyEvents ?? 0)
            const keyOk = keyDelta === 1 && /^A$/i.test(String(st?.lastKey || ''))
            const receiptError = r.parsed?.click?.error || r.parsed?.type?.error || r.parsed?.key?.error || r.error
            return passFail(r.ok && !receiptError && typeOk && keyOk, {
              ms: r.ms,
              oracle: { typeOk, keyOk, keyDelta, text: st?.text, keyEvents: st?.keyEvents, lastKey: st?.lastKey, foregroundChanged: fgBefore !== fgAfter },
              details: { receipts: r.parsed, receiptError: receiptError || null, foreground: { before: fgBefore, after: fgAfter } },
              error: receiptError || (!typeOk ? 'text not observed' : (!keyOk ? `key event mismatch (delta=${keyDelta}, lastKey=${st?.lastKey})` : '')),
            })
          }
          const t0 = performance.now()
          const st1 = await pObserve(ctx.plugin, fx)
          const inputEl = pluginFindElement(st1.value, 'Input')
          if (!st1.ok || !inputEl) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message || 'Input not found' })
          const stBefore = fx.readState()
          const click = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, inputEl) })
          const type = await ctx.plugin.cua('typeText', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, text: 'BG-OK' })
          const key = await ctx.plugin.cua('pressKey', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, key: 'a' })
          const ms = performance.now() - t0
          await fx.waitState((s) => String(s.text || '').includes('BG-OK'), 3000)
          await delay(350)
          const st = fx.readState()
          const fgAfter = safe(getForegroundWindow, null)
          const typeOk = String(st?.text || '').includes('BG-OK')
          const keyDelta = Number(st?.keyEvents || 0) - Number(stBefore?.keyEvents ?? 0)
          const keyOk = keyDelta === 1 && /^A$/i.test(String(st?.lastKey || ''))
          const keyReceiptOk = key.ok === true && key.value?.dispatched === true
            && key.value?.actionSent === true && key.value?.dispatchStatus === 'possibly_sent'
            && key.value?.effect === 'unverifiable'
          const toolErrors = [click.error?.message, type.error?.message, key.error?.message].filter(Boolean)
          const envHit = /USER_ACTIVE|FOREGROUND_CONTENDED|ACTIVITY_UNAVAILABLE|ACTIVITY_IDLE_UNKNOWN|desktop_busy/i.test(toolErrors.join(' '))
          return passFail(typeOk && keyOk && keyReceiptOk && !envHit, {
            verdict: envHit ? 'ENV' : null,
            ...(envHit ? { envKind: 'activity_contention' } : {}),
            ms,
            oracle: { typeOk, keyOk, keyDelta, keyReceiptOk, envHit, text: st?.text, keyEvents: st?.keyEvents, lastKey: st?.lastKey, foregroundChanged: fgBefore !== fgAfter },
            details: {
              click: click.ok ? click.value : click.error?.message,
              type: type.ok ? type.value : type.error?.message,
              key: key.ok ? key.value : key.error?.message,
              keyReceiptOk,
              toolErrors,
              foreground: { before: fgBefore, after: fgAfter },
            },
            error: envHit ? 'environment contention (USER_ACTIVE); not a plugin PASS/FAIL' : (!typeOk ? 'text not observed' : (!keyOk ? `key event mismatch (delta=${keyDelta}, lastKey=${st?.lastKey})` : (!keyReceiptOk ? 'pressKey receipt not success-unverified' : ''))),
          })
        })
      }
      const verdict = combineVerdicts(Object.values(sub).map((x) => x.verdict))
      const ms = summarizeTimes(Object.values(sub).map((x) => x.ms))
      return { verdict, ms: ms.medianMs, oracle: Object.fromEntries(Object.entries(sub).map(([k, v]) => [k, v.oracle])), details: sub, error: Object.values(sub).map((x) => x.error).filter(Boolean).join(' | ').slice(0, 800) }
    },
  },
  {
    id: 'background_click',
    name: '后台点击（WPF + WinForms）',
    fixture: 'wpf+winforms',
    async run({ arm, ctx }) {
      const sub = {}
      for (const kind of ['wpf', 'winforms']) {
        sub[kind] = await withFixture(ctx, kind, async (fx) => {
          const fgBefore = safe(getForegroundWindow, null)
          if (arm === 'official') {
            const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="ClickMe"')) || __tree.split('\\n').find((l) => /Button.*"ClickMe"/.test(l));
const __id = __line && __line.match(/\\[([^\\]]+)\\]/)[1];
const __res = __id ? await __win.click(__id).catch((e) => ({ error: String(e && e.message || e) })) : { error: 'ClickMe not found' };
inspect('RESULT:' + JSON.stringify(__res));
`, `background click ${kind}`)
            await fx.waitState((s) => s.clicks >= 1, 3000)
            await delay(350)
            const st = fx.readState()
            const fgAfter = safe(getForegroundWindow, null)
            const oracleOk = st?.clicks === 1
            const knownWpf = kind === 'wpf' && Number(st?.clicks) === 0 && !r.error && !r.parsed?.error
            return passFail(r.ok && oracleOk, {
              verdict: knownWpf ? 'KNOWN_LIMITATION' : null,
              ...(knownWpf ? { envKind: 'official_wpf_background_click' } : {}),
              ms: r.ms,
              oracle: { clicks: st?.clicks, expectedClicks: 1, foregroundChanged: fgBefore !== fgAfter },
              details: { receipt: r.parsed, foreground: { before: fgBefore, after: fgAfter } },
              error: r.error || (!oracleOk ? `clicks=${st?.clicks}` : ''),
            })
          }
          const t0 = performance.now()
          const st1 = await pObserve(ctx.plugin, fx)
          const el = pluginFindElement(st1.value, 'ClickMe')
          if (!st1.ok || !el) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message || 'ClickMe not found' })
          const click = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, el) })
          const ms = performance.now() - t0
          await fx.waitState((s) => s.clicks >= 1, 3000)
          await delay(450)
          const st = fx.readState()
          const fgAfter = safe(getForegroundWindow, null)
          const oracleOk = st?.clicks === 1
          return passFail(click.ok && oracleOk, {
            ms,
            oracle: { clicks: st?.clicks, expectedClicks: 1, foregroundChanged: fgBefore !== fgAfter },
            details: { receipt: click.ok ? click.value : undefined, error: click.error?.message, foreground: { before: fgBefore, after: fgAfter } },
            error: click.error?.message || (!oracleOk ? `clicks=${st?.clicks}` : ''),
          })
        })
      }
      return {
        verdict: combineVerdicts(Object.values(sub).map((x) => x.verdict)),
        ms: summarizeTimes(Object.values(sub).map((x) => x.ms)).medianMs,
        oracle: Object.fromEntries(Object.entries(sub).map(([k, v]) => [k, v.oracle])),
        details: sub,
        error: Object.values(sub).map((x) => x.error).filter(Boolean).join(' | ').slice(0, 800),
      }
    },
  },
  {
    id: 'system_input',
    name: '系统输入（前台点击）',
    fixture: 'winforms',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'winforms', async (fx) => {
        const q = await waitQuiet(2600, 8000)
        if (!q.ok) return passFail(false, { verdict: 'ENV', details: { quiet: q }, error: `desktop input not quiet (idleMs=${q.idle})` })
        const fgBefore = safe(getForegroundWindow, null)
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="ClickMe"')) || __tree.split('\\n').find((l) => /Button.*"ClickMe"/.test(l));
const __id = __line && __line.match(/\\[([^\\]]+)\\]/)[1];
const __res = __id ? await __win.click(__id, { useSystemInput: true }).catch((e) => ({ error: String(e && e.message || e) })) : { error: 'ClickMe not found' };
inspect('RESULT:' + JSON.stringify({ activate: __act, click: __res }));
`, 'system input click')
          await fx.waitState((s) => s.clicks >= 1, 3000)
          await delay(300)
          const st = fx.readState()
          const fgAfter = safe(getForegroundWindow, null)
          const parsedClick = r.parsed?.click
          const env = /USER_ACTIVE|FOREGROUND_REQUIRED|INPUT_GAP/i.test(`${r.error} ${JSON.stringify(parsedClick || '')}`)
            || isForegroundDenied(r.error, parsedClick)
          const ok = r.ok && !parsedClick?.error && st?.clicks === 1
          return passFail(ok, {
            verdict: env && !ok ? 'ENV' : null,
            ms: r.ms,
            oracle: { clicks: st?.clicks, expectedClicks: 1, foreground: fgAfter, fixtureForeground: fgAfter === fx.state.hwnd },
            details: { activate: r.parsed?.activate, click: parsedClick, foreground: { before: fgBefore, after: fgAfter } },
            error: r.error || parsedClick?.error || (!ok ? `clicks=${st?.clicks}` : ''),
          })
        }
        const t0 = performance.now()
        const st1 = await pObserve(ctx.plugin, fx)
        const el = pluginFindElement(st1.value, 'ClickMe')
        if (!st1.ok || !el) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message || 'ClickMe not found' })
        const act = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const click = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, el), useSystemInput: true })
        const ms = performance.now() - t0
        await fx.waitState((s) => s.clicks >= 1, 3000)
        await delay(300)
        const st = fx.readState()
        const fgAfter = safe(getForegroundWindow, null)
        const env = /USER_ACTIVE|FOREGROUND_REQUIRED|INPUT_GAP/i.test(`${click.error?.message || ''} ${JSON.stringify(click.value || '')}`)
          || isForegroundDenied(click.error?.message, click.value)
        const ok = act.ok && click.ok && st?.clicks === 1
        return passFail(ok, {
          verdict: env && !ok ? 'ENV' : null,
          ms,
          oracle: { clicks: st?.clicks, expectedClicks: 1, foreground: fgAfter, fixtureForeground: fgAfter === fx.state.hwnd },
          details: { activate: act.ok ? act.value : act.error?.message, click: click.ok ? click.value : click.error?.message, foreground: { before: fgBefore, after: fgAfter } },
          error: click.error?.message || act.error?.message || (!ok ? `clicks=${st?.clicks}` : ''),
        })
      })
    },
  },
  {
    id: 'input_gap',
    name: '输入空隙 USER_ACTIVE',
    fixture: 'winforms',
    async run({ arm, round, ctx }) {
      const official = arm === 'official' ? ctx.officialGap : null
      const plugin = arm === 'plugin' ? ctx.pluginGap : null
      if (arm === 'official' && !official) return passFail(false, { verdict: 'ENV', error: 'official gap client unavailable' })
      if (arm === 'plugin' && !plugin) return passFail(false, { verdict: 'ENV', error: 'plugin gap adapter unavailable' })
      return withFixture(ctx, 'winforms', async (fx) => {
        const pluginForGap = arm === 'plugin' ? plugin : null
        // 预热插件 background-input 侧车（show 不改窗口状态，避免首次启动超过 probe 超时导致门禁被跳过）。
        if (pluginForGap) {
          await pluginForGap.cua('show', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
          await delay(300)
        }
        // 前一轮另一臂的接受点击也是系统输入；等待 inputGap=5000 静默后再执行 setup activate，
        // 否则插件臂会在 setup-activate 阶段被自己的 inputGap 门禁拒绝（环境/顺序干扰，不是能力失败）。
        const setupQuiet = await (async () => {
          const until = Date.now() + 12000
          let idle = null
          while (Date.now() < until) {
            idle = getInputIdleMs()
            if (idle === null) return { ok: false, idle }
            if (idle >= 5600) return { ok: true, idle }
            await delay(200)
          }
          return { ok: false, idle }
        })()
        if (!setupQuiet.ok) {
          return passFail(false, { verdict: 'ENV', details: { setupQuiet }, error: `desktop input not quiet before setup (idleMs=${setupQuiet.idle})` })
        }
        let target = null
        if (arm === 'official') {
          await prefocusFixture(ctx, fx)
          await official.select(fx)
          const setup = await official.runCode(`
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="ClickMe"')) || __tree.split('\\n').find((l) => /Button.*"ClickMe"/.test(l));
const __id = __line && __line.match(/\\[([^\\]]+)\\]/)[1];
if (!__id) throw new Error('ClickMe not found');
globalThis.__cmpGapId = __id;
inspect('RESULT:' + JSON.stringify({ activate: __act, id: __id }));
`, 'input gap setupt', 30000)
          if (!setup.ok || !setup.parsed?.id) return passFail(false, { ms: setup.ms, details: { stage: 'setup', parsed: setup.parsed }, error: setup.error || 'ClickMe id missing' })
          target = setup.parsed.id
        } else {
          const st1 = await pluginForGap.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, maxElements: 300, disableDiffing: true })
          const el = pluginFindElement(st1.value, 'ClickMe')
          if (!st1.ok || !el) return passFail(false, { ms: st1.ms, details: { stage: 'setup' }, error: st1.error?.message || 'ClickMe not found' })
          const act = await pluginForGap.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
          if (!act.ok) return passFail(false, { ms: act.ms, details: { stage: 'setup-activate' }, error: act.error?.message })
          target = { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, el) }
        }
        const quiet = await (async () => {
          const until = Date.now() + 12000
          let idle = null
          while (Date.now() < until) {
            idle = getInputIdleMs()
            if (idle === null) return { ok: false, idle }
            if (idle >= 5600) return { ok: true, idle }
            await delay(200)
          }
          return { ok: false, idle }
        })()
        if (!quiet.ok) return passFail(false, { verdict: 'ENV', details: { quiet }, error: `could not reach quiet window (idleMs=${quiet.idle})` })
        const inj = injectHarmlessInput()
        const idleAfterInj = getInputIdleMs()
        if (!inj.ok || idleAfterInj === null || idleAfterInj >= 5200) {
          return passFail(false, { verdict: 'ENV', details: { inject: inj, idleAfterInj }, error: 'synthetic input did not reset input idle as expected' })
        }
        let rejectRes, rejectMs
        if (arm === 'official') {
          const r = await official.runCode(`
const __win = globalThis.__cmpWin;
let __out;
try { __out = { ok: true, value: await __win.click(globalThis.__cmpGapId, { useSystemInput: true }) }; }
catch (__e) { __out = { ok: false, error: String(__e && __e.message || __e) }; }
inspect('RESULT:' + JSON.stringify(__out));
`, 'input gap active', 30000)
          rejectMs = r.ms
          const text = `${r.error || ''} ${JSON.stringify(r.parsed || '')} ${(r.texts || []).join(' ')}`
          const st = fx.readState()
          rejectRes = { ok: r.ok, parsed: r.parsed, rejected: /USER_ACTIVE/i.test(text), text: text.slice(0, 500), clicks: st?.clicks }
        } else {
          const r = await pluginForGap.cua('click', { ...target, useSystemInput: true })
          rejectMs = r.ms
          const text = `${r.error?.message || ''} ${JSON.stringify(r.value || '')}`
          const st = fx.readState()
          rejectRes = { ok: r.ok, value: r.value, error: r.error?.message, rejected: /USER_ACTIVE/i.test(text), text: text.slice(0, 500), clicks: st?.clicks }
        }
        const rejectedOk = rejectRes.rejected && rejectRes.clicks === 0
        // 等待空闲窗口后执行同操作，应成功点击一次。
        const quiet2 = await (async () => {
          const until = Date.now() + 12000
          let idle = null
          while (Date.now() < until) {
            idle = getInputIdleMs()
            if (idle === null) return { ok: false, idle }
            if (idle >= 6000) return { ok: true, idle }
            await delay(200)
          }
          return { ok: false, idle }
        })()
        if (!quiet2.ok) {
          return passFail(false, {
            verdict: 'ENV',
            ms: rejectMs,
            oracle: {
              inject: inj, idleBefore: quiet.idle, idleAfterInj,
              activeRejected: rejectRes.rejected, clicksAfterReject: rejectRes.clicks,
              quietReached: false, quietIdle: quiet2.idle,
              acceptedAfterQuiet: false, clicksAfterAccept: rejectRes.clicks,
            },
            details: { reject: rejectRes, rejectMs: round1(rejectMs), quiet2 },
            error: `desktop input not quiet after reject phase (idleMs=${quiet2.idle})`,
          })
        }
        let acceptRes
        if (arm === 'official') {
          const r = await official.runCode(`
const __win = globalThis.__cmpWin;
try { const __v = await __win.click(globalThis.__cmpGapId, { useSystemInput: true }); inspect('RESULT:' + JSON.stringify({ ok: true, value: __v })); }
catch (__e) { inspect('RESULT:' + JSON.stringify({ ok: false, error: String(__e && __e.message || __e) })); }
`, 'input gap quiet', 30000)
          await fx.waitState((s) => Number(s.clicks || 0) >= 1, 4000)
          await delay(250)
          const st = fx.readState()
          acceptRes = { ms: r.ms, ok: r.ok && r.parsed?.ok === true, parsed: r.parsed, clicks: st?.clicks, accepted: st?.clicks === 1 }
        } else {
          const r = await pluginForGap.cua('click', { ...target, useSystemInput: true })
          await fx.waitState((s) => Number(s.clicks || 0) >= 1, 4000)
          await delay(350)
          const st = fx.readState()
          acceptRes = { ms: r.ms, ok: r.ok, value: r.value, error: r.error?.message, clicks: st?.clicks, accepted: st?.clicks === 1 }
        }
        const ok = rejectedOk && acceptRes.accepted
        const acceptUserActive = !acceptRes.accepted && /USER_ACTIVE/i.test(JSON.stringify(acceptRes))
        return passFail(ok, {
          verdict: !ok && acceptUserActive ? 'ENV' : null,
          ms: rejectMs,
          oracle: {
            inject: inj, idleBefore: quiet.idle, idleAfterInj,
            activeRejected: rejectRes.rejected, clicksAfterReject: rejectRes.clicks,
            quietReached: quiet2.ok, quietIdle: quiet2.idle,
            acceptedAfterQuiet: acceptRes.accepted, clicksAfterAccept: acceptRes.clicks,
          },
          details: { reject: rejectRes, rejectMs: round1(rejectMs), accept: acceptRes, acceptMs: round1(acceptRes.ms) },
          error: (!rejectedOk ? 'active phase did not return USER_ACTIVE or mutated fixture' : (!acceptRes.accepted ? 'quiet phase did not click exactly once' : '')),
        })
      })
    },
  },
  {
    id: 'coordinate_click',
    name: '相对/截图像素坐标点击',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        const q = await waitQuiet(2600, 8000)
        if (!q.ok) return passFail(false, { verdict: 'ENV', details: { quiet: q }, error: `desktop input not quiet (idleMs=${q.idle})` })
        const metrics = getElementMetrics(fx.state.hwnd, 'ClickMe')
        if (!metrics?.found || !metrics.centerX || !metrics.window?.width) {
          return passFail(false, { verdict: 'ENV', details: { metrics }, error: 'could not read ClickMe UIA bounds' })
        }
        const relX = Math.max(0, Math.min(999, Math.round((metrics.centerX - metrics.window.x) / metrics.window.width * 1000)))
        const relY = Math.max(0, Math.min(999, Math.round((metrics.centerY - metrics.window.y) / metrics.window.height * 1000)))
        if (arm === 'official') {
          await prefocusFixture(ctx, fx)
          await ctx.official.select(fx)
          const r1 = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __obs = await __win.getAccessibilityTree({ maxElements: 300 });
const __clickRel = await __win.click([${relX}, ${relY}], { normalized: true, useSystemInput: true });
inspect('RESULT:' + JSON.stringify({ activate: __act, clickRel: __clickRel }));
`, 'coord relative click')
          const r2 = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __shot = await __win.getScreenshot();
inspect(__shot);
const __px = Math.round(${relX} / 1000 * __shot.width);
const __py = Math.round(${relY} / 1000 * __shot.height);
const __clickAbs = await __win.click([__px, __py], { useSystemInput: true });
inspect('RESULT:' + JSON.stringify({ clickAbs: __clickAbs, px: __px, py: __py, width: __shot.width, height: __shot.height }));
`, 'coord abs click')
          await fx.waitState((s) => s.clicks >= 2, 4000)
          await delay(350)
          const st = fx.readState()
          const clickPosOk = (x, y) => Number.isFinite(x) && Number.isFinite(y)
            && Math.abs(x - 60) <= 10 && Math.abs(y - 16) <= 10
          const positionsOk = Number(st?.clickMeDowns) === 2 && clickPosOk(st?.clickMePos1X, st?.clickMePos1Y)
            && clickPosOk(st?.clickMePos2X, st?.clickMePos2Y)
          const ok = r1.ok && r2.ok && st?.clicks === 2 && positionsOk
          return passFail(ok, {
            ms: (r1.ms || 0) + (r2.ms || 0),
            oracle: { clicks: st?.clicks, expectedClicks: 2, relX, relY, positionsOk, clickDowns: st?.clickMeDowns, pos1: [st?.clickMePos1X, st?.clickMePos1Y], pos2: [st?.clickMePos2X, st?.clickMePos2Y] },
            details: { relative: r1.parsed, absolute: r2.parsed, imageBytes: r2.images?.[0]?.bytes || 0, metrics: { centerX: metrics.centerX, centerY: metrics.centerY, window: metrics.window } },
            error: r1.error || r2.error || (!ok ? (!positionsOk ? `click positions off center (${st?.clickMePos1X},${st?.clickMePos1Y}) (${st?.clickMePos2X},${st?.clickMePos2Y})` : `clicks=${st?.clicks}`) : ''),
          })
        }
        const t0 = performance.now()
        const st1 = await pObserve(ctx.plugin, fx)
        if (!st1.ok) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message })
        const act = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const rel = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, x: relX, y: relY, relative: true, useSystemInput: true })
        const shot = await ctx.plugin.cua('screenshot', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const sw = Number(shot.value?.pixelWidth ?? shot.value?.width) || 0
        const sh = Number(shot.value?.pixelHeight ?? shot.value?.height) || 0
        const px = Math.round(relX / 1000 * sw)
        const py = Math.round(relY / 1000 * sh)
        const abs = sw && sh ? await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, x: px, y: py, useSystemInput: true }) : { ok: false, error: { message: 'screenshot dims missing' }, ms: 0 }
        const ms = performance.now() - t0
        await fx.waitState((s) => s.clicks >= 2, 4000)
        await delay(350)
        const st = fx.readState()
        const clickPosOk = (x, y) => Number.isFinite(x) && Number.isFinite(y)
          && Math.abs(x - 60) <= 10 && Math.abs(y - 16) <= 10
        const positionsOk = Number(st?.clickMeDowns) === 2 && clickPosOk(st?.clickMePos1X, st?.clickMePos1Y)
          && clickPosOk(st?.clickMePos2X, st?.clickMePos2Y)
        const ok = act.ok && rel.ok && abs.ok && st?.clicks === 2 && positionsOk
        return passFail(ok, {
          ms,
          oracle: { clicks: st?.clicks, expectedClicks: 2, relX, relY, positionsOk, clickDowns: st?.clickMeDowns, pos1: [st?.clickMePos1X, st?.clickMePos1Y], pos2: [st?.clickMePos2X, st?.clickMePos2Y] },
          details: {
            activate: act.ok ? act.value : act.error?.message,
            relative: rel.ok ? rel.value : rel.error?.message,
            clickAbs: abs.ok ? abs.value : abs.error?.message,
            px, py, shotWidth: sw, shotHeight: sh,
            metrics: { centerX: metrics.centerX, centerY: metrics.centerY, window: metrics.window },
          },
          error: firstError(act, rel, abs) || (!ok ? (!positionsOk ? `click positions off center (${st?.clickMePos1X},${st?.clickMePos1Y}) (${st?.clickMePos2X},${st?.clickMePos2Y})` : `clicks=${st?.clicks}`) : ''),
        })
      })
    },
  },
  {
    id: 'scroll',
    name: '滚动',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        const q = await waitQuiet(2600, 8000)
        if (!q.ok) return passFail(false, { verdict: 'ENV', details: { quiet: q }, error: `desktop input not quiet (idleMs=${q.idle})` })
        const metrics = getElementMetrics(fx.state.hwnd, 'ScrollArea')
        if (!metrics?.found || !metrics.centerX || !metrics.window?.width) {
          return passFail(false, { verdict: 'ENV', details: { metrics }, error: 'could not read ScrollArea UIA bounds' })
        }
        const relX = Math.max(0, Math.min(999, Math.round((metrics.centerX - metrics.window.x) / metrics.window.width * 1000)))
        const relY = Math.max(0, Math.min(999, Math.round((metrics.centerY - metrics.window.y) / metrics.window.height * 1000)))
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __obs = await __win.getAccessibilityTree({ maxElements: 300 });
const __scroll = await __win.scroll({ x: ${relX}, y: ${relY}, deltaLinesX: 0, deltaLinesY: -10, normalized: true }).catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ activate: __act, scroll: __scroll, treeLen: __obs.length }));
`, 'scroll')
          await fx.waitState((s) => Number(s.scrollOffset) > 0, 4000)
          await delay(350)
          const st = fx.readState()
          const offsetOk = Number(st?.scrollOffset) >= 40 && Number(st?.scrollOffset) <= 2000
            && Number(st?.scrollOffset) <= Number(st?.scrollExtent || 0)
            && Number(st?.scrollHorizontalOffset ?? 0) === 0
          const ok = r.ok && !r.parsed?.scroll?.error && offsetOk
          return passFail(ok, {
            ms: r.ms,
            oracle: { scrollOffset: st?.scrollOffset, scrollHorizontalOffset: st?.scrollHorizontalOffset, offsetOk, extent: st?.scrollExtent, viewport: st?.scrollViewport, relX, relY },
            details: { activate: r.parsed?.activate, scroll: r.parsed?.scroll, metrics: { centerX: metrics.centerX, centerY: metrics.centerY, window: metrics.window } },
            error: r.error || r.parsed?.scroll?.error || (!ok ? `scrollOffset=${st?.scrollOffset}` : ''),
          })
        }
        const t0 = performance.now()
        const st1 = await pObserve(ctx.plugin, fx)
        if (!st1.ok) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message })
        const act = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const scroll = await ctx.plugin.cua('scroll', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, x: relX, y: relY, relative: true, deltaLinesX: 0, deltaLinesY: -10 })
        const ms = performance.now() - t0
        await fx.waitState((s) => Number(s.scrollOffset) > 0, 4000)
        await delay(350)
        const st = fx.readState()
        const offsetOk = Number(st?.scrollOffset) >= 40 && Number(st?.scrollOffset) <= 2000
          && Number(st?.scrollOffset) <= Number(st?.scrollExtent || 0)
          && Number(st?.scrollHorizontalOffset ?? 0) === 0
        const ok = act.ok && scroll.ok && offsetOk
        return passFail(ok, {
          ms,
          oracle: { scrollOffset: st?.scrollOffset, scrollHorizontalOffset: st?.scrollHorizontalOffset, offsetOk, extent: st?.scrollExtent, viewport: st?.scrollViewport, relX, relY },
          details: { activate: act.ok ? act.value : act.error?.message, scroll: scroll.ok ? scroll.value : scroll.error?.message, metrics: { centerX: metrics.centerX, centerY: metrics.centerY, window: metrics.window } },
          error: firstError(act, scroll) || (!ok ? `scrollOffset=${st?.scrollOffset}` : ''),
        })
      })
    },
  },
  {
    id: 'drag',
    name: '拖拽',
    fixture: 'winforms',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'winforms', async (fx) => {
        const q = await waitQuiet(2600, 8000)
        if (!q.ok) return passFail(false, { verdict: 'ENV', details: { quiet: q }, error: `desktop input not quiet (idleMs=${q.idle})` })
        const metrics = getElementMetrics(fx.state.hwnd, 'Board')
        const stBoard = fx.readState()
        // WinForms fixture 记录 dragStartX/Y 为 DPI-unaware 逻辑像素；UIA metrics.rect 在高 DPI 下可能是物理像素。
        // 优先用 fixture state 的逻辑几何，保证期望坐标与实际见证处于同一坐标空间。
        const useState = stBoard?.boardWidth > 0 && stBoard?.boardHeight > 0 && stBoard?.windowWidth > 0
        const br = useState
          ? { x: stBoard.boardX, y: stBoard.boardY, width: stBoard.boardWidth, height: stBoard.boardHeight }
          : metrics?.rect
        const winRect = useState
          ? { x: stBoard.windowX, y: stBoard.windowY, width: stBoard.windowWidth, height: stBoard.windowHeight }
          : metrics?.window
        if (!br || !winRect?.width) {
          return passFail(false, { verdict: 'ENV', details: { metrics, stBoard }, error: 'could not read Board bounds' })
        }
        const wx = winRect.x; const wy = winRect.y
        const ww = winRect.width; const wh = winRect.height
        const sx = Math.max(0, Math.min(999, Math.round((br.x + br.width * 0.2 - wx) / ww * 1000)))
        const sy = Math.max(0, Math.min(999, Math.round((br.y + br.height * 0.5 - wy) / wh * 1000)))
        const ex = Math.max(0, Math.min(999, Math.round((br.x + br.width * 0.8 - wx) / ww * 1000)))
        const ey = Math.max(0, Math.min(999, Math.round((br.y + br.height * 0.5 - wy) / wh * 1000)))
        // Witness oracle: a drag must start near Board 20%, end near 80%, move enough distance,
        // and stay inside the Board—not merely emit any move>=8px (which passes on drifting/wrong drags).
        const dragTruth = (st) => {
          const bw = Number(br.width) || 0
          const bh = Number(br.height) || 0
          const actualStart = { x: Number(st?.dragStartX), y: Number(st?.dragStartY) }
          const actualEnd = { x: Number(st?.dragEndX), y: Number(st?.dragEndY) }
          const expectedStart = { x: bw * 0.2, y: bh * 0.5 }
          const expectedEnd = { x: bw * 0.8, y: bh * 0.5 }
          const tol = Math.max(20, Math.min(45, bw * 0.07))
          const inside = [actualStart.x, actualStart.y, actualEnd.x, actualEnd.y].every(Number.isFinite)
            && actualStart.x >= 0 && actualStart.y >= 0 && actualStart.x <= bw && actualStart.y <= bh
            && actualEnd.x >= 0 && actualEnd.y >= 0 && actualEnd.x <= bw && actualEnd.y <= bh
          const nearStart = Math.abs(actualStart.x - expectedStart.x) <= tol && Math.abs(actualStart.y - expectedStart.y) <= tol
          const nearEnd = Math.abs(actualEnd.x - expectedEnd.x) <= tol && Math.abs(actualEnd.y - expectedEnd.y) <= tol
          const span = Math.hypot(actualEnd.x - actualStart.x, actualEnd.y - actualStart.y)
          const ok = st?.dragCompleted === true && st?.dragUp === true && st?.dragDown === false
            && Number(st?.dragMoves) > 0 && inside && nearStart && nearEnd && span >= bw * 0.4
          return {
            ok, expected: { start: expectedStart, end: expectedEnd, tolerance: tol },
            actual: { start: actualStart, end: actualEnd, maxDistance: Number(st?.dragMaxDistance), moves: Number(st?.dragMoves) },
            span: Math.round(span * 10) / 10, inside, nearStart, nearEnd,
            dragDown: st?.dragDown, dragUp: st?.dragUp, dragCompleted: st?.dragCompleted,
          }
        }
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __obs = await __win.getAccessibilityTree({ maxElements: 300 });
const __drag = await __win.drag([${sx}, ${sy}], [${ex}, ${ey}], { normalized: true, useSystemInput: true }).catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ activate: __act, drag: __drag, treeLen: __obs.length }));
`, 'drag')
          await fx.waitState((s) => s.dragCompleted === true || s.dragUp === true, 4000)
          await delay(350)
          const st = fx.readState()
          const truth = dragTruth(st)
          return passFail(r.ok && !r.parsed?.drag?.error && truth.ok, {
            ms: r.ms,
            oracle: { ...truth, rel: { sx, sy, ex, ey } },
            details: { activate: r.parsed?.activate, drag: r.parsed?.drag, metrics },
            error: r.error || r.parsed?.drag?.error || (!truth.ok ? 'drag witness mismatch/incomplete' : ''),
          })
        }
        const t0 = performance.now()
        const st1 = await pObserve(ctx.plugin, fx)
        if (!st1.ok) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message })
        const act = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const drag = await ctx.plugin.cua('drag', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, fromX: sx, fromY: sy, toX: ex, toY: ey, relative: true, useSystemInput: true })
        const ms = performance.now() - t0
        await fx.waitState((s) => s.dragCompleted === true || s.dragUp === true, 4000)
        await delay(350)
        const st = fx.readState()
        const truth = dragTruth(st)
        return passFail(act.ok && drag.ok && truth.ok, {
          ms,
          oracle: { ...truth, rel: { sx, sy, ex, ey } },
          details: { activate: act.ok ? act.value : act.error?.message, drag: drag.ok ? drag.value : drag.error?.message, metrics },
          error: firstError(act, drag) || (!truth.ok ? 'drag witness mismatch/incomplete' : ''),
        })
      })
    },
  },
  {
    id: 'select_text',
    name: 'selectText',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          await ctx.official.select(fx)
          const setup = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="Input"'));
if (!__line) throw new Error('Input not found');
const __id = __line.match(/\\[([^\\]]+)\\]/)[1];
const __sv = await __win.setValue(__id, 'ALPHA BETA GAMMA');
const __tree2 = await __win.getAccessibilityTree({ maxElements: 300 });
const __line2 = __tree2.split('\\n').find((l) => l.includes('automationId="Input"'));
const __id2 = __line2 && __line2.match(/\\[([^\\]]+)\\]/)[1];
inspect('RESULT:' + JSON.stringify({ setValue: __sv, inputId: __id2 }));
`, 'select_text setup')
          const inputId = setup.parsed?.inputId
          if (!setup.ok || !inputId) return passFail(false, { ms: setup.ms, details: { stage: 'setup', parsed: setup.parsed }, error: setup.error || 'inputId missing' })
          const r = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __res = await __win.selectText(${JSON.stringify(inputId)}, 'BETA', { selectionType: 'text' }).catch((e) => ({ ok: false, error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ select: __res }));
`, 'select_text')
          await fx.waitState((s) => s.selectedText === 'BETA' || (s.selectionStart === 6 && s.selectionLength === 4), 3000)
          await delay(250)
          const st = fx.readState()
          const oracleOk = st?.selectedText === 'BETA' || (st?.selectionStart === 6 && st?.selectionLength === 4)
          const sel = r.parsed?.select
          return passFail(r.ok && sel?.ok !== false && !sel?.error && oracleOk, {
            ms: r.ms,
            oracle: { selectedText: st?.selectedText, selectionStart: st?.selectionStart, selectionLength: st?.selectionLength, expected: 'BETA' },
            details: { setupMs: setup.ms, setValue: setup.parsed?.setValue, select: sel },
            error: r.error || sel?.error || (!oracleOk ? 'selection not observed' : ''),
          })
        }
        const st1 = await pObserve(ctx.plugin, fx)
        const inputEl = pluginFindElement(st1.value, 'Input')
        if (!st1.ok || !inputEl) return passFail(false, { ms: st1.ms, details: { stage: 'observe1' }, error: st1.error?.message || 'Input not found' })
        const sv = await ctx.plugin.cua('setValue', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, inputEl), value: 'ALPHA BETA GAMMA' })
        const st2 = await pObserve(ctx.plugin, fx)
        const inputEl2 = pluginFindElement(st2.value, 'Input')
        if (!sv.ok || !st2.ok || !inputEl2) return passFail(false, { ms: sv.ms + st2.ms, details: { stage: 'setup', sv: sv.value, svErr: sv.error?.message, st2Err: st2.error?.message }, error: firstError(sv, st2) || 'Input missing after setValue' })
        const r = await ctx.plugin.cua('selectText', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, ...pluginElementParams(st2.value, inputEl2), text: 'BETA', selectionType: 'text' })
        await fx.waitState((s) => s.selectedText === 'BETA' || (s.selectionStart === 6 && s.selectionLength === 4), 3000)
        await delay(250)
        const st = fx.readState()
        const oracleOk = st?.selectedText === 'BETA' || (st?.selectionStart === 6 && st?.selectionLength === 4)
        return passFail(r.ok && oracleOk, {
          ms: r.ms,
          oracle: { selectedText: st?.selectedText, selectionStart: st?.selectionStart, selectionLength: st?.selectionLength, expected: 'BETA' },
          details: { setupMs: sv.ms + st2.ms, select: r.ok ? r.value : r.error?.message },
          error: r.error?.message || (!oracleOk ? 'selection not observed' : ''),
        })
      })
    },
  },
  {
    id: 'paste',
    name: 'paste（含剪贴板副作用）',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      const clipBefore = captureClipboard()
      let restoreRes = { restored: false, reason: 'not attempted' }
      try {
        return await withFixture(ctx, 'wpf', async (fx) => {
          const q = await waitQuiet(2600, 8000)
          if (!q.ok) return passFail(false, { verdict: 'ENV', details: { quiet: q }, error: `desktop input not quiet (idleMs=${q.idle})` })
          if (arm === 'official') {
            const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __app = globalThis.__cmpApp;
const __act = await __app.activate();
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __line = __tree.split('\\n').find((l) => l.includes('automationId="Input"'));
if (!__line) throw new Error('Input not found');
const __id = __line.match(/\\[([^\\]]+)\\]/)[1];
const __click = await __win.click(__id, { useSystemInput: true });
const __paste = await __win.paste('PASTE-OK').catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ activate: __act, click: __click, paste: __paste }));
`, 'paste')
            await fx.waitState((s) => String(s.text || '').includes('PASTE-OK'), 4000)
            await delay(300)
            const st = fx.readState()
            const oracleOk = String(st?.text || '').includes('PASTE-OK')
            const clickWitnessOk = Number(st?.inputMouseDowns) === 1
              && Math.abs(Number(st?.inputPosX) - 290) <= 15 && Math.abs(Number(st?.inputPosY) - 14) <= 15
            return passFail(r.ok && !r.parsed?.paste?.error && oracleOk && clickWitnessOk, {
              ms: r.ms,
              oracle: { text: st?.text, containsMarker: oracleOk, focus: st?.focus, inputMouseDowns: st?.inputMouseDowns, clickPos: [st?.inputPosX, st?.inputPosY], clickWitnessOk },
              details: { activate: r.parsed?.activate, click: r.parsed?.click, paste: r.parsed?.paste },
              error: r.error || r.parsed?.paste?.error || (!oracleOk ? 'pasted text not observed' : (!clickWitnessOk ? 'paste click did not land at Input center' : '')),
            })
          }
          const t0 = performance.now()
          const focusBefore = String(fx.readState()?.focus || '')
          const st1 = await pObserve(ctx.plugin, fx)
          const inputEl = pluginFindElement(st1.value, 'Input')
          if (!st1.ok || !inputEl) return passFail(false, { ms: performance.now() - t0, details: { stage: 'observe' }, error: st1.error?.message || 'Input not found' })
          const act = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
          const click = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st1.value, inputEl), useSystemInput: true })
          const paste = await ctx.plugin.cua('paste', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, text: 'PASTE-OK' })
          const ms = performance.now() - t0
          await fx.waitState((s) => String(s.text || '').includes('PASTE-OK'), 4000)
          await delay(300)
          const st = fx.readState()
          const oracleOk = String(st?.text || '').includes('PASTE-OK')
          const clickWitnessOk = Number(st?.inputMouseDowns) === 1
            && Math.abs(Number(st?.inputPosX) - 290) <= 15 && Math.abs(Number(st?.inputPosY) - 14) <= 15
          return passFail(act.ok && click.ok && paste.ok && oracleOk && clickWitnessOk, {
            ms,
            oracle: { text: st?.text, containsMarker: oracleOk, focusBefore, focus: st?.focus, inputMouseDowns: st?.inputMouseDowns, clickPos: [st?.inputPosX, st?.inputPosY], clickWitnessOk, clipboardOverwritten: paste.value?.clipboardOverwritten === true },
            details: { activate: act.ok ? act.value : act.error?.message, click: click.ok ? click.value : click.error?.message, paste: paste.ok ? paste.value : paste.error?.message },
            error: firstError(act, click, paste) || (!oracleOk ? 'pasted text not observed' : (!clickWitnessOk ? `paste click witness mismatch (downs=${st?.inputMouseDowns}, pos=${st?.inputPosX},${st?.inputPosY})` : '')),
          })
        })
      } finally {
        restoreRes = restoreClipboard(clipBefore)
        cleanupLog.clipboardRestores.push({ arm, ...restoreRes })
      }
    },
  },
  {
    id: 'show_activate',
    name: 'show 恢复 / activate 前台',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') await ctx.official.select(fx)
        windowAction(fx.state.hwnd, 'minimize')
        await fx.waitState((s) => s.minimized === true, 3000)
        await delay(250)
        const infoMin = getWindowInfo(fx.state.hwnd)
        if (!infoMin.iconic) {
          return passFail(false, { verdict: 'ENV', oracle: infoMin, details: { stage: 'prepare minimize' }, error: 'fixture did not minimize' })
        }
        let showRes, showMs
        if (arm === 'official') {
          const r = await ctx.official.runCode(`
const __win = globalThis.__cmpWin;
const __show = await __win.show().catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ show: __show }));
`, 'show')
          showRes = r.parsed?.show; showMs = r.ms
        } else {
          const t0 = performance.now()
          const r = await ctx.plugin.cua('show', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
          showMs = performance.now() - t0
          showRes = r.ok ? r.value : { error: r.error?.message }
        }
        await fx.waitState((s) => s.minimized === false, 3000)
        await delay(350)
        const infoShow = getWindowInfo(fx.state.hwnd)
        const stShow = fx.readState()
        const restored = infoShow.iconic === false && stShow?.minimized === false
        let actRes, actMs
        if (arm === 'official') {
          const r = await ctx.official.runCode(`
const __app = globalThis.__cmpApp;
const __act = await __app.activate().catch((e) => ({ error: String(e && e.message || e) }));
inspect('RESULT:' + JSON.stringify({ activate: __act }));
`, 'activate')
          actRes = r.parsed?.activate; actMs = r.ms
        } else {
          const t0 = performance.now()
          const r = await ctx.plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
          actMs = performance.now() - t0
          actRes = r.ok ? r.value : { error: r.error?.message }
        }
        await delay(500)
        const fgAfter = safe(getForegroundWindow, null)
        const activateOk = Boolean(actRes && !actRes.error) && fgAfter === fx.state.hwnd
        const ok = restored && activateOk
        const fgDenied = !ok && isForegroundDenied(activateOk ? '' : actRes, `${showRes?.error || ''}`)
        return passFail(ok, {
          verdict: fgDenied ? 'ENV' : null,
          ...(fgDenied ? { envKind: 'foreground_lock' } : {}),
          ms: showMs + actMs,
          oracle: { minimizedBefore: infoMin.iconic, restored, foregroundAfterActivate: fgAfter, fixtureForeground: fgAfter === fx.state.hwnd },
          details: { show: showRes, showMs: round1(showMs), activate: actRes, activateMs: round1(actMs), icons: { afterShow: infoShow.iconic } },
          error: (!restored ? 'show did not restore window' : (!activateOk ? `activate did not make fixture foreground (fg=${fgAfter})` : '')),
        })
      })
    },
  },
  {
    id: 'error_semantics',
    name: '失败/错误语义',
    fixture: 'wpf',
    async run({ arm, ctx }) {
      return withFixture(ctx, 'wpf', async (fx) => {
        if (arm === 'official') {
          const r = await officialSelectAndRun(ctx, fx, `
const __win = globalThis.__cmpWin;
const __tree = await __win.getAccessibilityTree({ maxElements: 300 });
const __out = { treeNodes: __tree.split('\\n').filter((l) => /^\\s*-\\s*\\[/.test(l)).length };
try { __out.invalidInvoke = await __win.invoke('999/999/999'); } catch (__e) { __out.invalidInvokeError = String(__e && __e.message || __e); }
try { __out.invalidAction = await __win.performAction('999/999/999', 'Bogus.Nope'); } catch (__e) { __out.invalidActionError = String(__e && __e.message || __e); }
try { __out.invalidClick = await __win.click([], {}); } catch (__e) { __out.invalidClickError = String(__e && __e.message || __e); }
inspect('RESULT:' + JSON.stringify(__out));
`, 'error semantics')
          await delay(300)
          const st = fx.readState()
          const anyStructured = (o) => o && (o.error || o.invalidInvokeError || o.invalidActionError || o.invalidClickError || o.dispatched === false || (o.invalidInvoke && o.invalidInvoke.dispatched === false))
          const refused = Boolean(r.parsed && (r.parsed.invalidInvokeError || r.parsed.invalidInvoke?.dispatched === false || r.parsed.invalidActionError || r.parsed.invalidClickError))
          const unchanged = st?.text === 'SEED' && st?.submits === 0 && st?.clicks === 0
          const closed = await closedWindowRefusal(arm, ctx)
          const ok = refused && unchanged && closed.refused
          return passFail(ok, {
            ms: r.ms, oracle: { refused, stateUnchanged: unchanged, closedWindowRefused: closed.refused, text: st?.text, submits: st?.submits, clicks: st?.clicks },
            details: { live: r.parsed, closedWindow: closed },
            error: r.error || (!refused ? 'no structured refusal' : (!unchanged ? 'state mutated' : (!closed.refused ? 'closed window was not refused' : ''))),
          })
        }
        const st1 = await pObserve(ctx.plugin, fx)
        const snap = st1.value
        const badInvoke = snap ? await ctx.plugin.cua('invoke', { appHandle: pluginHandle(fx), elementId: `${snap.snapshotId}:9999`, snapshotId: snap.snapshotId }) : { ok: false, error: { message: 'observe failed' }, ms: 0 }
        const unknown = await ctx.plugin.cua('definitelyNotAMethod', {})
        const badClick = await ctx.plugin.cua('click', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, x: 'bad', y: 'bad' })
        await delay(300)
        const st = fx.readState()
        const refused = [badInvoke, unknown, badClick].every((r) => !r.ok || (r.value && r.value.ok === false))
        const unchanged = st?.text === 'SEED' && st?.submits === 0 && st?.clicks === 0
        const closed = await closedWindowRefusal(arm, ctx)
        const ok = refused && unchanged && closed.refused
        return passFail(ok, {
          ms: (badInvoke.ms || 0) + (unknown.ms || 0) + (badClick.ms || 0),
          oracle: { refused, stateUnchanged: unchanged, closedWindowRefused: closed.refused, text: st?.text, submits: st?.submits, clicks: st?.clicks },
          details: {
            invalidInvoke: badInvoke.ok ? badInvoke.value : badInvoke.error?.message,
            unknownMethod: unknown.ok ? unknown.value : unknown.error?.message,
            badClick: badClick.ok ? badClick.value : badClick.error?.message,
            closedWindow: closed,
          },
          error: !refused ? 'one or more invalid calls were not refused' : (!unchanged ? 'state mutated' : (!closed.refused ? 'closed window was not refused' : '')),
        })
      })
    },
  },
]

async function main() {
  const selected = CASES_ARG === 'all'
    ? CASES
    : CASES.filter((c) => CASES_ARG.split(',').map((s) => s.trim()).includes(c.id))
  if (!selected.length) throw new Error(`no cases match ${CASES_ARG}`)
  const helperExe = copyHelperToTemp(workRoot)
  overall.helperCopied = Boolean(helperExe)
  const plugin = await createPluginAdapter({}, { rootDir: ROOT, label: 'main' })
  const pluginGap = await createPluginAdapter({ inputGapMs: 5000 }, { rootDir: ROOT, label: 'gap' })
  overall.pluginConfig = plugin.config
  overall.pluginGapConfig = pluginGap.config
  const ctx = {
    official: await createOfficialClient({ rootWork: workRoot, helperExe, name: 'main' }),
    plugin,
    officialGap: null,
    pluginGap,
  }
  const report = { ...overall, startedAt: new Date().toISOString(), cases: [], cleanup: cleanupLog }
  const finish = async () => {
    if (ctx.officialGap) report.officialGapClose = await ctx.officialGap.close()
    report.officialClose = await ctx.official.close()
    report.cleanup = { ...cleanupLog, fixturesClosed: ctx.fixturesClosed || 0, cleanupFailures: ctx.cleanupFailures || 0 }
    report.finishedAt = new Date().toISOString()
    mkdirSync(dirname(REPORT_PATH), { recursive: true })
    writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
    if (!KEEP_WORK) { try { rmSync(workRoot, { recursive: true, force: true }) } catch {} }
  }
  try {
    if (ARMS.includes('official') || (ARMS.includes('plugin') && selected.some((c) => c.id === 'input_gap'))) {
      // input_gap 需要独立的官方高 inputGap 配置；延迟创建以缩短普通用例启动时间。
      if (selected.some((c) => c.id === 'input_gap') && ARMS.includes('official')) {
        ctx.officialGap = await createOfficialClient({
          rootWork: workRoot, helperExe, name: 'gap',
          extraProviderLines: ['inputGap:', '  useSystemInput:', '    quietForMs: 5000', '    maxWaitMs: 1000', '    events: all'],
        })
      }
    }
    for (const caseDef of selected) {
      const rec = { id: caseDef.id, name: caseDef.name, fixture: caseDef.fixture, rounds: [] }
      console.log(`\n=== ${caseDef.id} — ${caseDef.name} ===`)
      for (let round = 1; round <= ROUNDS; round++) {
        const order = round % 2 === 1 ? ['official', 'plugin'] : ['plugin', 'official']
        const rRec = { round, order: order.filter((a) => ARMS.includes(a)), arms: {} }
        for (const arm of rRec.order) {
          try {
            const res = await caseDef.run({ arm, round, ctx })
            if (res.verdict !== 'PASS' && res.verdict !== 'KNOWN_LIMITATION' && isForegroundDenied(res.error)) {
              res.rawVerdict = res.verdict
              res.verdict = 'ENV'
              res.envKind = res.envKind || 'foreground_lock'
            } else if (res.verdict === 'FAIL'
              && /USER_ACTIVE|FOREGROUND_CONTENDED|ACTIVITY_UNAVAILABLE|ACTIVITY_IDLE_UNKNOWN|desktop_busy/i.test(String(res.error || ''))) {
              res.rawVerdict = res.verdict
              res.verdict = 'ENV'
              res.envKind = res.envKind || 'activity_contention'
            }
            rRec.arms[arm] = res
            const msTxt = res.ms !== null && res.ms !== undefined ? ` ${res.ms}ms` : ''
            console.log(`  r${round} ${arm.padEnd(8)} ${res.verdict}${msTxt}${res.error ? ' — ' + String(res.error).slice(0, 180) : ''}`)
          } catch (err) {
            rRec.arms[arm] = passFail(false, { error: errText(err?.stack || err) })
            console.log(`  r${round} ${arm.padEnd(8)} FAIL (exception) — ${errText(err).slice(0, 220)}`)
          }
        }
        rec.rounds.push(rRec)
      }
      rec.summary = {}
      for (const arm of ARMS) {
        const results = rec.rounds.map((r) => r.arms[arm]).filter(Boolean)
        const count = (v) => results.filter((r) => r.verdict === v).length
        const pass = count('PASS')
        const fail = count('FAIL')
        const env = count('ENV')
        const known = count('KNOWN_LIMITATION')
        rec.summary[arm] = {
          pass, fail, env, knownLimitation: known,
          verdict: fail > 0 ? 'FAIL' : (env > 0 ? 'ENV' : (known > 0 ? 'KNOWN_LIMITATION' : 'PASS')),
          times: summarizeTimes(results.map((r) => r.ms)),
        }
      }
      report.cases.push(rec)
    }
  } finally {
    await finish()
  }
  // 摘要
  console.log(`\n=== SUMMARY (${REPORT_PATH}) ===`)
  let strictFail = false
  let strictEnv = false
  for (const c of report.cases) {
    const parts = ARMS.map((arm) => {
      const s = c.summary[arm]
      if (s.fail > 0) strictFail = true
      if (s.env > 0) strictEnv = true
      const total = s.pass + s.fail + s.env + (s.knownLimitation || 0)
      return `${arm}=${s.verdict}(${s.pass}/${total} pass, fail=${s.fail}, env=${s.env}, known=${s.knownLimitation || 0}, med=${s.times.medianMs}ms)`
    })
    console.log(`${c.id.padEnd(18)} ${parts.join('  ')}`)
  }
  const cleanupFailures = Number(report.cleanup.cleanupFailures || 0)
  if (cleanupFailures > 0) strictFail = true
  console.log(`fixtures closed=${report.cleanup.fixturesClosed} forced=${report.cleanup.fixtures.filter((f) => f.forcedExactPid).length} cleanupFailures=${cleanupFailures} clipboardRestores=${JSON.stringify(report.cleanup.clipboardRestores)}`)
  // 持久 MCP 子进程会保持事件循环；探针显式收尾。
  const { stopDefaultTransport } = await import('../lib/driver/transport.js')
  stopDefaultTransport('compare probe complete')
  process.exit(STRICT ? (strictFail ? 1 : (strictEnv ? 2 : 0)) : 0)
}

main().catch((err) => {
  console.error('PROBE FATAL', err?.stack || err)
  process.exit(1)
})
