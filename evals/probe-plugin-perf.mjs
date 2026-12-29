/**
 * probe-plugin-perf.mjs —— 本插件默认配置 vs 消融配置的延迟/驱动调用分解探针（不进入 npm 包）。
 *
 * 目的：在自建 WPF fixture 上对比真实默认配置（passwordScan:auto、actionGuard:on、
 * observeDedup:summary、maxElements:120、ptcBridge:off）与历史对比消融配置
 * （COMPARE_PLUGIN_CONFIG：passwordScan/auth/observeDedup off、ptcBridge:on）的实际延迟，
 * 并验证精确一次副作用（submits=1 / clicks=1）。`--instrument` 时通过临时轨迹文件统计
 * 每次驱动调用（tool/dur），计时基线与调用分解分开运行，避免轨迹写盘影响延迟数字。
 *
 * 用法：
 *   node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/cu-plugin-perf.json
 *   node evals/probe-plugin-perf.mjs --profiles default --rounds 1 --instrument --out %TEMP%/cu-plugin-perf-calls.json
 *   node evals/probe-plugin-perf.mjs --profiles fast-image,fast-brief,fast-batch,fast-preset --rounds 3
 * 快速模式候选（E1/E2/E3 确定性测量；不改产品默认）：
 *   fast-image  = 默认 + imageDedup:auto
 *   fast-brief  = 默认 + observeDedup:brief
 *   fast-batch  = 默认 + batchMode:on（仅跑 batch_three）
 *   fast-preset = 默认 + imageDedup:auto + batchMode:on
 * 每个 run 的 details.toolCalls 记录工具名、耗时、结果字符、元素数、图片字节/跳过等观察负载指标；
 * --instrument 时 driver 汇总额外记录按工具耗时与 get_window_state 元素/截图计数。
 * 报告默认写 %TEMP%/cu-plugin-perf-<stamp>.json；fixture 只按精确 HWND 关闭，不按进程名杀。
 * 退出：0 全部 PASS 且清理完成；1 有 FAIL/清理失败/致命错误（默认 ENV 也非零）；
 *       --strict-env：FAIL→1、仅 ENV→2。
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  createPluginAdapter, pluginFindElement, pluginElementParams, COMPARE_PLUGIN_CONFIG,
} from './lib/cu-compare-plugin.mjs'
import {
  startFixture, newStamp, summarizeTimes, getElementMetrics, captureClipboard, restoreClipboard, getForegroundWindow,
} from './lib/cu-compare-fixture.mjs'
import { trajectoryStop } from '../lib/trajectory.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
// 探针自己控制轨迹开关；忽略外部 DSH_CU_TRAJECTORY_FILE，避免计时/调用分解被环境污染。
delete process.env.DSH_CU_TRAJECTORY_FILE
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const PROFILES = String(val('profiles', 'default,ablation')).split(',').map((s) => s.trim()).filter(Boolean)
const CASES_ARG = val('cases', 'all')
const INSTRUMENT = argv.includes('--instrument')
const STRICT_ENV = argv.includes('--strict-env')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const DEFAULT_OUT = join(tmpdir(), `cu-plugin-perf-${STAMP}.json`)
const OUT_PATH = resolve(val('out', DEFAULT_OUT))

// 产品默认配置（对应 lib/config.js 默认值；只写需要显式覆盖 COMPARE_PLUGIN_CONFIG 的键）。
const DEFAULT_CONFIG = {
  surfaceMode: 'dispatcher',
  ttlMs: 60000,
  maxElements: 120,
  deliveryMode: 'auto',
  nativeImage: 'auto',
  passwordScan: 'auto',
  actionGuard: 'on',
  observeDedup: 'summary',
  inputGapMs: 0,
  cursorMotion: 'auto',
  ptcBridge: 'off',
}
const ABLATION_CONFIG = { ...COMPARE_PLUGIN_CONFIG }
// 快速模式候选配置（零 schema 变更、非默认；nativeImage 保持 auto，compact 当前驱动必失败）。
const FAST_IMAGE_CONFIG = { ...DEFAULT_CONFIG, imageDedup: 'auto' }
const FAST_BRIEF_CONFIG = { ...DEFAULT_CONFIG, observeDedup: 'brief' }
const FAST_BATCH_CONFIG = { ...DEFAULT_CONFIG, batchMode: 'on' }
const FAST_PRESET_CONFIG = { ...DEFAULT_CONFIG, imageDedup: 'auto', batchMode: 'on' }

const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)
const errText = (r) => {
  if (!r) return ''
  if (r.error) return String(r.error.message || r.error).slice(0, 600)
  if (r.value && r.value.ok === false) return String(r.value.result || r.value.error || '').slice(0, 600)
  return ''
}
const result = (ok, ms, oracle, details, error = '') => ({
  verdict: ok ? 'PASS' : 'FAIL',
  ms: round1(ms),
  oracle,
  details,
  ...(error && !ok ? { error: String(error).slice(0, 800) } : {}),
})

/** 已知环境抖动（仅显式白名单）：标记 ENV 但保留 rawVerdict/错误；--strict-env 下仍非零。 */
function classifyEnvKind(error) {
  const text = String(error || '')
  if (!text) return null
  if (/text_delivery_stalled/i.test(text)) return 'text_delivery_stalled'
  if (/fixture did not start|fixture.*start(?:up)?\s*(?:timeout|failed)|fixture startup/i.test(text)) return 'fixture_startup'
  if (/list_apps.*timeout|list_windows.*timeout|timeout after 30000ms/i.test(text)) return 'driver_timeout'
  if (/daemon(?:\s+is)?\s+not\s+running|守护进程未运行/i.test(text)) return 'driver_daemon'
  if (/FOREGROUND_DENIED|Windows refused foreground access/i.test(text)) return 'foreground_lock'
  if (/cua-driver mcp not ready/i.test(text)) return 'driver_not_ready'
  return null
}

