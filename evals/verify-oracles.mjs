/**
 * AC2 oracle 双向独立验证：对每条任务
 *   cleanup → setup → oracle        （空跑必须 FAIL，exit 1）
 *   simulate → oracle → oracle      （成功态必须 PASS ×2，结果一致）
 *   cleanup                          （环境清干净）
 *
 * 2026-11-15 增强：
 * - 每个任务最终 cleanup 放在 finally 里，env error/timeout 也会清理；
 * - cleanup 的 dirty/ok 被消费，不再只看 exit code；
 * - 环境阻塞（Calculator/剪贴板/TabState）单独记 ENV，不冒充插件 fail；
 * - 每步 stdout/stderr/json + summary 写到 evals/verify-runs/<stamp>/；
 * - timeout 用 taskkill /T /F 收进程树并等待。
 *
 * 参数化：`--variants N` 对声明 `variants: N` 的任务逐个跑 1..N；
 * 每个 variant 独立执行 cleanup → setup → oracle-empty → simulate → oracle×2，
 * 并通过 `S4_VARIANT` 传给 PowerShell。
 * 难度 profile：`--profile simple|realistic|both`（别名 `--bench-profile`，默认 simple）；
 * S4 任务支持两套题面/setup/oracle 语义，通过 `S4_PROFILE` 传给 PowerShell。
 */
import { spawn } from 'node:child_process'
import { readdirSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getRunKey } from './lib/run-key.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)))
const TABSTATE = join(root, 'lib', 'tabstate.ps1')
const TEMP = process.env.S4_TEMP || join(process.env.LOCALAPPDATA || process.env.USERPROFILE || '', 'Temp')
const ENV = { ...process.env, TEMP, TMP: TEMP }
const args = process.argv.slice(2)
const tasksArg = (() => {
  const i = args.indexOf('--tasks')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''
})()
const stageArg = (() => {
  const i = args.indexOf('--stage')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''
})()
const stageFilter = stageArg && stageArg !== 'all'
  ? stageArg.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
  : []
const isolationArg = (() => {
  const i = args.indexOf('--isolation')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''
})()
const isolationFilter = isolationArg && isolationArg !== 'all' ? isolationArg.toLowerCase() : ''
if (isolationFilter && !['clean', 'dirty'].includes(isolationFilter)) {
  console.error(`invalid --isolation: ${isolationArg} (expected clean|dirty)`)
  process.exit(2)
}
const profileArg = (() => {
  const i = args.findIndex((a) => a === '--profile' || a === '--bench-profile')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : 'simple'
})()
const profile = String(profileArg || 'simple').trim().toLowerCase()
if (!['simple', 'realistic', 'both'].includes(profile)) {
  console.error(`invalid --profile: ${profileArg} (expected simple|realistic|both)`)
  process.exit(2)
}
const profiles = profile === 'both' ? ['simple', 'realistic'] : [profile]
const variantsArg = (() => {
  const i = args.indexOf('--variants')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : '1'
})()
const variantsRequested = Number(variantsArg)
if (!Number.isInteger(variantsRequested) || variantsRequested < 1 || variantsRequested > 9) {
  console.error(`invalid --variants: ${variantsArg} (expected integer 1..9)`)
  process.exit(2)
}
const strictEnv = args.includes('--strict-env')
const fullPass2 = args.includes('--full-pass2')
const noEnvRetry = args.includes('--no-env-retry')
const noBatch = args.includes('--no-batch')
const BATCH_HOST = join(root, 'lib', 'verify-batch-host.ps1')
const PASS2_SENSITIVE = new Set(['t11', 't12', 't14', 't17', 't18', 'combo01', 'combo02', 'w01', 'w02', 'a11y01', 'sec01', 'sec02', 'sec03', 'sec04'])
const resumeArg = (() => {
  const i = args.indexOf('--resume')
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''
})()

function normalizeIsolation(value) {
  const v = String(value || 'notepad').toLowerCase()
  return v === 'notepad' ? 'clean' : v
}
function supportsIsolation(raw, mode) {
  const v = normalizeIsolation(raw)
  return v === 'both' || v === mode
}
function effectiveIsolation(raw) {
  if (isolationFilter) return isolationFilter
  const v = normalizeIsolation(raw)
  return v === 'both' ? 'clean' : v
}

