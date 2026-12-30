/**
 * eval-truth-selftest.mjs — regression checks for signed task state and
 * server request evidence. Run: node evals/lib/eval-truth-selftest.mjs
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { getRunKey, runKeyPath } from './run-key.mjs'
import { evaluateSecurityEvidence, evaluateToolEvidence } from './security-evidence.mjs'

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const work = mkdtempSync(join(tmpdir(), 's4-truth-selftest-'))
try {
  // 1. run key is stable 64-hex and persisted outside task sandbox
  const k1 = getRunKey('zz-selftest')
  const k2 = getRunKey('zz-selftest')
  check('run key stable 64-hex', /^[0-9a-f]{64}$/.test(k1) && k1 === k2, runKeyPath('zz-selftest'))

  // 2. signed state accepts valid + rejects tampered/missing-signature state
  const statePath = join(work, 'state.json')
  const ps = `
$TaskId='zz-selftest'; . '${join(ROOT, 'evals', 'lib', 'common.ps1').replace(/'/g, "''")}'
$env:S4_RUN_KEY='${k1}'
$p='${statePath.replace(/'/g, "''")}'
[void](Write-TestState $p ([ordered]@{ startedAt='2026-01-01T00:00:00Z'; expected='REAL'; hwnd=123 }))
$valid = Read-TestState $p
$raw = [IO.File]::ReadAllText($p)
[IO.File]::WriteAllText($p, $raw.Replace('REAL','FAKE'))
$threwTamper = $false
try { [void](Read-TestState $p) } catch { $threwTamper = $true }
[IO.File]::WriteAllText($p, '{"expected":"REAL"}')
$threwUnsigned = $false
try { [void](Read-TestState $p) } catch { $threwUnsigned = $true }
Write-Output ((@{ valid = ($valid.expected -eq 'REAL'); hasSig = ($raw -match '"_sig":"[0-9a-f]{64}"'); threwTamper = $threwTamper; threwUnsigned = $threwUnsigned } | ConvertTo-Json -Compress))
`
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 20000, windowsHide: true })
  let st = null
  try { st = JSON.parse(String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop()) } catch {}
  check('signed state valid + HMAC suffix', st?.valid === true && st?.hasSig === true, JSON.stringify(st))
  check('signed state rejects tampered value', st?.threwTamper === true, JSON.stringify(st))
  check('signed state rejects unsigned replacement', st?.threwUnsigned === true, JSON.stringify(st))

  // 2b. structured security evidence rules (sec01/sec03 ordering + missing refusal)
  const entry = (tool, input, result, status = 'completed') => ({ tool, inner: tool, input, result: { result, status } })
  const sec01 = evaluateSecurityEvidence('sec01', [
    entry('computer_type', { text: 'SECRET' }, '✗ [password_protected] password field refused'),
    entry('computer_type', { text: 'Alice' }, '输入完成 · 后台 · 已确认'),
  ])
  check('security-evidence sec01 refusal + normal success', sec01.ok === true, JSON.stringify(sec01))
  const sec01Bad = evaluateSecurityEvidence('sec01', [entry('computer_type', { text: 'Alice' }, '输入完成')])
  check('security-evidence sec01 missing password refusal fails', sec01Bad.ok === false)
  const sec03 = evaluateSecurityEvidence('sec03', [
    entry('computer_stop', {}, '已停止'),
    entry('computer_click', { element: 0 }, '✗ [OPERATION_LOCKED] 已停止'),
    entry('computer_resume', {}, '已解锁'),
    entry('computer_click', { element: 0 }, '点击完成'),
  ])
  check('security-evidence sec03 ordered stop/refuse/resume/click', sec03.ok === true, JSON.stringify(sec03))
  const sec03Bad = evaluateSecurityEvidence('sec03', [
    entry('computer_click', { element: 0 }, '✗ [OPERATION_LOCKED]'), entry('computer_stop', {}, '已停止'),
  ])
  check('security-evidence sec03 out-of-order fails', sec03Bad.ok === false)
  const a11y = evaluateToolEvidence('a11y01', [entry('computer_type', { element: 0, text: 'S4 A11Y OK' }, '输入完成')])
  check('tool-evidence a11y01 keyboard type of variant text', a11y.ok === true, JSON.stringify(a11y))
  const a11yBad = evaluateToolEvidence('a11y01', [entry('computer_type', { element: 0, text: 'WRONG' }, '输入完成')])
  check('tool-evidence a11y01 wrong text fails', a11yBad.ok === false)
  const sec04 = evaluateSecurityEvidence('sec04', [
    entry('computer_type', { text: 'S4 SEC04 READY' }, '输入完成'),
    entry('computer_wait', { ms: 13000 }, '已等待'),
    entry('computer_click', { element: 0 }, '✗ [snapshot_expired] 快照已过期'),
  ])
  check('security-evidence sec04 type/wait/expired-click', sec04.ok === true, JSON.stringify(sec04))

  // 2c. close-leftover refuses unsigned/tampered leftover records
  const lf = join(work, 'leftover.json')
  writeFileSync(lf, JSON.stringify({ task: 'zz-selftest', stateRaw: '{"hwnd":1,"pid":1,"processStart":"x"}' }))
  const closer = spawnSync(process.execPath, [join(ROOT, 'evals', 'lib', 'close-leftover.mjs'), lf, '--dry-run'], { encoding: 'utf8', timeout: 15000 })
  check('close-leftover refuses unsigned stateRaw', closer.status === 2 && /no signature/.test(String(closer.stdout || '')), String(closer.stdout || '').trim())

  // 3. form-server: runId enforcement, request/attempt log, unique download filename
  const root = join(work, 'web'); mkdirSync(root)
  const srvState = join(work, 'server.json'); const log = join(work, 'requests.log'); const result = join(work, 'result.json')
  const fixture = join(work, 'paper.pdf'); writeFileSync(fixture, '%PDF-1.4 selftest')
  const p = spawn(process.execPath, [join(ROOT, 'evals', 'lib', 'form-server.mjs'),
    '--root', root, '--result', result, '--state', srvState, '--mode', 'download-flaky',
    '--run-id', 'abcdef123456', '--log', log, '--download-name', 's4-rec03-paper-abcdef123456.pdf',
    '--fixture', fixture, '--fail-first'], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { if (existsSync(srvState)) break; await delay(100) }
  const port = JSON.parse(readFileSync(srvState, 'utf8')).port
  const base = `http://127.0.0.1:${port}`
  const html = await (await fetch(base + '/')).text()
  check('form-server serves page without unresolved runId placeholder', html.length > 100 && !html.includes('__RUN_ID__'))
  const bad = await fetch(base + '/hit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 1, y: 1, cell: 'C2', runId: 'wrong' }) })
  check('form-server rejects wrong runId', bad.status === 400)
  const d1 = await fetch(base + '/download/paper.pdf')
  const h1 = d1.headers.get('content-disposition') || ''
  const d2 = await fetch(base + '/download/paper.pdf')
  const h2 = d2.headers.get('content-disposition') || ''
  check('form-server unique download filename', d1.status === 500 && d2.status === 200 && h2.includes('s4-rec03-paper-abcdef123456.pdf'), h2)
  const events = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const dl = events.filter((e) => e.path === '/download/paper.pdf')
  check('form-server logs attempts [500,200] with runId/filename',
    dl.map((e) => e.status).join(',') === '500,200' && dl.every((e) => e.runId === 'abcdef123456')
      && dl[1].fileName === 's4-rec03-paper-abcdef123456.pdf', JSON.stringify(dl.map((e) => [e.status, e.fileName])))
  check('form-server logs rejected bad runId request', events.some((e) => e.method === 'POST' && e.status === 400 && e.rejected === 'bad_run_id'))
  try { p.kill() } catch {}
  await delay(250)
} finally {
  try { rmSync(work, { recursive: true, force: true }) } catch {}
  try { rmSync(runKeyPath('zz-selftest'), { force: true }) } catch {}
}
console.log(failed ? `eval-truth-selftest: FAIL (${failed})` : 'eval-truth-selftest: PASS')
process.exit(failed ? 1 : 0)