/** 从工具返回值提取观察负载指标（兼容 screen_observe / computer_do / PTC 返回形态）。 */
function valueStats(value) {
  if (!value || typeof value !== 'object') {
    return { resultChars: typeof value === 'string' ? value.length : 0 }
  }
  const text = typeof value.result === 'string' ? value.result : ''
  const out = { resultChars: text.length }
  if (Array.isArray(value.elements)) out.elements = value.elements.length
  const mode = value.effectiveMode ?? value.mode
  if (typeof mode === 'string') out.mode = mode
  if (value.snapshotId !== undefined) out.hasSnapshot = Boolean(value.snapshotId)
  if (value.imageSkipped === true) out.imageSkipped = true
  if (typeof value.imageHash === 'string' && value.imageHash) out.imageHash = value.imageHash.slice(0, 12)
  const image = value.image
  if (image && typeof image === 'object') {
    if (Number.isFinite(Number(image.bytes))) out.imageBytes = Number(image.bytes)
    if (Number.isFinite(Number(image.width))) out.imageWidth = Number(image.width)
    if (Number.isFinite(Number(image.height))) out.imageHeight = Number(image.height)
  }
  if (value.changes && typeof value.changes === 'object') {
    out.changed = value.changes.changed ?? null
    if (typeof value.changes.summary === 'string') out.changeSummaryChars = value.changes.summary.length
  }
  if (typeof value.totalElementCount === 'number') out.totalElementCount = value.totalElementCount
  if (typeof value.shownElementCount === 'number') out.shownElementCount = value.shownElementCount
  if (value.truncated === true) out.truncated = true
  return out
}

function makeCtx() {
  return { cleanup: { fixtures: [], clipboardRestores: [], cleanupFailures: 0 } }
}

async function withFixture(ctx, kind, fn) {
  const fx = await startFixture({ kind })
  try {
    return await fn(fx)
  } finally {
    const closeRes = await fx.close()
    ctx.cleanup.fixtures.push({ kind, title: fx.title, ...closeRes })
    if (!closeRes.closed || closeRes.forcedExactPid || closeRes.hwndAlive) ctx.cleanup.cleanupFailures++
  }
}

const pluginHandle = (fx) => `pid:${fx.state.pid}`
function frameFileHash(path) {
  try {
    if (typeof path !== 'string' || !path || !existsSync(path)) return null
    const st = statSync(path)
    if (!st.isFile() || st.size <= 0) return null
    return createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 24)
  } catch { return null }
}

async function observeAx(plugin, fx, extra = {}) {
  return plugin.callTool('screen_observe', { window: fx.title, ...extra })
}

async function waitAx(plugin, fx, pred, timeoutMs = 4000) {
  const until = Date.now() + timeoutMs
  let last = null
  while (Date.now() < until) {
    last = await plugin.callTool('screen_observe', { window: fx.title, force: true })
    if (last.ok && pred(last.value || {})) return last
  }
  return last
}