/** 读取任务 md 的 `- **name: value**` 或 `- name: value` 字段。 */
function field(md, name) {
  const re = new RegExp(`^\\s*-\\s*\\*\\*${name}:\\s*([^*\\n]+?)\\s*\\*\\*`, 'm')
  const plain = new RegExp(`^\\s*-\\s*${name}:\\s*([^\\n]+)`, 'm')
  const m = md.match(re) || md.match(plain)
  return m ? m[1].trim() : ''
}

const taskFiles = readdirSync(join(root, 'tasks')).filter((f) => f.endsWith('.md'))
const taskMeta = new Map(taskFiles.map((f) => {
  const id = f.replace(/\.md$/, '').split('-')[0]
  const md = readFileSync(join(root, 'tasks', f), 'utf8').replace(/\r\n/g, '\n')
  const isolation = field(md, 'isolation') || 'notepad'
  const ac2 = field(md, 'ac2') || 'full'
  const stages = (field(md, 'stages') || field(md, 'stage')).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
  const variants = Math.max(1, Number(field(md, 'variants')) || 1)
  return [id, { id, isolation, ac2, stages, variants }]
}))
const ORACLE_IDS = [...taskMeta.keys()]
  .filter((id) => !tasksArg || tasksArg.split(',').map((s) => s.trim().toLowerCase()).includes(id.toLowerCase()))
  .filter((id) => !stageFilter.length || taskMeta.get(id).stages.some((s) => stageFilter.includes(s)))
  .filter((id) => !isolationFilter || supportsIsolation(taskMeta.get(id).isolation, isolationFilter))
  .sort()
if (!ORACLE_IDS.length) {
  console.error(`verify-oracles: no tasks matched (stage=${stageArg || 'all'}, tasks=${tasksArg || 'all'}, isolation=${isolationArg || 'all'})`)
  process.exit(2)
}
const needsTabState = ORACLE_IDS.some((id) => effectiveIsolation(taskMeta.get(id)?.isolation) === 'clean')
const POWERSHELL = process.env.S4_POWERSHELL || 'powershell.exe'
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const LOG_DIR = join(root, 'verify-runs', STAMP)
mkdirSync(LOG_DIR, { recursive: true })

function killTree(pid) {
  return new Promise((resolve) => {
    if (!pid) return resolve()
    const k = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
    const t = setTimeout(resolve, 5000)
    k.on('close', () => { clearTimeout(t); resolve() })
    k.on('error', () => { clearTimeout(t); resolve() })
  })
}

function runPsArgs(script, args, timeoutMs = 120000, extraEnv = {}) {
  return new Promise((resolve) => {
    const started = Date.now()
    const p = spawn(POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], {
      cwd: root,
      env: { ...ENV, ...extraEnv },
      windowsHide: true,
    })
    let out = ''
    let err = ''
    let done = false
    const finish = (r) => {
      if (done) return
      done = true
      clearTimeout(t)
      resolve({ ...r, dur: Date.now() - started })
    }
    const t = setTimeout(async () => {
      try { p.kill('SIGKILL') } catch {}
      await killTree(p.pid)
      finish({ code: 'TIMEOUT', out, err: (err + '\n[killed by verify timeout]').trim() })
    }, timeoutMs)
    p.stdout.on('data', (d) => { out += d })
    p.stderr.on('data', (d) => { err += d })
    p.on('close', (code) => finish({ code, out, err }))
    p.on('error', (e) => finish({ code: 'SPAWN_ERR', out, err: String(e) }))
  })
}

function runPs(script, id, timeoutMs = 120000, variant = 1, runKey = '', profileName = 'simple') {
  const mode = effectiveIsolation(taskMeta.get(id)?.isolation)
  return runPsArgs(script, [id], timeoutMs, { S4_ISOLATION: mode, S4_VARIANT: String(variant), S4_PROFILE: profileName, S4_RUN_KEY: runKey || getRunKey(id) })
}

