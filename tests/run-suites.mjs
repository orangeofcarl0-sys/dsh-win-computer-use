/**
 * run-suites.mjs —— 并行运行 package.json#scripts.test 列出的离线套件（不改变断言）。
 *
 * 用法：
 *   node tests/run-suites.mjs
 *   node tests/run-suites.mjs --concurrency 4 --timeout-ms 120000 --out %TEMP%/offline-suites.json
 *
 * 每套件独立进程、独立临时目录（tests/lib/harness.mjs 已隔离）；任一失败退出非 0；
 * 输出流式写入唯一日志（避免交错），汇总打印每套件状态/耗时与失败套件最后若干行。
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const concurrency = Math.max(1, Math.min(16, Number(val('concurrency', '4')) || 4))
const timeoutMs = Math.max(10_000, Number(val('timeout-ms', '120000')) || 120000)
const outPath = val('out', '')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const parts = String(pkg.scripts?.test || '').split('&&').map((s) => s.trim()).filter(Boolean)
const commands = []
for (const p of parts) {
  const m = p.match(/^node\s+(.+)$/)
  if (!m) { console.error(`run-suites: unsupported test script command: ${p}`); process.exit(2) }
  const args = m[1].split(/\s+/).filter(Boolean)
  const script = args[0]
  const label = script.replace(/^tests\//, '').replace(/\.mjs$/, '')
  commands.push({ label, script, args })
}
if (!commands.length) { console.error('run-suites: no test commands found in package.json scripts.test'); process.exit(2) }

function runOne(cmd) {
  return new Promise((resolve) => {
    const started = Date.now()
    const p = spawn(process.execPath, [cmd.script, ...cmd.args.slice(1)], {
      cwd: root, env: { ...process.env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    let timedOut = false
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      timedOut = true
      try { p.kill('SIGKILL') } catch {}
      try { spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }) } catch {}
    }, timeoutMs)
    p.stdout.on('data', (d) => { out += String(d) })
    p.stderr.on('data', (d) => { err += String(d) })
    p.on('error', (e) => {
      if (settled) return
      settled = true; clearTimeout(timer)
      resolve({ label: cmd.label, ok: false, code: 'SPAWN_ERR', ms: Date.now() - started, tail: String(e?.message || e) })
    })
    p.on('close', (code) => {
      if (settled) return
      settled = true; clearTimeout(timer)
      const lines = `${out}\n${err}`.split(/\r?\n/).filter(Boolean)
      resolve({
        label: cmd.label, ok: code === 0 && !timedOut, code: timedOut ? 'TIMEOUT' : code,
        ms: Date.now() - started, tail: lines.slice(-20).join('\n'),
      })
    })
  })
}

const startedAll = Date.now()
const results = []
let next = 0
async function worker() {
  while (true) {
    const i = next++
    if (i >= commands.length) return
    const r = await runOne(commands[i])
    results.push(r)
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.label} (${r.ms}ms${r.code !== 0 ? ` code=${r.code}` : ''})`)
    if (!r.ok) console.log(r.tail.split('\n').map((l) => `  ${l}`).join('\n'))
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, commands.length) }, () => worker()))
results.sort((a, b) => commands.findIndex((c) => c.label === a.label) - commands.findIndex((c) => c.label === b.label))
const failed = results.filter((r) => !r.ok)
const durationMs = Date.now() - startedAll
console.log(`\n离线套件：${results.length - failed.length}/${results.length} 通过，${failed.length} 失败（并发 ${concurrency}，${durationMs}ms）`)
const report = {
  startedAt: new Date(startedAll).toISOString(), durationMs, concurrency,
  total: results.length, passed: results.length - failed.length, failed: failed.length,
  suites: results.map((r) => ({ label: r.label, ok: r.ok, code: r.code, ms: r.ms })),
  failures: failed.map((r) => ({ label: r.label, code: r.code, tail: r.tail })),
}
if (outPath) {
  try { writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8') } catch (e) { console.error(`report write failed: ${e?.message || e}`) }
}
process.exit(failed.length ? 1 : 0)