const CASES = {
  async ax_full(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const r = await observeAx(plugin, fx)
      const els = Array.isArray(r.value?.elements) ? r.value.elements : []
      const labels = new Set(els.map((e) => String(e.label || '')))
      const ok = r.ok === true && labels.has('Input') && labels.has('Submit') && labels.has('ClickMe')
      return result(ok, r.ms, {
        elements: els.length,
        hasInput: labels.has('Input'), hasSubmit: labels.has('Submit'), hasClickMe: labels.has('ClickMe'),
        mode: r.value?.effectiveMode ?? r.value?.mode ?? null,
        snapshotId: Boolean(r.value?.snapshotId),
      }, { textChars: String(r.value?.result || '').length }, errText(r))
    })
  },

  async ax_repeat(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const r1 = await observeAx(plugin, fx)
      const r2 = await observeAx(plugin, fx)
      const ok = r1.ok === true && r2.ok === true
      return result(ok, r1.ms + r2.ms, { firstOk: r1.ok, secondOk: r2.ok }, {
        firstMs: r1.ms, secondMs: r2.ms,
        firstChars: String(r1.value?.result || '').length,
        secondChars: String(r2.value?.result || '').length,
        secondHasElements: Array.isArray(r2.value?.elements) && r2.value.elements.length > 0,
      }, errText(r1) || errText(r2))
    })
  },

  async native_screenshot(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const r = await observeAx(plugin, fx, { mode: 'native' })
      const v = r.value || {}
      const image = v.image || null
      const imageBytes = Number(image?.bytes ?? image?.size ?? (v.bytes ?? 0)) || 0
      const fileOk = typeof v.screenshotFile === 'string' && v.screenshotFile
        && existsSync(v.screenshotFile) && statSync(v.screenshotFile).size > 0
      const hasBytes = imageBytes > 0 || fileOk
      const ok = r.ok === true && hasBytes
      return result(ok, r.ms, {
        mode: v.effectiveMode ?? v.mode ?? null,
        hasImage: Boolean(image),
        imageBytes,
        screenshotFile: Boolean(v.screenshotFile),
        fileOk,
        elements: Array.isArray(v.elements) ? v.elements.length : 0,
      }, { textChars: String(v.result || '').length }, errText(r) || (!ok ? 'native observe returned no image bytes/file' : ''))
    })
  },

  async element_actions(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const obs = await observeAx(plugin, fx)
      const inputEl = pluginFindElement(obs.value, 'Input')
      if (!obs.ok || !inputEl) {
        return result(false, performance.now() - t0, { observeOk: obs.ok, foundInput: Boolean(inputEl) }, { stage: 'observe' }, errText(obs) || 'Input not found')
      }
      const sv = await plugin.callTool('computer_set_value', {
        element: inputEl.index, snapshot_id: obs.value.snapshotId, value: 'ELEM-1',
      })
      await fx.waitState((s) => s.text === 'ELEM-1', 3000)
      const obs2 = await observeAx(plugin, fx)
      const submitEl = pluginFindElement(obs2.value, 'Submit')
      const inv = submitEl
        ? await plugin.callTool('computer_click', { element: submitEl.index, snapshot_id: obs2.value.snapshotId })
        : { ok: false, ms: 0, error: { message: 'Submit not found' } }
      const ms = performance.now() - t0
      await fx.waitState((s) => s.submits >= 1, 5000)
      await delay(350)
      const st = fx.readState()
      const oracleOk = st?.text === 'ELEM-1' && st?.submits === 1 && st?.status === 'SUBMITTED:ELEM-1'
      return result(sv.ok && inv.ok && oracleOk, ms, {
        text: st?.text, submits: st?.submits, status: st?.status, expectedSubmits: 1,
      }, {
        observeMs: obs.ms, setValueMs: sv.ms, observe2Ms: obs2.ms, clickMs: inv.ms,
        setValueOk: sv.ok, clickOk: inv.ok,
      }, errText(sv) || errText(inv) || (!oracleOk ? `oracle mismatch (submits=${st?.submits}, text=${st?.text})` : ''))
    })
  },

  async background_click(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const obs = await observeAx(plugin, fx)
      const el = pluginFindElement(obs.value, 'ClickMe')
      if (!obs.ok || !el) {
        return result(false, performance.now() - t0, { observeOk: obs.ok, foundClickMe: Boolean(el) }, { stage: 'observe' }, errText(obs) || 'ClickMe not found')
      }
      const click = await plugin.callTool('computer_click', { element: el.index, snapshot_id: obs.value.snapshotId })
      const ms = performance.now() - t0
      await fx.waitState((s) => s.clicks >= 1, 4000)
      await delay(400)
      const st = fx.readState()
      const oracleOk = st?.clicks === 1
      return result(click.ok && oracleOk, ms, { clicks: st?.clicks, expectedClicks: 1 }, {
        observeMs: obs.ms, clickMs: click.ms, clickOk: click.ok,
      }, errText(click) || (!oracleOk ? `clicks=${st?.clicks}` : ''))
    })
  },

  async background_text(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const obs = await observeAx(plugin, fx)
      const inputEl = pluginFindElement(obs.value, 'Input')
      if (!obs.ok || !inputEl) {
        return result(false, performance.now() - t0, { observeOk: obs.ok, foundInput: Boolean(inputEl) }, { stage: 'observe' }, errText(obs) || 'Input not found')
      }
      const stBefore = fx.readState()
      const click = await plugin.callTool('computer_click', { element: inputEl.index, snapshot_id: obs.value.snapshotId })
      const type = await plugin.callTool('computer_type', { text: 'BG-OK' })
      const key = await plugin.callTool('computer_key', { key: 'a' })
      const ms = performance.now() - t0
      await fx.waitState((s) => String(s.text || '').includes('BG-OK'), 3000)
      await delay(350)
      const st = fx.readState()
      const typeOk = String(st?.text || '').includes('BG-OK')
      const keyDelta = Number(st?.keyEvents || 0) - Number(stBefore?.keyEvents ?? 0)
      const keyOk = keyDelta === 1 && /^A$/i.test(String(st?.lastKey || ''))
      return result(click.ok && type.ok && key.ok && typeOk && keyOk, ms, {
        typeOk, keyOk, keyDelta, text: st?.text, keyEvents: st?.keyEvents, lastKey: st?.lastKey,
      }, {
        observeMs: obs.ms, clickMs: click.ms, typeMs: type.ms, keyMs: key.ms,
      }, errText(click) || errText(type) || errText(key) || (!typeOk ? 'text not observed' : (!keyOk ? `key event mismatch (delta=${keyDelta}, lastKey=${st?.lastKey})` : '')))
    })
  },

  async coordinate_click(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const metrics = getElementMetrics(fx.state.hwnd, 'ClickMe')
      if (!metrics?.found || !metrics.centerX || !metrics.window?.width) {
        return result(false, 0, { metrics }, { stage: 'metrics' }, 'could not read ClickMe bounds')
      }
      const relX = Math.max(0, Math.min(999, Math.round((metrics.centerX - metrics.window.x) / metrics.window.width * 1000)))
      const relY = Math.max(0, Math.min(999, Math.round((metrics.centerY - metrics.window.y) / metrics.window.height * 1000)))
      const t0 = performance.now()
      const obs = await observeAx(plugin, fx)
      if (!obs.ok) return result(false, performance.now() - t0, { observeOk: false }, { stage: 'observe' }, errText(obs))
      const act = await plugin.callTool('computer_activate', { window_id: fx.state.hwnd, pid: fx.state.pid })
      const click = await plugin.callTool('computer_click', { x: relX, y: relY, relative: true, foreground: true })
      const ms = performance.now() - t0
      await fx.waitState((s) => s.clicks >= 1, 5000)
      await delay(400)
      const st = fx.readState()
      const posOk = Number(st?.clickMeDowns) === 1
        && Math.abs(Number(st?.clickMePos1X) - 60) <= 10 && Math.abs(Number(st?.clickMePos1Y) - 16) <= 10
      const oracleOk = st?.clicks === 1 && posOk
      return result(act.ok && click.ok && oracleOk, ms, {
        clicks: st?.clicks, expectedClicks: 1, relX, relY, posOk,
        clickDowns: st?.clickMeDowns, clickPos: [st?.clickMePos1X, st?.clickMePos1Y],
      }, {
        observeMs: obs.ms, activateMs: act.ms, clickMs: click.ms,
        clickResult: click.ok ? click.value?.result : undefined,
      }, errText(act) || errText(click) || (!oracleOk ? (!posOk ? `click position off center (${st?.clickMePos1X},${st?.clickMePos1Y})` : `clicks=${st?.clicks}`) : ''))
    })
  },

  async ptc_getState(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const r = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      const v = r.value || {}
      const tree = String(v.tree || '')
      const els = Array.isArray(v.elements) ? v.elements : []
      const hasName = (n) => els.some((e) => String(e.label || e.name || '') === n)
        || new RegExp('(?:automationId|name|Label)="' + n + '"|"label":\\s*"' + n + '"').test(tree)
      const ok = r.ok === true && Boolean(v.snapshotId) && hasName('Input') && hasName('Submit')
      return result(ok, r.ms, {
        snapshotId: Boolean(v.snapshotId), treeChars: tree.length,
        elements: Array.isArray(v.elements) ? v.elements.length : 0,
        windows: Array.isArray(v.windows) ? v.windows.length : 0,
      }, {}, errText(r))
    })
  },

  async ptc_click(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const st = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      const el = pluginFindElement(st.value, 'ClickMe')
      if (!st.ok || !el) return result(false, performance.now() - t0, { foundClickMe: Boolean(el) }, { stage: 'getState' }, errText(st) || 'ClickMe not found')
      const click = await plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st.value, el) })
      const ms = performance.now() - t0
      await fx.waitState((s) => s.clicks >= 1, 4000)
      await delay(350)
      const state = fx.readState()
      const oracleOk = state?.clicks === 1
      return result(click.ok && oracleOk, ms, { clicks: state?.clicks, expectedClicks: 1 }, {
        getStateMs: st.ms, clickMs: click.ms,
      }, errText(click) || (!oracleOk ? `clicks=${state?.clicks}` : ''))
    })
  },

  async ptc_typeText(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const st = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      if (!st.ok) return result(false, performance.now() - t0, { getStateOk: false }, { stage: 'getState' }, errText(st))
      // WPF fixture 以 ShowActivated=false 启动；先显式激活并等待前台归属，
      // 避免 Windows 前台锁/焦点竞争把 0.52 driver 的文本读回确认变成假阴性。
      const act = await plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      let fg = null
      for (let i = 0; i < 20; i++) {
        await delay(100)
        fg = getForegroundWindow()
        if (fg === fx.state.hwnd) break
      }
      if (act.ok && fg !== fx.state.hwnd) await plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      await delay(250)
      const typed = await plugin.cua('typeText', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, text: 'PTC-OK' })
      const ms = performance.now() - t0
      await fx.waitState((s) => String(s.text || '').includes('PTC-OK'), 4000)
      await delay(300)
      const state = fx.readState()
      const oracleOk = String(state?.text || '').includes('PTC-OK')
      return result(typed.ok && oracleOk, ms, {
        containsMarker: oracleOk, text: state?.text,
        activateOk: act.ok, foregroundAfterActivate: fg === fx.state.hwnd,
      }, {
        getStateMs: st.ms, activateMs: act.ms, typeMs: typed.ms,
      }, errText(act) || errText(typed) || (!oracleOk ? 'typed text not observed' : ''))
    })
  },

  async ptc_selectText(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const st = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      const inputEl = pluginFindElement(st.value, 'Input')
      if (!st.ok || !inputEl) return result(false, performance.now() - t0, { foundInput: Boolean(inputEl) }, { stage: 'getState' }, errText(st) || 'Input not found')
      const sv = await plugin.cua('setValue', { appHandle: pluginHandle(fx), ...pluginElementParams(st.value, inputEl), value: 'ALPHA BETA GAMMA' })
      await fx.waitState((s) => s.text === 'ALPHA BETA GAMMA', 3000)
      const st2 = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      const input2 = pluginFindElement(st2.value, 'Input')
      if (!sv.ok || !st2.ok || !input2) return result(false, performance.now() - t0, { setupOk: false }, { stage: 'setup' }, errText(sv) || errText(st2) || 'Input missing after setValue')
      const act = await plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      let fg = null
      for (let i = 0; i < 20; i++) {
        await delay(100)
        fg = getForegroundWindow()
        if (fg === fx.state.hwnd) break
      }
      if (act.ok && fg !== fx.state.hwnd) await plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
      await delay(250)
      const sel = act.ok ? await plugin.cua('selectText', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, ...pluginElementParams(st2.value, input2), text: 'BETA', selectionType: 'text' }) : { ok: false, ms: 0, error: { message: 'activate failed' } }
      const ms = performance.now() - t0
      await fx.waitState((s) => s.selectedText === 'BETA' || (s.selectionStart === 6 && s.selectionLength === 4), 4000)
      await delay(250)
      const state = fx.readState()
      const oracleOk = state?.selectedText === 'BETA' || (state?.selectionStart === 6 && state?.selectionLength === 4)
      return result(sel.ok && oracleOk, ms, {
        selectedText: state?.selectedText, selectionStart: state?.selectionStart, selectionLength: state?.selectionLength,
      }, {
        setupMs: st.ms + sv.ms + st2.ms + act.ms, selectMs: sel.ms, activateOk: act.ok, foregroundAfterActivate: fg,
      }, errText(act) || errText(sel) || (!oracleOk ? 'selection not observed' : ''))
    })
  },

  async ptc_paste(plugin, ctx) {
    const clipBefore = captureClipboard()
    try {
      return await withFixture(ctx, 'wpf', async (fx) => {
        const t0 = performance.now()
        const st = await plugin.cua('getState', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const inputEl = pluginFindElement(st.value, 'Input')
        if (!st.ok || !inputEl) return result(false, performance.now() - t0, { foundInput: Boolean(inputEl) }, { stage: 'getState' }, errText(st) || 'Input not found')
        const act = await plugin.cua('activate', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd })
        const click = await plugin.cua('click', { appHandle: pluginHandle(fx), ...pluginElementParams(st.value, inputEl), useSystemInput: true })
        const paste = await plugin.cua('paste', { appHandle: pluginHandle(fx), windowId: fx.state.hwnd, text: 'PASTE-OK' })
        const ms = performance.now() - t0
        await fx.waitState((s) => String(s.text || '').includes('PASTE-OK'), 5000)
        await delay(300)
        const state = fx.readState()
        const clipAfter = captureClipboard()
        const oracleOk = String(state?.text || '').includes('PASTE-OK')
        const clickWitnessOk = Number(state?.inputMouseDowns) === 1
          && Math.abs(Number(state?.inputPosX) - 290) <= 15 && Math.abs(Number(state?.inputPosY) - 14) <= 15
        const clipOk = clipAfter.ok === true && String(clipAfter.text || '').includes('PASTE-OK')
        return result(act.ok && click.ok && paste.ok && oracleOk && clickWitnessOk && clipOk, ms, {
          containsMarker: oracleOk, text: state?.text, clipboardOverwritten: paste.value?.clipboardOverwritten === true,
          clickWitnessOk, inputMouseDowns: state?.inputMouseDowns, clickPos: [state?.inputPosX, state?.inputPosY], clipOk,
        }, {
          getStateMs: st.ms, activateMs: act.ms, clickMs: click.ms, pasteMs: paste.ms,
        }, errText(act) || errText(click) || errText(paste) || (!oracleOk ? 'pasted text not observed' : (!clickWitnessOk ? 'paste click did not land at Input center' : (!clipOk ? 'independent clipboard read missing PASTE-OK' : ''))))
      })
    } finally {
      const restored = restoreClipboard(clipBefore)
      ctx.cleanup.clipboardRestores.push({ ok: Boolean(clipBefore?.ok), ...restored })
    }
  },

  // 同窗口三次 native 观察：未变帧（r1/r2）按 imageDedup=auto 跳过附件；修改文本改变画面后（r3）
  // 必须重新附图片且 hash 变化。mutated/独立文件 hash 见证防止"常量 hash 跳过新帧"的假通过。
  async observe_repeat_image(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      await delay(300) // 等窗口首帧/焦点渲染稳定，避免把正常画面差异误判成去重失效
      const r1 = await observeAx(plugin, fx, { mode: 'native' })
      const r2 = await observeAx(plugin, fx, { mode: 'native', force: true })
      const v1 = r1.value || {}
      const v2 = r2.value || {}
      const auto = plugin.config?.imageDedup === 'auto'
      const firstHasImage = Boolean(v1.image)
      const secondSkipped = v2.imageSkipped === true
      const secondHasImage = Boolean(v2.image)
      const firstHash = typeof v1.imageHash === 'string' && v1.imageHash ? v1.imageHash : null
      const secondHash = typeof v2.imageHash === 'string' && v2.imageHash ? v2.imageHash : null
      const identical = Boolean(firstHash && secondHash && firstHash === secondHash)
      const fh1 = frameFileHash(v1.screenshotFile)
      const fh2 = frameFileHash(v2.screenshotFile)
      const independentRepeat = fh1 && fh2 ? (fh1 === fh2) : null
      // 修改画面：对 Input 设值（独立状态 text 变化作为见证），随后 native 观察必须反映新帧。
      const ax = await observeAx(plugin, fx)
      const inputEl = pluginFindElement(ax.value, 'Input')
      let mutated = false
      let mutateError = ''
      if (ax.ok && inputEl) {
        const sv = await plugin.callTool('computer_set_value', { element: inputEl.index, snapshot_id: ax.value.snapshotId, value: 'FRAME-CHANGE-9' })
        const stM = await fx.waitState((s) => s.text === 'FRAME-CHANGE-9', 4000)
        mutated = sv.ok === true && stM?.text === 'FRAME-CHANGE-9'
        if (!mutated) mutateError = errText(sv) || `setValue witness failed (text=${stM?.text})`
      } else {
        mutateError = errText(ax) || 'Input element not found for frame mutation'
      }
      const r3 = await observeAx(plugin, fx, { mode: 'native', force: true })
      const v3 = r3.value || {}
      const thirdSkipped = v3.imageSkipped === true
      const thirdHasImage = Boolean(v3.image)
      const thirdHash = typeof v3.imageHash === 'string' && v3.imageHash ? v3.imageHash : null
      const fh3 = frameFileHash(v3.screenshotFile)
      const hashChangedAfterMutation = Boolean(thirdHash && firstHash && thirdHash !== firstHash && (!secondHash || thirdHash !== secondHash))
      const independentChanged = fh1 && fh3 ? fh1 !== fh3 : null
      const pairRule = auto
        ? (secondSkipped === identical && secondHasImage === !identical)
        : (!secondSkipped && secondHasImage)
      const thirdRule = auto
        ? (!thirdSkipped && thirdHasImage)
        : (!thirdSkipped && thirdHasImage)
      const ok = r1.ok === true && r2.ok === true && r3.ok === true
        && firstHasImage && Boolean(firstHash && secondHash && thirdHash)
        && pairRule && mutated && hashChangedAfterMutation && independentChanged !== false
        && thirdRule
      const detail = !auto
        ? (secondSkipped || thirdSkipped ? 'imageDedup off but a frame was skipped' : '')
        : (!mutated
          ? mutateError || 'frame mutation witness failed'
          : (!hashChangedAfterMutation
            ? 'frame changed after setValue but imageHash did not change (stale/constant hash)'
            : (independentChanged === false
              ? 'independent screenshot bytes unchanged after frame mutation'
              : (!pairRule ? 'imageDedup auto repeated-frame rule mismatch' : (!thirdRule ? 'imageDedup auto skipped changed frame' : '')))))
      return result(ok, r1.ms + r2.ms + r3.ms, {
        imageDedup: plugin.config?.imageDedup || 'off',
        firstHasImage, secondSkipped, secondHasImage, identical,
        firstHash, secondHash, thirdHash,
        firstImageBytes: v1.image?.bytes ?? null, secondImageBytes: v2.image?.bytes ?? null, thirdImageBytes: v3.image?.bytes ?? null,
        mutated, thirdSkipped, thirdHasImage, hashChangedAfterMutation,
        fileHash: { first: fh1, second: fh2, third: fh3, independentRepeat, independentChanged },
        firstChars: String(v1.result || '').length, secondChars: String(v2.result || '').length, thirdChars: String(v3.result || '').length,
      }, { firstMs: r1.ms, secondMs: r2.ms, thirdMs: r3.ms, mutateMs: ax.ms }, errText(r1) || errText(r2) || errText(r3) || detail)
    })
  },

  // batchMode=on + dispatcher 路由：一次 computer_batch 完成 3 步（精确一次校验）。
  async batch_three(plugin, ctx) {
    return withFixture(ctx, 'wpf', async (fx) => {
      const t0 = performance.now()
      const obs = await observeAx(plugin, fx)
      const inputEl = pluginFindElement(obs.value, 'Input')
      const submitEl = pluginFindElement(obs.value, 'Submit')
      const clickEl = pluginFindElement(obs.value, 'ClickMe')
      if (!obs.ok || !inputEl || !submitEl || !clickEl) {
        return result(false, performance.now() - t0, {
          observeOk: obs.ok, foundInput: Boolean(inputEl), foundSubmit: Boolean(submitEl), foundClickMe: Boolean(clickEl),
        }, { stage: 'observe' }, errText(obs) || 'required element missing')
      }
      const target = 'BATCH-PERF'
      const res = await plugin.callTool('computer_do', {
        action: 'call',
        tool: 'computer_batch',
        args: {
          snapshot_id: obs.value.snapshotId,
          allow_unverified: true,
          steps: [
            { tool: 'computer_set_value', args: { element: inputEl.index, value: target } },
            { tool: 'computer_click', args: { element: submitEl.index } },
            { tool: 'computer_click', args: { element: clickEl.index } },
          ],
        },
      })
      const ms = performance.now() - t0
      await fx.waitState((s) => s.submits >= 1 && s.clicks >= 1, 5000)
      await delay(350)
      const st = fx.readState()
      const oracleOk = st?.text === target && st?.submits === 1 && st?.clicks === 1
      return result(res.ok && oracleOk, ms, {
        text: st?.text, submits: st?.submits, clicks: st?.clicks, status: st?.status,
        expected: { text: target, submits: 1, clicks: 1 },
      }, { observeMs: obs.ms, batchMs: res.ms }, errText(res) || (!oracleOk
        ? `oracle mismatch (submits=${st?.submits}, clicks=${st?.clicks}, text=${st?.text})`
        : ''))
    })
  },
}