/** 解析 verify-batch-host.ps1 的 stdout：__STEP_BEGIN__/__STEP_END__ 标记 + 每步 child JSON。 */
function parseBatchOutput(out, errText, timedOut) {
  const map = new Map()
  let current = null
  let buf = []
  for (const raw of String(out || '').split(/\r?\n/)) {
    const line = raw.replace(/\r$/, '')
    if (line.startsWith('__STEP_BEGIN__')) { current = line.slice('__STEP_BEGIN__'.length); buf = []; continue }
    if (line.startsWith('__STEP_END__')) {
      const rest = line.slice('__STEP_END__'.length)
      const parts = rest.split('|')
      const dur = Number(parts.pop())
      const codeRaw = parts.pop()
      const name = parts.join('|')
      const codeNum = Number(codeRaw)
      map.set(name, { name, code: Number.isFinite(codeNum) ? codeNum : codeRaw, dur: Number.isFinite(dur) ? dur : 0, out: buf.join('\n'), err: '' })
      current = null
      buf = []
      continue
    }
    if (line.startsWith('__BATCH_ENV_STOP__') || line.startsWith('__BATCH_DONE__')) continue
    if (current) buf.push(raw)
  }
  if (current) map.set(current, { name: current, code: timedOut ? 'TIMEOUT' : 'ERROR', dur: 0, out: buf.join('\n'), err: '' })
  return map
}

/**
 * 在单个 PowerShell 宿主内顺序执行若干 oracle 步骤（共享一次进程启动），
 * 为 41 任务 × 284 步降低冷启动地板；显式 exit 2 仍由宿主记录并停止后续步骤。
 * 失败/超时/脚本缺失语义与原逐进程调用保持一致（外层 taskkill /T /F）。
 */
function runPsBatch(stepDefs, id, timeoutMs = 480000, variant = 1, runKey = '', profileName = 'simple') {
  return new Promise((resolve) => {
    const pSuffix = profileName === 'realistic' ? '-realistic' : ''
    const manifestPath = join(LOG_DIR, `${id}-v${variant}${pSuffix}-batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.json`)
    try {
      writeFileSync(manifestPath, JSON.stringify({
        steps: stepDefs.map((d) => ({ name: d.name, kind: d.kind, stopOnEnv: d.stopOnEnv !== false })),
      }), 'utf8')
    } catch (e) {
      resolve({ timedOut: false, spawnErr: String(e?.message || e), steps: stepDefs.map((d, i) => ({ name: d.name, code: i === 0 ? 'SPAWN_ERR' : 'NOT_RUN', dur: 0, out: '', err: String(e?.message || e) })) })
      return
    }
    const started = Date.now()
    const mode = effectiveIsolation(taskMeta.get(id)?.isolation)
    const p = spawn(POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', BATCH_HOST, id, manifestPath], {
      cwd: root,
      env: { ...ENV, S4_ISOLATION: mode, S4_VARIANT: String(variant), S4_PROFILE: profileName, S4_RUN_KEY: runKey || getRunKey(id) },
      windowsHide: true,
    })
    let out = ''
    let err = ''
    let done = false
    let timedOut = false
    const finish = (spawnErr = '') => {
      if (done) return
      done = true
      clearTimeout(t)
      const map = parseBatchOutput(out, err, timedOut)
      const steps = stepDefs.map((d, i) => {
        const hit = map.get(d.name)
        if (hit) return { ...hit, err: hit.err || err || '' }
        if (timedOut && i === 0 && map.size === 0) return { name: d.name, code: 'TIMEOUT', dur: 0, out: '', err }
        if (spawnErr || (!timedOut && map.size === 0)) return { name: d.name, code: i === 0 ? (spawnErr ? 'SPAWN_ERR' : 'ERROR') : 'NOT_RUN', dur: 0, out: '', err: spawnErr || err }
        return { name: d.name, code: 'NOT_RUN', dur: 0, out: '', err: '' }
      })
      resolve({ timedOut, spawnErr, dur: Date.now() - started, steps, out, err })
    }
    const t = setTimeout(async () => {
      timedOut = true
      try { p.kill('SIGKILL') } catch {}
      await killTree(p.pid)
      finish()
    }, timeoutMs)
    p.stdout.on('data', (d) => { out += d })
    p.stderr.on('data', (d) => { err += d })
    p.on('close', () => finish())
    p.on('error', (e) => finish(String(e?.message || e)))
  })
}

function parseJson(out) {
  const lines = out.split(/\r?\n/).filter((l) => l.trim().startsWith('{'))
  if (lines.length === 0) return null
  try { return JSON.parse(lines[lines.length - 1]) } catch { return null }
}

