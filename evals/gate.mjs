/**
 * gate.mjs —— 分层测试门禁 runner（pr / merge / nightly / release）。
 *
 * 用法：
 *   node evals/gate.mjs --tier pr --out %TEMP%/gate-pr.json
 *   node evals/gate.mjs --tier merge --out %TEMP%/gate-merge.json
 *   node evals/gate.mjs --tier nightly --day A
 *   node evals/gate.mjs --tier release --out %TEMP%/gate-release.json
 *   node evals/gate.mjs --validate-manifest
 *   node evals/gate.mjs --tier merge --dry-run
 *
 * 原则：
 * - pr：静态一致性 + 离线并行套件 + pack 校验（不占桌面）。
 * - merge：PR 内容 + release-live 81 + CLI verify-runtime 18 + gate-core 16 oracle + perf default 1 轮
 *          + 3 个时序敏感用例 3 轮；不含全量 oracle / L1 官方臂 / L2 / t13。
 * - nightly：按 A/B/C 轮转（全量 oracle / 全量 perf / L1 插件臂 / L2 插件臂 / dirty isolation）。
 * - release：PUBLISH §3 全量（含全量 oracle 41、perf 72）；正式发布仍需用户明确授权与干净 bump 提交。
 * - 真机桌面车道全局串行：desktop-lock + 预检（driver/daemon/无 Notepad）；退出码 0 通过 / 1 FAIL / 2 ENV-only。
 * - 不隐藏未运行的测试；不缓存桌面 verdict；报告写 %TEMP%/gitignored 目录。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATE_CORE_TASKS, GATE_DIRTY_ISOLATION_TASKS, GATE_SENSITIVE_PERF_CASES, validateGateCore } from './lib/gate-core.mjs'
import { acquireDesktopLock } from './lib/desktop-lock.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const TIER = String(val('tier', 'pr')).toLowerCase()
const DAY = String(val('day', 'A')).toUpperCase()
const DRY = argv.includes('--dry-run')
const VALIDATE_ONLY = argv.includes('--validate-manifest')
const NO_LOCK = argv.includes('--no-lock')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const OUT = resolve(val('out', join(tmpdir(), `dsh-gate-${TIER}-${STAMP}.json`)))
const NODE = process.execPath
const PS = process.env.DSH_POWERSHELL || process.env.S4_POWERSHELL || 'powershell.exe'
const CUA_BIN = process.env.CUA_DRIVER_BIN || 'cua-driver'

function log(...a) { console.log(...a) }

function validateManifest() {
  const tasksDir = join(ROOT, 'evals', 'tasks')
  const ids = new Set(readdirSync(tasksDir).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '').split('-')[0]))
  let coverage = {}
  try { coverage = JSON.parse(readFileSync(join(ROOT, 'evals', 'coverage.json'), 'utf8')) } catch { coverage = {} }
  const r = validateGateCore({ taskIds: ids, hotspots: coverage.hotspots || {} })
  if (!r.ok) {
    console.error('gate: gate-core manifest 校验失败：')
    for (const e of r.errors) console.error(`  - ${e}`)
  } else {
    log(`gate: gate-core manifest 校验通过（16 条，hotspots=${Object.keys(r.covered).length}）`)
  }
  return r.ok
}

function runCmd(command, args, opts = {}) {
  return new Promise((resolvePromise) => {
    const started = Date.now()
    const p = spawn(command, args, {
      cwd: opts.cwd || ROOT,
      env: { ...process.env, ...(opts.env || {}) },
      windowsHide: true,
      stdio: opts.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      shell: Boolean(opts.shell),
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let settled = false
    const timeoutMs = Number(opts.timeoutMs) || 0
    const timer = timeoutMs > 0 ? setTimeout(() => {
      if (settled) return
      timedOut = true
      try { p.kill('SIGKILL') } catch {}
      try { spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }) } catch {}
    }, timeoutMs) : null
    if (opts.capture) {
      p.stdout?.on('data', (d) => { stdout += String(d) })
      p.stderr?.on('data', (d) => { stderr += String(d) })
    }
    const finish = (code, spawnErr = '') => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolvePromise({
        exitCode: timedOut ? 'TIMEOUT' : (typeof code === 'number' ? code : -1),
        durationMs: Date.now() - started,
        stdout, stderr: spawnErr ? `${stderr}\n${spawnErr}` : stderr,
        timedOut,
      })
    }
    p.on('error', (e) => finish(-1, String(e?.message || e)))
    p.on('close', (code) => finish(code))
  })
}

function nodeStep(name, script, args = [], opts = {}) {
  return { name, command: NODE, args: [join(ROOT, script), ...args], ...opts }
}

function preflight() {
  const issues = []
  const notes = []
  // 1) 禁止存在用户 Notepad（TabState backup 会失败；release-live 也需要干净基线）
  const np = spawnSync(PS, ['-NoProfile', '-Command', '@(Get-Process -Name Notepad -ErrorAction SilentlyContinue).Count'], { encoding: 'utf8', timeout: 15000, windowsHide: true })
  const count = Number(String(np.stdout || '').trim())
  if (np.status !== 0) issues.push({ kind: 'preflight_powershell', detail: String(np.stderr || np.error || 'powershell failed').slice(0, 200) })
  else if (Number.isFinite(count) && count > 0) issues.push({ kind: 'notepad_running', detail: `${count} Notepad process(es) running; close them before desktop gate` })
  else notes.push('notepad=none')
  // 2) 驱动版本 + daemon 状态
  const ver = spawnSync(CUA_BIN, ['--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true })
  const version = String(ver.stdout || ver.stderr || '').trim().split(/\r?\n/)[0] || ''
  if (ver.status !== 0 || !/cua-driver\s+\d+\.\d+/.test(version)) issues.push({ kind: 'driver_missing', detail: `cua-driver --version failed: ${version.slice(0, 180) || ver.error?.message || 'no output'}` })
  else notes.push(`driver=${version}`)
  const st = spawnSync(CUA_BIN, ['status'], { encoding: 'utf8', timeout: 15000, windowsHide: true })
  const statusOut = String(st.stdout || st.stderr || '')
  if (st.status !== 0 || !/daemon is running/i.test(statusOut)) issues.push({ kind: 'driver_daemon', detail: `cua-driver daemon not running: ${statusOut.trim().slice(0, 180)}` })
  else {
    const pid = (statusOut.match(/pid:\s*(\d+)/) || [])[1] || '?'
    notes.push(`daemonPid=${pid}`)
  }
  // 3) 输入空闲（advisory：仅告警，不阻断？专用会话应为空闲；这里作为观测记录）
  const idle = spawnSync(PS, ['-NoProfile', '-Command', "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class GI{ [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO{public uint cbSize;public uint dwTime;} [DllImport(\"user32.dll\")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO p); public static uint Idle(){ var l=new LASTINPUTINFO(); l.cbSize=(uint)Marshal.SizeOf(l); GetLastInputInfo(ref l); return unchecked((uint)Environment.TickCount - l.dwTime);} }'; [GI]::Idle()"], { encoding: 'utf8', timeout: 15000, windowsHide: true })
  const idleMs = Number(String(idle.stdout || '').trim())
  if (Number.isFinite(idleMs)) notes.push(`idleMs=${idleMs}`)
  log(`gate: preflight ${notes.join(' ') || '(none)'}`)
  if (issues.length) {
    for (const i of issues) console.error(`gate: preflight ${i.kind}: ${i.detail}`)
    return { ok: false, issues }
  }
  return { ok: true, issues: [], notes }
}

async function checkPack() {
  const started = Date.now()
  const r = await runCmd('npm', ['pack', '--dry-run', '--json'], { capture: true, timeoutMs: 120000, shell: process.platform === 'win32' })
  let entryCount = null
  let names = []
  try {
    const arr = JSON.parse(r.stdout || '[]')
    entryCount = arr?.[0]?.entryCount ?? (Array.isArray(arr?.[0]?.files) ? arr[0].files.length : null)
    names = Array.isArray(arr?.[0]?.files) ? arr[0].files.map((f) => f.path || f.name) : []
  } catch {}
  let expected = null
  try { expected = JSON.parse(readFileSync(join(ROOT, 'tests', 'docs.facts.json'), 'utf8')).packFiles } catch {}
  const forbidden = names.filter((n) => /^(tests|evals|node_modules)\//.test(String(n)) || /^\.dsh-test\//.test(String(n)))
  const ok = r.exitCode === 0 && (expected == null || entryCount === expected) && forbidden.length === 0
  return {
    name: 'pack', status: ok ? 'PASS' : 'FAIL', exitCode: ok ? 0 : 1, durationMs: Date.now() - started,
    detail: `entryCount=${entryCount}${expected != null ? ` expected=${expected}` : ''}${forbidden.length ? ` forbidden=${forbidden.join(',')}` : ''}`,
  }
}

function buildSteps(tier, day) {
  const core = GATE_CORE_TASKS.join(',')
  const base = [
    nodeStep('check:syntax', 'tests/syntax.check.mjs'),
    nodeStep('check:docs', 'tests/docs.check.mjs'),
    nodeStep('check:tasks', 'tests/tasks.check.mjs'),
    nodeStep('test:offline', 'tests/run-suites.mjs', ['--concurrency', '4']),
  ]
  const runtime = nodeStep('verify-runtime:cli', 'verify-runtime.mjs', [], { env: { CUA_DRIVER_TRANSPORT: 'cli' }, envExitCode: 2 })
  const releaseLive = nodeStep('release-live', 'evals/release-live.mjs', ['--out', join(tmpdir(), `dsh-gate-release-live-${STAMP}.json`)])
  const oracleCore = nodeStep('oracle:gate-core', 'evals/verify-oracles.mjs', ['--tasks', core, '--strict-env'], { envExitCode: 2 })
  const perfDefault1 = nodeStep('perf:default-1', 'evals/probe-plugin-perf.mjs', ['--profiles', 'default', '--rounds', '1', '--strict-env', '--out', join(tmpdir(), `dsh-gate-perf-default1-${STAMP}.json`)], { envExitCode: 2 })
  const perfSensitive = nodeStep('perf:sensitive-3', 'evals/probe-plugin-perf.mjs', ['--profiles', 'default', '--cases', GATE_SENSITIVE_PERF_CASES.join(','), '--rounds', '3', '--strict-env', '--out', join(tmpdir(), `dsh-gate-perf-sensitive-${STAMP}.json`)], { envExitCode: 2 })
  if (tier === 'pr') return [...base, { name: 'pack', custom: checkPack }]
  if (tier === 'merge') return [...base, releaseLive, runtime, oracleCore, perfDefault1, perfSensitive, { name: 'pack', custom: checkPack }]
  if (tier === 'release') {
    return [
      { name: 'git:diff-check', command: 'git', args: ['diff', '--check'], cwd: ROOT },
      ...base,
      releaseLive,
      runtime,
      nodeStep('oracle:full', 'evals/verify-oracles.mjs', ['--strict-env'], { envExitCode: 2, timeoutMs: 30 * 60 * 1000 }),
      nodeStep('perf:full-72', 'evals/probe-plugin-perf.mjs', ['--profiles', 'default,ablation', '--rounds', '3', '--strict-env', '--out', join(tmpdir(), `dsh-gate-perf-full-${STAMP}.json`)], { envExitCode: 2, timeoutMs: 20 * 60 * 1000 }),
      { name: 'pack', custom: checkPack },
    ]
  }
  if (tier === 'nightly') {
    if (day === 'A') {
      return [
        releaseLive,
        nodeStep('oracle:full', 'evals/verify-oracles.mjs', ['--strict-env'], { envExitCode: 2, timeoutMs: 30 * 60 * 1000 }),
        nodeStep('perf:default-3', 'evals/probe-plugin-perf.mjs', ['--profiles', 'default', '--rounds', '3', '--strict-env', '--out', join(tmpdir(), `dsh-gate-perf-default3-${STAMP}.json`)], { envExitCode: 2, timeoutMs: 20 * 60 * 1000 }),
        nodeStep('external-input:1', 'evals/probe-external-input.mjs', ['--rounds', '1']),
      ]
    }
    if (day === 'B') {
      return [
        oracleCore,
        nodeStep('oracle:dirty-isolation', 'evals/verify-oracles.mjs', ['--tasks', GATE_DIRTY_ISOLATION_TASKS.join(','), '--isolation', 'dirty', '--strict-env'], { envExitCode: 2 }),
        nodeStep('l1:plugin-1', 'evals/probe-cu-compare.mjs', ['--cases', 'all', '--arms', 'plugin', '--rounds', '1', '--strict', '--out', join(tmpdir(), `dsh-gate-l1-plugin1-${STAMP}.json`)], { envExitCode: 2 }),
        nodeStep('host:restart', 'evals/probe-expand-host.mjs', ['--mode', 'restart']),
        nodeStep('host:ptc', 'evals/probe-expand-host.mjs', ['--mode', 'ptc']),
        nodeStep('perf:ablation-1', 'evals/probe-plugin-perf.mjs', ['--profiles', 'ablation', '--rounds', '1', '--strict-env', '--out', join(tmpdir(), `dsh-gate-perf-ablation1-${STAMP}.json`)], { envExitCode: 2 }),
      ]
    }
    if (day === 'C') {
      return [
        nodeStep('l1:plugin-3', 'evals/probe-cu-compare.mjs', ['--cases', 'all', '--arms', 'plugin', '--rounds', '3', '--strict', '--out', join(tmpdir(), `dsh-gate-l1-plugin3-${STAMP}.json`)], { envExitCode: 2 }),
        nodeStep('l2:plugin-1', 'evals/probe-cu-compare-model.mjs', ['--tasks', 'form,scroll,visual', '--arms', 'plugin', '--rounds', '1', '--timeout-min', '4', '--strict', '--out', join(tmpdir(), `dsh-gate-l2-plugin1-${STAMP}.json`)], { envExitCode: 2 }),
        nodeStep('oracle-mutation', 'evals/oracle-mutation.mjs', [], { envExitCode: 2, timeoutMs: 30 * 60 * 1000 }),
      ]
    }
    throw new Error(`invalid --day: ${day} (expected A|B|C)`)
  }
  throw new Error(`invalid --tier: ${tier} (expected pr|merge|nightly|release)`)
}

function describeStep(step) {
  if (step.custom) return step.name
  const rel = (s) => String(s).replace(ROOT + '\\', '').replace(ROOT + '/', '')
  return `${step.name}: ${[step.command, ...(step.args || [])].map(rel).join(' ')}`
}

const started = Date.now()
if (!validateManifest()) process.exit(1)
if (VALIDATE_ONLY) process.exit(0)

let steps
try { steps = buildSteps(TIER, DAY) } catch (e) {
  console.error(`gate: ${e?.message || e}`)
  process.exit(2)
}
if (DRY) {
  console.log(`gate: tier=${TIER}${TIER === 'nightly' ? ` day=${DAY}` : ''} steps=${steps.length} (dry-run)`)
  for (const s of steps) console.log(`  - ${describeStep(s)}`)
  process.exit(0)
}

const live = TIER !== 'pr'
let lock = null
if (live && !NO_LOCK) {
  const pre = preflight()
  if (!pre.ok) process.exit(2)
  lock = acquireDesktopLock({ label: `gate:${TIER}${TIER === 'nightly' ? ':' + DAY : ''}` })
  if (!lock.ok) {
    console.error(`gate: 无法获取桌面锁 ${lock.lockPath}${lock.holder ? `（holder pid=${lock.holder.pid} label=${lock.holder.label} startedAt=${lock.holder.startedAt}）` : ''}`)
    process.exit(2)
  }
  log(`gate: 已获取桌面锁 ${lock.lockPath}（pid=${process.pid}）`)
}

const results = []
let failed = false
let envOnly = false
try {
  for (const step of steps) {
    if (lock?.touch) lock.touch()
    log(`\n── gate step: ${step.name} ──`)
    let res
    try {
      if (step.custom) {
        res = await step.custom()
      } else {
        const r = await runCmd(step.command, step.args || [], step)
        const envExit = step.envExitCode === 2 && r.exitCode === 2
        const status = r.exitCode === 0 ? 'PASS' : (envExit ? 'ENV' : 'FAIL')
        res = { name: step.name, status, exitCode: r.exitCode, durationMs: r.durationMs, ...(status !== 'PASS' ? { detail: String(r.stderr || r.stdout || '').trim().slice(-500) } : {}) }
      }
    } catch (err) {
      res = { name: step.name, status: 'FAIL', exitCode: -1, durationMs: 0, detail: String(err?.message || err).slice(0, 500) }
    }
    results.push(res)
    if (res.status === 'FAIL') failed = true
    if (res.status === 'ENV') envOnly = true
    log(`gate step ${res.name}: ${res.status} (${res.durationMs}ms${res.exitCode !== undefined ? ` exit=${res.exitCode}` : ''})${res.detail ? ` — ${res.detail}` : ''}`)
  }
} finally {
  if (lock?.release) lock.release()
}
const summary = {
  tier: TIER, ...(TIER === 'nightly' ? { day: DAY } : {}),
  startedAt: new Date(started).toISOString(), durationMs: Date.now() - started,
  ok: !failed && !envOnly, failed, envOnly,
  steps: results,
}
try { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify(summary, null, 2), 'utf8') } catch (e) { console.error(`gate: report write failed: ${e?.message || e}`) }
log(`\ngate: ${failed ? 'FAIL' : (envOnly ? 'ENV' : 'PASS')} steps=${results.length} failed=${results.filter((r) => r.status === 'FAIL').length} env=${results.filter((r) => r.status === 'ENV').length} duration=${summary.durationMs}ms`)
log(`gate report: ${OUT}`)
process.exit(failed ? 1 : (envOnly ? 2 : 0))