const TOOL_CASES = ['ax_full', 'ax_repeat', 'native_screenshot', 'element_actions', 'background_click', 'background_text', 'coordinate_click']
const PTC_CASES = ['ptc_getState', 'ptc_click', 'ptc_typeText', 'ptc_selectText', 'ptc_paste']
const ALL_CASES = [...TOOL_CASES, ...PTC_CASES]
const FAST_IMAGE_CASES = ['ax_full', 'ax_repeat', 'native_screenshot', 'observe_repeat_image']
const FAST_BRIEF_CASES = ['ax_full', 'ax_repeat', 'element_actions']
const FAST_BATCH_CASES = ['batch_three']
const FAST_PRESET_CASES = ['ax_full', 'ax_repeat', 'native_screenshot', 'observe_repeat_image', 'element_actions', 'batch_three']

function selectedCases(allowed) {
  if (CASES_ARG === 'all') return allowed
  const want = new Set(CASES_ARG.split(',').map((s) => s.trim()).filter(Boolean))
  return allowed.filter((id) => want.has(id))
}

function profileSpecs(requested) {
  if (requested === 'default') {
    return [
      { key: 'default', config: DEFAULT_CONFIG, cases: selectedCases(TOOL_CASES) },
      { key: 'default-ptc', config: { ...DEFAULT_CONFIG, ptcBridge: 'on' }, cases: selectedCases(PTC_CASES) },
    ]
  }
  if (requested === 'ablation') {
    return [
      { key: 'ablation', config: ABLATION_CONFIG, cases: selectedCases(ALL_CASES) },
    ]
  }
  if (requested === 'fast-image') {
    return [{ key: 'fast-image', config: FAST_IMAGE_CONFIG, cases: selectedCases(FAST_IMAGE_CASES) }]
  }
  if (requested === 'fast-brief') {
    return [{ key: 'fast-brief', config: FAST_BRIEF_CONFIG, cases: selectedCases(FAST_BRIEF_CASES) }]
  }
  if (requested === 'fast-batch') {
    return [{ key: 'fast-batch', config: FAST_BATCH_CONFIG, cases: selectedCases(FAST_BATCH_CASES) }]
  }
  if (requested === 'fast-preset') {
    return [{ key: 'fast-preset', config: FAST_PRESET_CONFIG, cases: selectedCases(FAST_PRESET_CASES) }]
  }
  throw new Error(`unknown profile: ${requested} (expected default|ablation|fast-image|fast-brief|fast-batch|fast-preset)`)
}