function writeStep(id, name, r, variant = 1, attempt = 1, profileName = 'simple') {
  const suffix = attempt > 1 ? `-a${attempt}` : ''
  const pSuffix = profileName === 'realistic' ? '-realistic' : ''
  const base = join(LOG_DIR, `${id}-v${variant}${pSuffix}-${name}${suffix}`)
  try {
    writeFileSync(`${base}.stdout.txt`, r.out || '')
    writeFileSync(`${base}.stderr.txt`, r.err || '')
    writeFileSync(`${base}.json`, JSON.stringify({ code: r.code, dur: r.dur, attempt, json: parseJson(r.out) }, null, 2))
  } catch { /* 日志失败不阻断验证 */ }
}

function fileSha(rel) {
  try {
    const p = join(root, rel)
    return existsSync(p) ? createHash('sha256').update(readFileSync(p)).digest('hex') : ''
  } catch { return '' }
}

function walkFiles(relDir) {
  const base = join(root, relDir)
  const out = []
  if (!existsSync(base)) return out
  const stack = ['']
  while (stack.length) {
    const sub = stack.pop()
    const dir = join(base, sub)
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const rel = sub ? join(sub, ent.name) : ent.name
      if (ent.isDirectory()) stack.push(rel)
      else out.push(`${relDir}/${rel.replace(/\\/g, '/')}`)
    }
  }
  return out
}

/** 全局指纹：共享 helper/fixture/task md/variant/verifier 改动都会让 --resume 失效。 */
function globalFingerprint() {
  const files = [
    ...walkFiles('lib').filter((f) => !f.includes('/runs/') && !f.endsWith('.log')),
    ...walkFiles('fixtures'),
    ...walkFiles('tasks'),
    ...walkFiles('variants'),
    'verify-oracles.mjs', 'oracle-mutation.mjs', 'oracle-mutation.ps1', 'mutate/apply.ps1', 'mutate/release.ps1',
  ].sort()
  return createHash('sha256').update(files.map((f) => `${f}:${fileSha(f)}`).join('\n')).digest('hex')
}
const GLOBAL_FINGERPRINT = globalFingerprint()

/** 任务指纹用于 --resume 校验：任务脚本 + variant + 全局 helper/fixture 指纹。 */
function taskFingerprint(id) {
  const files = [
    `setup/${id}.ps1`, `oracle/${id}.ps1`, `cleanup/${id}.ps1`, `simulate/${id}.ps1`,
    `variants/${id}.json`,
  ]
  return createHash('sha256').update([GLOBAL_FINGERPRINT, ...files.map((f) => `${f}:${fileSha(f)}`)].join('\n')).digest('hex')
}

let resumeSummary = null
if (resumeArg) {
  if (!existsSync(resumeArg)) {
    console.error(`verify-oracles: --resume file not found: ${resumeArg}`)
    process.exit(2)
  }
  try { resumeSummary = JSON.parse(readFileSync(resumeArg, 'utf8')) } catch (e) {
    console.error(`verify-oracles: invalid --resume JSON: ${resumeArg} (${e?.message || e})`)
    process.exit(2)
  }
}
const resumeResults = new Map()
if (resumeSummary && Array.isArray(resumeSummary.results)) {
  for (const r of resumeSummary.results) {
    if (!r || !r.id) continue
    if (resumeSummary.globalFingerprint !== GLOBAL_FINGERPRINT) break
    const rProfile = r.profile === 'realistic' ? 'realistic' : 'simple'
    const key = `${r.id}-v${r.variant || 1}-${rProfile}`
    if (!resumeSummary.taskFingerprints || resumeSummary.taskFingerprints[key] !== taskFingerprint(r.id)) continue
    if (r.status === 'PASS' && r.cleanupOk !== false && !r.cleanupDirty && !r.envError) resumeResults.set(key, r)
  }
}

