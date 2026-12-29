/**
 * release-live.mjs —— 发布前真机无模型门禁聚合入口（不进 npm 包）。
 *
 * 一次启动共享 release fixture、一次加载/配置插件，按 phase 复用同一窗口/驱动会话：
 *   runtime  → verify-runtime 18 项（自有 fixture 窗口）
 *   features → OCR/SoM/verify_region/visual_expect/popup/batch + 末尾默认 off 拒绝
 *   safety   → 密码拒绝/TTL/stop-resume/驱动错误恢复
 *   notepad  → live-action 3 轮（真实 Notepad/XAML；保留残留标签报告）
 *
 * 用法：
 *   node evals/release-live.mjs
 *   node evals/release-live.mjs --phases runtime,safety,features
 *   node evals/release-live.mjs --phases notepad --rounds 3
 *   node evals/release-live.mjs --out %TEMP%/release-live.json
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { startReleaseFixture } from './lib/release-fixture.mjs'
import { runVerifyRuntime, createRuntimeServices } from '../verify-runtime.mjs'
import * as runtimePhase from './lib/release-phases/runtime.mjs'
import * as safetyPhase from './lib/release-phases/safety.mjs'
import * as featuresPhase from './lib/release-phases/features.mjs'
import * as notepadPhase from './lib/release-phases/notepad.mjs'
import { stopPersistentHelpers } from '../lib/lifecycle.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const SELF_PATH = fileURLToPath(import.meta.url)
const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
const IS_MAIN = Boolean(invokedPath) && invokedPath.toLowerCase() === SELF_PATH.toLowerCase()

const PHASE_MODULES = {
  runtime: runtimePhase,
  safety: safetyPhase,
  features: featuresPhase,
  notepad: notepadPhase,
}
const DEFAULT_PHASES = ['runtime', 'features', 'safety', 'notepad']
const FIXTURE_PHASES = new Set(['runtime', 'features', 'safety'])

const UNIFIED_CONFIG = {
  ttlMs: 2000,
  maxElements: 200,
  allowedApps: [],
  cursorTheme: '',
  surfaceMode: 'dispatcher',
  deliveryMode: 'auto',
  nativeImage: 'auto',
  passwordScan: 'auto',
  visualEnhance: 'auto',
  batchMode: 'on',
  observeDedup: 'off',
  actionGuard: 'off',
  verifyAfterAction: 'off',
  imageDedup: 'off',
  cursorMotion: 'off',
  hostWindowGuard: 'auto',
  visionProvider: 'deepseek-official',
  visionModel: 'deepseek-v4-flash-vision-exp',
}

function parseArgs(argv) {
  const val = (name, dflt = '') => {
    const i = argv.indexOf(`--${name}`)
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
  }
  const phasesRaw = val('phases', DEFAULT_PHASES.join(','))
  const phases = String(phasesRaw).split(',').map((s) => s.trim()).filter(Boolean)
  if (!phases.length) throw new Error('release-live: --phases 不能为空')
  const bad = phases.filter((p) => !PHASE_MODULES[p])
  if (bad.length) throw new Error(`release-live: 未知 phase ${bad.join(', ')}（可选 ${Object.keys(PHASE_MODULES).join('/')}）`)
  const rounds = Math.max(1, Number(val('rounds', '3')) || 3)
  const out = val('out', '')
  return { phases, rounds, out }
}

function makeDefaultAgent() {
  return {
    id: 'release-live',
    options: { provider: 'deepseek-official', model: 'deepseek-v4-flash-vision-exp' },
    session: { requestHeader: () => ({ config: { provider: 'deepseek-official', model: 'deepseek-v4-flash-vision-exp' } }) },
  }
}

export async function runReleaseLive(opts = {}) {
  const parsed = opts.__parsed || parseArgs(Array.isArray(opts.argv) ? opts.argv : process.argv.slice(2))
  const phases = Array.isArray(opts.phases) && opts.phases.length ? opts.phases : parsed.phases
  const bad = phases.filter((p) => !PHASE_MODULES[p])
  if (bad.length) throw new Error(`release-live: 未知 phase ${bad.join(', ')}`)
  const rounds = Number(opts.rounds || parsed.rounds || 3)
  const standalonePhase = Boolean(opts.standalone) && phases.length === 1 ? phases[0] : ''
  const startedAt = new Date().toISOString()
  const startedMs = Date.now()
  const phaseResults = []
  let fixture = null
  let fixtureResidue = null
  let fixtureWindow = null
  let pluginModule = null
  let plugin = null
  let pluginCtx = null
  let services = null
  let createdServices = null
  let registered = new Map()
  let defs = new Map()
  let applyPluginConfig = () => {}
  let fatal = null
  let cuaCall = null

  try {
    const needsFixture = phases.some((p) => FIXTURE_PHASES.has(p))
    if (needsFixture) {
      fixture = await startReleaseFixture()
    }
    // 驱动与插件只加载一次；notepad-only 也复用同一插件/驱动进程。
    cuaCall = (await import(pathToFileURL(join(ROOT, 'lib', 'cua.js')).href)).cuaCall
    pluginModule = await import(pathToFileURL(join(ROOT, 'index.js')).href)
    plugin = pluginModule.default
    createdServices = createRuntimeServices()
    services = createdServices.services
    services.llm = services.llmImage
    pluginCtx = {
      get: (name) => services[name],
      logger: { info: () => {}, warn: () => {}, error: () => {} },
      tools: {
        register(def) {
          registered.set(def.name, def)
          return () => registered.delete(def.name)
        },
      },
      toolsRuntime: null,
      effect: () => {},
    }
    applyPluginConfig = (config) => {
      registered.clear()
      plugin.apply(pluginCtx, config)
      defs = new Map(pluginModule.toolDefinitions().map((d) => [d.name, d]))
      return defs
    }
    applyPluginConfig(UNIFIED_CONFIG)
    if (needsFixture) {
      let found = null
      for (let i = 0; i < 40 && !found; i++) {
        const list = await cuaCall('list_windows', { on_screen_only: true }).catch(() => null)
        const ws = list?.windows || []
        const w = ws.find((x) => Number(x.pid) === fixture.child.pid && String(x.title || '').includes(fixture.title))
        if (w) {
          found = {
            pid: Number(w.pid), window_id: Number(w.window_id),
            app_name: String(w.app_name || 'powershell.exe'), title: String(w.title || fixture.title),
            bounds: w.bounds || { x: fixture.state.windowX, y: fixture.state.windowY, width: fixture.state.windowWidth, height: fixture.state.windowHeight },
          }
          break
        }
        await delay(150)
      }
      if (!found) throw new Error(`release-live: 驱动未发现 release fixture 窗口（pid=${fixture.child.pid} title=${fixture.title}）`)
      fixtureWindow = found
    }

    const defaultAgent = makeDefaultAgent()
    const makeExec = (agent = defaultAgent) => ({
      agent, signal: new AbortController().signal, get signalSet() { return true },
    })
    const callTool = async (name, args = {}) => {
      const def = defs.get(name)
      if (!def) throw new Error(`missing tool def: ${name}`)
      return await def.execute(args, makeExec())
    }
    const baseCtx = {
      root: ROOT,
      fixture,
      window: fixtureWindow,
      windowId: fixtureWindow?.window_id,
      fixturePid: fixture?.child?.pid,
      title: fixture?.title || '',
      popupTitle: fixture?.popupTitle || '',
      plugin,
      pluginCtx,
      services,
      registered,
      cuaCall,
      callTool,
      config: UNIFIED_CONFIG,
      applyConfig: (cfg) => {
        const nextDefs = applyPluginConfig(cfg)
        baseCtx.config = cfg
        return nextDefs
      },
      rounds,
      runVerifyRuntime,
      log: (...args) => console.log(...args),
    }

    const checkFns = new Map()
    const rowsByPhase = new Map()
    for (const phase of phases) {
      const rows = []
      rowsByPhase.set(phase, rows)
      const check = (name, ok, detail = '') => {
        const text = String(detail ?? '')
        const row = { name, ok: Boolean(ok), detail: text.slice(0, 300) }
        rows.push(row)
        console.log(`${row.ok ? '✅' : '❌'} ${name}${text ? ' — ' + text.slice(0, 180) : ''}`)
      }
      checkFns.set(phase, check)
      if (phases.length > 1) console.log(`\n── release-live phase: ${phase} ──`)
      const phaseStarted = Date.now()
      let result = null
      try {
        const phaseCtx = { ...baseCtx, check, defs: baseCtx.defs }
        // Ensure phases read refreshed defs after a later applyConfig (getter forwarded below).
        Object.defineProperty(phaseCtx, 'defs', { get: () => defs, enumerable: true, configurable: true })
        result = await PHASE_MODULES[phase].run(phaseCtx)
      } catch (err) {
        check(`${phase} phase 未捕获异常`, false, String(err?.stack || err || '').slice(0, 400))
      }
      const finalRows = phase === 'notepad' && result?.results ? result.results : rows
      phaseResults.push({
        phase,
        rows: finalRows,
        ok: Boolean(result?.ok !== false) && finalRows.every((r) => r.ok),
        ms: Date.now() - phaseStarted,
        residualTitle: result?.residualTitle || '',
        failures: result?.failures || 0,
      })
    }

    // finalizer 在全部 phase 完成后执行（features 的默认 off 拒绝需要最后重新 apply）。
    if (phases.some((p) => typeof PHASE_MODULES[p].finalize === 'function') && phases.length > 1) {
      console.log('\n── release-live finalize ──')
    }
    for (const phase of phases) {
      const mod = PHASE_MODULES[phase]
      if (typeof mod.finalize !== 'function') continue
      const rec = phaseResults.find((p) => p.phase === phase)
      if (!rec) continue
      const check = checkFns.get(phase)
      const rows = rowsByPhase.get(phase)
      const phaseCtx = { ...baseCtx, check }
      Object.defineProperty(phaseCtx, 'defs', { get: () => defs, enumerable: true, configurable: true })
      try {
        const fres = await mod.finalize(phaseCtx)
        if (fres?.ok === false) rec.ok = false
      } catch (err) {
        check(`${phase} finalize 未捕获异常`, false, String(err?.stack || err || '').slice(0, 400))
      }
      rec.rows = rows
      rec.ok = rec.ok && rows.every((r) => r.ok)
    }
  } catch (err) {
    fatal = String(err?.stack || err || err).slice(0, 1000)
    console.error(`❌ release-live 未捕获异常：${fatal}`)
  } finally {
    if (fixture) {
      try { fixtureResidue = await fixture.close() } catch (err) { fixtureResidue = { closed: false, error: String(err?.message || err) } }
      if (!standalonePhase || !fixtureResidue?.closed || fixtureResidue?.forcedExactPid) {
        console.log(`fixture cleanup: closed=${fixtureResidue?.closed} forcedExactPid=${fixtureResidue?.forcedExactPid} mainHwnd=${fixtureResidue?.mainHwnd} popupHwnd=${fixtureResidue?.popupHwnd}`)
      }
    }
    try { stopPersistentHelpers('release-live complete') } catch { /* ignore */ }
    if (createdServices?.attachmentRoot) {
      try { const { rmSync } = await import('node:fs'); rmSync(createdServices.attachmentRoot, { recursive: true, force: true }) } catch {}
    }
  }

  const allRows = phaseResults.flatMap((p) => p.rows)
  const totalPass = allRows.filter((r) => r.ok).length
  const total = allRows.length
  const residueClean = Boolean(fixtureResidue?.closed === true && fixtureResidue?.forcedExactPid !== true && fixtureResidue?.hwndAlive !== true)
  const ok = !fatal && total > 0 && totalPass === total && phaseResults.every((p) => p.ok) && residueClean
  if (!residueClean) console.log(`fixture cleanup not clean: ${JSON.stringify(fixtureResidue)}`)
  const notepadRec = phaseResults.find((p) => p.phase === 'notepad')
  if (standalonePhase === 'notepad' && notepadRec) {
    notepadPhase.printNotepadSummary({ results: notepadRec.rows, failures: notepadRec.rows.filter((r) => !r.ok).length })
  } else if (standalonePhase) {
    console.log(`\n结果：${totalPass}/${total} 通过`)
  } else {
    if (phases.length > 1) {
      console.log('\n── phase 汇总 ──')
      for (const rec of phaseResults) {
        const pass = rec.rows.filter((r) => r.ok).length
        console.log(`  ${rec.phase}: ${pass}/${rec.rows.length} 通过 (${rec.ms}ms)`)
      }
    }
    console.log(`\n结果：${totalPass}/${total} 通过`)
    if (notepadRec?.residualTitle) {
      console.log(`注意：Notepad live-action 残留标签=${notepadRec.residualTitle}（人工：选中它 Ctrl+W → 不保存）`)
    }
  }
  if (fatal) console.log(`  FATAL: ${fatal.split('\n')[0]}`)

  const report = {
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - startedMs,
    ok,
    fatal,
    phases: phaseResults.map((p) => ({
      phase: p.phase, ok: p.ok, pass: p.rows.filter((r) => r.ok).length, total: p.rows.length,
      ms: p.ms, checks: p.rows, ...(p.residualTitle ? { residualTitle: p.residualTitle } : {}),
    })),
    total: { pass: totalPass, total },
    fixture: fixtureResidue ? {
      pid: fixture?.child?.pid, title: fixture?.title, popupTitle: fixture?.popupTitle, ...fixtureResidue,
    } : null,
  }
  const out = typeof opts.out === 'string' && opts.out ? opts.out : parsed.out
  if (out) {
    try { writeFileSync(out, JSON.stringify(report, null, 2), 'utf8'); console.log(`report -> ${out}`) } catch (err) { console.log(`report write failed: ${err?.message || err}`) }
  }
  return report
}

if (IS_MAIN) {
  try {
    const parsed = parseArgs(process.argv.slice(2))
    const report = await runReleaseLive({ __parsed: parsed, standalone: true })
    process.exit(report.ok ? 0 : 1)
  } catch (err) {
    console.error(`release-live: ${String(err?.message || err)}`)
    process.exit(2)
  }
}