function driverSummary(events) {
  const tools = {}
  const msByTool = {}
  let totalMs = 0
  let gwCalls = 0
  let gwElements = 0
  let gwScreenshots = 0
  for (const e of events) {
    if (e?.type !== 'driver') continue
    const tool = String(e.tool || 'unknown')
    tools[tool] = (tools[tool] || 0) + 1
    const dur = Number(e.dur)
    if (Number.isFinite(dur)) {
      totalMs += dur
      msByTool[tool] = round1((msByTool[tool] || 0) + dur)
    }
    if (tool === 'get_window_state') {
      gwCalls++
      const n = Number(e.elementCount)
      if (Number.isFinite(n)) gwElements += n
      if (e.screenshot === true) gwScreenshots++
    }
  }
  const count = Object.values(tools).reduce((a, b) => a + b, 0)
  return {
    count, tools, msByTool, totalMs: round1(totalMs),
    ...(gwCalls ? { getWindowState: { calls: gwCalls, elementCountSum: gwElements, screenshotCount: gwScreenshots } } : {}),
  }
}

function consumeDriverEvents(file, prevLines) {
  if (!file || !existsSync(file)) return { lineCount: prevLines, driver: { count: 0, tools: {}, msByTool: {}, totalMs: 0 } }
  const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
  const fresh = []
  for (const line of lines.slice(prevLines)) {
    try {
      const ev = JSON.parse(line)
      if (ev?.type === 'driver') fresh.push(ev)
    } catch { /* ignore malformed */ }
  }
  return { lineCount: lines.length, driver: driverSummary(fresh) }
}