// Same isolation as headless-run, but only for Notepad tasks. Dirty-only
// selections must not touch the user's TabState or require closing Notepad.
let tbJson = { ok: true, skipped: true }
if (needsTabState) {
  const tb = await runPsArgs(TABSTATE, ['backup'], 60000)
  tbJson = parseJson(tb.out)
  if (!tbJson?.ok) {
    console.error(`tabstate backup failed: ${tbJson?.reason || tb.err || tb.code}`)
    process.exit(2)
  }
  console.log(`tabstate backup: ${tbJson.backup || '(none)'} moved=${tbJson.moved ?? 0}${tbJson.already ? ' (already active)' : ''}`)
} else {
  console.log('tabstate: skipped (dirty tasks only)')
}

const results = []
let failed = 0
let envs = 0
let envRetries = 0
const work = []
for (const id of ORACLE_IDS) {
  const declared = Math.max(1, Number(taskMeta.get(id)?.variants) || 1)
  const isS4 = (taskMeta.get(id)?.stages || []).includes('S4')
  for (const profileName of profiles) {
    if (profileName === 'realistic' && !isS4) continue
    for (let variant = 1; variant <= Math.min(variantsRequested, declared); variant++) work.push({ id, variant, profile: profileName })
  }
}
const taskFingerprints = {}
for (const { id, variant, profile: profileName } of work) taskFingerprints[`${id}-v${variant}-${profileName}`] = taskFingerprint(id)