async function main() {
  const overall = {
    startedAt: new Date().toISOString(),
    rounds: ROUNDS,
    instrumented: INSTRUMENT,
    profilesRequested: PROFILES,
    casesRequested: CASES_ARG,
    profiles: {},
    runs: [],
    cleanup: { fixtures: [], clipboardRestores: [], cleanupFailures: 0 },
    fatal: null,
  }
  const ctx = makeCtx()
  let fatal = null
  try {
    for (const requested of PROFILES) {
      for (const spec of profileSpecs(requested)) {
        if (!spec.cases.length) continue
        const trajFile = INSTRUMENT
          ? join(tmpdir(), `cu-plugin-perf-traj-${requested}-${spec.key}-${STAMP}-${Math.random().toString(36).slice(2, 6)}.jsonl`)
          : ''
        const overrides = trajFile ? { ...spec.config, trajectoryFile: trajFile } : spec.config
        const plugin = await createPluginAdapter(overrides, { rootDir: ROOT, label: `perf-${spec.key}` })
        const toolCalls = []
        const origCallTool = plugin.callTool.bind(plugin)
        plugin.callTool = async (name, args = {}, opts = {}) => {
          const r = await origCallTool(name, args, opts)
          toolCalls.push({ tool: name, ms: r.ms, ok: r.ok === true, ...valueStats(r.value) })
          return r
        }
        const origCua = plugin.cua.bind(plugin)
        plugin.cua = async (method, params = {}) => {
          const r = await origCua(method, params)
          toolCalls.push({ tool: `computer_cua.${method}`, ms: r.ms, ok: r.ok === true, ...valueStats(r.value) })
          return r
        }
        const profileOut = overall.profiles[spec.key] || { requested, config: plugin.config, cases: {}, instrumented: INSTRUMENT }
        overall.profiles[spec.key] = profileOut
        let lineCount = 0
        for (const caseId of spec.cases) {
          const fn = CASES[caseId]
          if (!fn) throw new Error(`unknown case: ${caseId}`)
          for (let round = 1; round <= ROUNDS; round++) {
            const before = lineCount
            toolCalls.length = 0
            let rec
            try {
              rec = await fn(plugin, ctx)
            } catch (err) {
              rec = result(false, 0, null, {}, `exception: ${String(err?.message || err).slice(0, 500)}`)
            }
            const calls = toolCalls.splice(0, toolCalls.length)
            if (calls.length) rec.details = { ...(rec.details || {}), toolCalls: calls }
            if (rec.verdict !== 'PASS') {
              const envKind = classifyEnvKind(rec.error)
              if (envKind) {
                rec.rawVerdict = rec.verdict
                rec.verdict = 'ENV'
                rec.envKind = envKind
              }
            }
            let driver = null
            if (INSTRUMENT) {
              const consumed = consumeDriverEvents(trajFile, before)
              lineCount = consumed.lineCount
              driver = consumed.driver
              rec.details = { ...(rec.details || {}), driver }
            }
            const run = { profile: spec.key, requested, config: plugin.config, caseId, round, ...rec }
            overall.runs.push(run)
            const bucket = profileOut.cases[caseId] || { caseId, ms: [], verdicts: [], drivers: [] }
            bucket.ms.push(rec.ms)
            bucket.verdicts.push(rec.verdict)
            if (driver) bucket.drivers.push(driver)
            profileOut.cases[caseId] = bucket
            console.log(`${rec.verdict} ${spec.key} ${caseId} r${round} ${rec.ms}ms${driver ? ` drivers=${driver.count} ${JSON.stringify(driver.tools)}` : ''}${rec.error ? ` — ${rec.error}` : ''}`)
          }
        }
        // 清理本 profile 的持久 helper / 锁存（避免 password/UIA sidecar 残留到下一个 profile）。
        try { await plugin.callTool('computer_stop', {}) } catch { /* best effort */ }
        if (INSTRUMENT) {
          try { trajectoryStop() } catch { /* ignore */ }
          try { if (existsSync(trajFile)) writeFileSync(trajFile, '') } catch { /* ignore */ }
        }
      }
    }
  } catch (err) {
    fatal = String(err?.stack || err?.message || err).slice(0, 2000)
    overall.fatal = fatal
  }
  overall.finishedAt = new Date().toISOString()
  overall.cleanup = ctx.cleanup
  for (const p of Object.values(overall.profiles)) {
    for (const [caseId, bucket] of Object.entries(p.cases)) {
      const times = summarizeTimes(bucket.ms)
      const pass = bucket.verdicts.filter((v) => v === 'PASS').length
      const env = bucket.verdicts.filter((v) => v === 'ENV').length
      const fail = bucket.verdicts.length - pass - env
      const driverCounts = bucket.drivers.filter(Boolean).map((d) => d.count)
      p.caseSummaries = { ...(p.caseSummaries || {}), [caseId]: { n: bucket.verdicts.length, pass, fail, env, ...times, driverCountMedian: driverCounts.length ? Math.round(timesMedian(driverCounts)) : null } }
    }
  }
  const summary = {}
  for (const [key, p] of Object.entries(overall.profiles)) {
    summary[key] = p.caseSummaries || {}
  }
  overall.summary = summary
  try {
    mkdirSync(dirname(OUT_PATH), { recursive: true })
    writeFileSync(OUT_PATH, JSON.stringify(overall, null, 2), 'utf8')
  } catch (err) {
    console.error(`failed to write report: ${err?.message || err}`)
  }
  console.log('\n── 汇总（中位/ p95 ms；n=轮数）──')
  for (const [key, cases] of Object.entries(overall.summary)) {
    console.log(`[${key}]`)
    for (const [caseId, s] of Object.entries(cases)) {
      console.log(`  ${caseId}: ${s.pass}/${s.n} PASS${s.env ? ` env=${s.env}` : ''} median=${s.medianMs}ms p95=${s.p95Ms ?? 'n/a'}ms range=${s.minMs}-${s.maxMs}${s.driverCountMedian !== null ? ` driversMed=${s.driverCountMedian}` : ''}`)
    }
  }
  console.log(`\nreport: ${OUT_PATH}`)
  const envs = overall.runs.filter((r) => r.verdict === 'ENV').length
  const failures = overall.runs.filter((r) => !['PASS', 'ENV'].includes(r.verdict)).length
  const cleanupBad = ctx.cleanup.cleanupFailures
  const clipBad = ctx.cleanup.clipboardRestores.filter((c) => c.restored === false && !/non-text/.test(String(c.reason || ''))).length
  console.log(`runs=${overall.runs.length} failures=${failures} envs=${envs} cleanupFailures=${cleanupBad} clipboardRestoreFailures=${clipBad}${fatal ? ' fatal=true' : ''}`)
  const nonPass = failures || envs
  process.exitCode = fatal || cleanupBad || clipBad ? 1
    : (STRICT_ENV ? (failures ? 1 : (envs ? 2 : 0)) : (nonPass ? 1 : 0))
}

function timesMedian(values) {
  const a = values.filter((v) => Number.isFinite(v)).sort((x, y) => x - y)
  if (!a.length) return null
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}

await main()
// 持久 MCP 子进程会保持事件循环；探针显式收尾并保留 main 的退出码。
const { stopDefaultTransport } = await import('../lib/driver/transport.js')
stopDefaultTransport('perf probe complete')
process.exit(process.exitCode || 0)