async function runTaskOnce(id, variant, profileName, attempt) {
  const s = (k) => join(root, k, `${id}.ps1`)
  const rec = {
    id, variant, profile: profileName, stages: taskMeta.get(id)?.stages || [], setupOk: false, emptyFail: false, simPass: false, simRepeat: false,
    pass2Skipped: false,
    cleanupOk: true, cleanupDirty: false, envError: null, envBlocked: false, envKind: null, ac2Skip: taskMeta.get(id)?.ac2 === 'none', notes: [],
    attempts: attempt,
  }
  const st = existsSync(s('setup'))
  const runKey = getRunKey(id)

  async function cleanupStep(phase) {
    if (!existsSync(s('cleanup'))) return
    const r = await runPs(s('cleanup'), id, 60000, variant, runKey, profileName)
    writeStep(id, `cleanup-${phase}`, r, variant, attempt, profileName)
    const j = parseJson(r.out)
    if (r.code === 'TIMEOUT' || r.code === 'SPAWN_ERR') {
      if (!rec.envError) {
        rec.envError = `${phase} cleanup: ${r.code} ${(r.err || '').slice(0, 240)}`
        rec.envKind = `cleanup_${String(r.code).toLowerCase()}`
        rec.envBlocked = true
      }
      rec.cleanupOk = false
      return
    }
    if (r.code === 2 || (j && (j.envError || j.envKind))) {
      if (!rec.envError) {
        rec.envError = `${phase} cleanup ENV: ${(j?.envError || r.err || '').slice(0, 240)}`
        rec.envKind = j?.envKind || 'cleanup_env'
        rec.envBlocked = true
      }
      rec.cleanupOk = false
      return
    }
    if (r.code !== 0 || j?.ok === false) rec.cleanupOk = false
    if (j?.dirty || j?.forced || j?.residual) {
      rec.cleanupDirty = true
      rec.cleanupOk = false
      rec.notes.push(`${phase} cleanup dirty/forced/residual: ${JSON.stringify({ dirty: j?.dirty, forced: j?.forced, residual: j?.residual, checks: j?.checks }).slice(0, 240)}`)
    }
  }

  await cleanupStep('initial')
  try {
    const doPass2 = !rec.ac2Skip && (fullPass2 || PASS2_SENSITIVE.has(id))
    let emptyCode = null
    const handleResult = (name, r) => {
      const j = parseJson(r.out)
      if (name === 'oracle-empty') emptyCode = r.code
      if (name === 'setup') rec.setupOk = r.code === 0
      if (name === 'oracle-pass') rec.simPass = r.code === 0
      if (name === 'oracle-pass-2') rec.simRepeat = r.code === 0
      // 仅脚本显式 ENV（exit 2 / structured envError|envKind）或 runner 级超时/启动失败记为 ENV；
      // 普通非零退出/断言失败为 FAIL（不再用关键词正则二次归类）。
      const explicitEnv = r.code === 2 || Boolean(j && (j.envError || j.envKind))
      if (r.code === 'TIMEOUT' || r.code === 'SPAWN_ERR') {
        rec.envError = `${name}: code=${r.code} ${(j?.envError || r.err || '').slice(0, 300)}`
        rec.envKind = `${name}_${String(r.code).toLowerCase()}`
        rec.envBlocked = true
        return 'break'
      }
      if (explicitEnv) {
        rec.envError = `${name}: code=${r.code} ${(j?.envError || r.err || '').slice(0, 300)}`
        rec.envKind = j?.envKind || 'script_env'
        rec.envBlocked = true
        return 'break'
      }
      if (name === 'setup' && r.code !== 0) {
        rec.notes.push('setup did not reach ok: ' + JSON.stringify(j?.checks || j?.envError || r.code).slice(0, 240))
      }
      if (r.code !== 0 && !['oracle-empty', 'setup'].includes(name)) {
        rec.notes.push(`${name}: code=${r.code} ${(r.err || '').slice(0, 200)}`)
      }
      return null
    }
    let stopped = false
    if (st && existsSync(s('setup'))) {
      const r = await runPs(s('setup'), id, 120000, variant, runKey, profileName)
      writeStep(id, 'setup', r, variant, attempt, profileName)
      stopped = handleResult('setup', r) === 'break'
    }
    if (!stopped) {
      const inner = [
        { name: 'oracle-empty', kind: 'oracle', script: s('oracle'), to: 120, stopOnEnv: true },
        ...(rec.ac2Skip ? [] : [
          { name: 'simulate', kind: 'simulate', script: s('simulate'), to: 120, stopOnEnv: true },
          { name: 'oracle-pass', kind: 'oracle', script: s('oracle'), to: 120, stopOnEnv: true },
          ...(doPass2 ? [{ name: 'oracle-pass-2', kind: 'oracle', script: s('oracle'), to: 120, stopOnEnv: true }] : []),
        ]),
      ]
      const present = []
      for (const x of inner) {
        if (!existsSync(x.script)) { rec.notes.push(`${x.name}: script missing`); continue }
        present.push(x)
      }
      if (!noBatch && present.length > 1) {
        const timeoutMs = present.reduce((sum, x) => sum + x.to * 1000, 0)
        const batch = await runPsBatch(present, id, timeoutMs, variant, runKey, profileName)
        for (let i = 0; i < present.length; i++) {
          const x = present[i]
          const r = batch.steps[i]
          if (!r || r.code === 'NOT_RUN') continue
          writeStep(id, x.name, r, variant, attempt, profileName)
          if (handleResult(x.name, r) === 'break') break
        }
      } else {
        for (const x of present) {
          const r = await runPs(x.script, id, x.to * 1000, variant, runKey, profileName)
          writeStep(id, x.name, r, variant, attempt, profileName)
          if (handleResult(x.name, r) === 'break') break
        }
      }
    }
    rec.emptyFail = emptyCode === 1
    if (!rec.ac2Skip && !doPass2) {
      rec.pass2Skipped = true
      rec.simRepeat = null
      rec.notes.push('oracle-pass-2 skipped (non-sensitive task; --full-pass2 to force)')
    }
  } finally {
    await cleanupStep('final')
  }

  const baseOk = rec.setupOk && rec.emptyFail && rec.cleanupOk && !rec.cleanupDirty && !rec.envError
  const ok = baseOk && (rec.ac2Skip || (rec.simPass && (rec.pass2Skipped || rec.simRepeat)))
  rec.status = rec.envBlocked ? 'ENV' : (!baseOk ? 'FAIL' : (rec.ac2Skip ? 'SKIP' : (ok ? 'PASS' : 'FAIL')))
  return rec
}

for (const { id, variant, profile: profileName } of work) {
  const key = `${id}-v${variant}-${profileName}`
  const pTag = profileName === 'realistic' ? ' realistic' : ''
  if (resumeResults.has(key)) {
    const prior = resumeResults.get(key)
    const resumed = { ...prior, profile: profileName, resumed: true, attempts: prior.attempts || 1 }
    results.push(resumed)
    console.log(`PASS ${id} v${variant}${pTag} (resumed; cleanup=${resumed.cleanupOk}${resumed.cleanupDirty ? ' dirty' : ''})`)
    continue
  }
  let rec = await runTaskOnce(id, variant, profileName, 1)
  rec.attempts = 1
  if (rec.status === 'ENV' && !noEnvRetry && rec.cleanupOk && !rec.cleanupDirty) {
    rec.firstFailure = { status: rec.status, envKind: rec.envKind, envError: rec.envError, attempts: 1 }
    envRetries++
    console.log(`ENV ${id} v${variant}${pTag} envKind=${rec.envKind || 'unknown'} — cleanup clean; retrying once`)
    const retry = await runTaskOnce(id, variant, profileName, 2)
    retry.attempts = 2
    retry.firstFailure = rec.firstFailure
    retry.envRetry = true
    if (retry.status === 'PASS') retry.notes = [...(retry.notes || []), 'passed on ENV retry (attempt 2)']
    rec = retry
  }
  rec.status = rec.status || (rec.envBlocked ? 'ENV' : 'FAIL')
  if (rec.status === 'FAIL') failed++
  if (rec.status === 'ENV') envs++
  console.log(`${rec.status} ${id} v${variant}${pTag} setup=${rec.setupOk} emptyFail=${rec.emptyFail} simPass=${rec.simPass} repeat=${rec.pass2Skipped ? 'skip' : rec.simRepeat} cleanup=${rec.cleanupOk}${rec.cleanupDirty ? ' dirty' : ''} attempts=${rec.attempts}${rec.envKind ? ` envKind=${rec.envKind}` : ''}${rec.envError ? ' envError=' + rec.envError : ''}${rec.notes.length ? ' notes=' + rec.notes.join(' ; ') : ''}`)
  results.push(rec)
}
if (envRetries) console.log(`envRetries=${envRetries}`)

// 阶段子汇总：全量运行一次即可同时得到 S4 等阶段的结果，发布门禁无需重复跑 S4。
const stageSummary = {}
for (const stage of [...new Set(results.flatMap((r) => r.stages || []))].sort()) {
  const rows = results.filter((r) => (r.stages || []).includes(stage))
  const counts = { total: rows.length, pass: 0, skip: 0, fail: 0, env: 0 }
  for (const r of rows) {
    if (r.status === 'PASS') counts.pass++
    else if (r.status === 'SKIP') counts.skip++
    else if (r.status === 'ENV') counts.env++
    else counts.fail++
  }
  stageSummary[stage] = counts
}

let trJson = { ok: true, skipped: true }
if (needsTabState) {
  const tr = await runPsArgs(TABSTATE, ['restore'], 60000)
  trJson = parseJson(tr.out)
  if (!trJson?.ok) {
    console.error(`tabstate restore failed: ${trJson?.reason || tr.err || tr.code}`)
    if (trJson?.backup) console.error(`backup kept at: ${trJson.backup}`)
    failed++
  }
}
try {
  writeFileSync(join(LOG_DIR, 'summary.json'), JSON.stringify({
    startedAt: STAMP, stage: stageArg || null, stageFilter,
    isolation: isolationFilter || 'mixed',
    variants: variantsRequested,
    profile, profiles,
    strictEnv, resume: resumeArg || null, envRetries,
    globalFingerprint: GLOBAL_FINGERPRINT, taskFingerprints,
    tabState: { backup: tbJson, restore: trJson }, stageSummary, results,
  }, null, 2))
} catch { /* 忽略 */ }

const pass = results.filter((r) => r.status === 'PASS').length
console.log(`\nverify-oracles: ${pass}/${work.length} PASS${envs ? ` + ${envs} ENV` : ''}${failed ? ` (${failed} FAIL)` : ''}${envRetries ? ` (envRetries=${envRetries})` : ''}${resumeArg ? ' resume=on' : ''} tasks=${ORACLE_IDS.length} variants=${variantsRequested} profile=${profile} stage=${stageArg || 'all'}`)
const stageParts = Object.entries(stageSummary).map(([stage, c]) => {
  const bits = [`${c.pass}/${c.total} PASS`]
  if (c.skip) bits.push(`+ ${c.skip} SKIP`)
  if (c.env) bits.push(`+ ${c.env} ENV`)
  if (c.fail) bits.push(`+ ${c.fail} FAIL`)
  return `${stage}: ${bits.join(' ')}`
})
if (stageParts.length) console.log(`阶段汇总: ${stageParts.join('; ')}`)
console.log(`logs -> ${LOG_DIR}`)
process.exit(failed ? 1 : (strictEnv && envs > 0 ? 2 : 0))
