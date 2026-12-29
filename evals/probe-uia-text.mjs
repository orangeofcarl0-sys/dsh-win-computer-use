/**
 * probe-uia-text.mjs - live WPF TextBox probe for PTC selectText.
 *
 * Creates a self-owned WPF window with a TextBox, runs tools/uia-text.ps1 for
 * text / prefix+suffix / cursor_before / cursor_after / not_found, then closes
 * only the exact HWND. No process-name cleanup, no user windows.
 *
 * Usage: node evals/probe-uia-text.mjs
 * Exit: 0 PASS, 1 FAIL, 2 BLOCKED/ENV (non-Windows, fixture did not start).
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

if (process.platform !== 'win32') {
  console.log('BLOCKED: selectText probe requires Windows UIA')
  process.exit(2)
}

const dir = mkdtempSync(join(tmpdir(), 'cua-text-probe-'))
const fixture = join(dir, 'fixture.ps1')
const stateFile = join(dir, 'state.json')
const closeFile = join(dir, 'close.ps1')
const stamp = Date.now().toString(36)
const title = `CUA-TEXT-FIXTURE-${stamp}`

writeFileSync(fixture, `
param([Parameter(Mandatory = $true)][string]$StateFile, [Parameter(Mandatory = $true)][string]$Title)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$app = New-Object System.Windows.Application
$win = New-Object System.Windows.Window
$win.Title = $Title
$win.Left = 140
$win.Top = 140
$win.Width = 520
$win.Height = 320
$win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
$tb = New-Object System.Windows.Controls.TextBox
$tb.Text = 'alpha beta gamma delta'
$tb.FontSize = 18
$tb.Margin = New-Object System.Windows.Thickness(20)
$tb.AcceptsReturn = $true
$tb.VerticalScrollBarVisibility = 'Auto'
$win.Content = $tb
$script:state = [ordered]@{
  hwnd = 0; pid = [int]$PID; title = [string]$win.Title
  screenX = 0; screenY = 0; text = [string]$tb.Text
  selectionStart = 0; selectionLength = 0; selectedText = ''
}
function Write-State {
  [System.IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
}
$tb.Add_SelectionChanged({
  try {
    $script:state.selectionStart = [int]$tb.SelectionStart
    $script:state.selectionLength = [int]$tb.SelectionLength
    $script:state.selectedText = [string]$tb.SelectedText
    Write-State
  } catch {}
})
$win.Add_ContentRendered({
  $helper = New-Object System.Windows.Interop.WindowInteropHelper($win)
  $p = $tb.PointToScreen((New-Object System.Windows.Point(40, 30)))
  $script:state.hwnd = [long]$helper.Handle
  $script:state.screenX = [int][Math]::Round($p.X); $script:state.screenY = [int][Math]::Round($p.Y)
  $script:state.text = [string]$tb.Text
  Write-State
})
[void]$win.ShowDialog()
`, 'utf8')

writeFileSync(closeFile, `
param([Parameter(Mandatory = $true)][long]$Hwnd)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaTextClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
[void][CuaTextClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
`, 'utf8')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitSelection(pred, timeoutMs = 1500) {
  const until = Date.now() + timeoutMs
  let cur = null
  while (Date.now() < until) {
    try { cur = JSON.parse(readFileSync(stateFile, 'utf8')) } catch { cur = null }
    if (cur && pred(cur)) return cur
    await sleep(40)
  }
  return cur
}
const selSummary = (s) => ({ start: s?.selectionStart, length: s?.selectionLength, text: s?.selectedText })
const ps = process.env.DSH_POWERSHELL || 'powershell.exe'
const child = spawn(ps, ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fixture, '-StateFile', stateFile, '-Title', title], {
  windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
})
let stderr = ''
child.stderr.setEncoding('utf8')
child.stderr.on('data', (d) => { stderr += d })

let state = null
for (let i = 0; i < 100; i++) {
  if (existsSync(stateFile)) {
    try { state = JSON.parse(readFileSync(stateFile, 'utf8')) } catch { state = null }
    if (state?.hwnd && state?.pid) break
  }
  await sleep(100)
}

const results = []
function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function runSidecar(text, opts = {}) {
  const b64 = (v) => Buffer.from(String(v), 'utf8').toString('base64')
  const req = JSON.stringify({
    hwnd: state.hwnd, pid: state.pid, screenX: state.screenX, screenY: state.screenY,
    textB64: b64(text),
    prefixB64: opts.prefix ? b64(opts.prefix) : '',
    suffixB64: opts.suffix ? b64(opts.suffix) : '',
    selectionType: opts.selectionType || 'text',
  })
  const argv = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'tools/uia-text.ps1']
  const r = spawnSync(ps, argv, {
    cwd: process.cwd(), input: `${req}\n`, encoding: 'utf8', timeout: 20000, windowsHide: true,
  })
  const lines = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean)
  const line = lines.filter((x) => !/"ready"\s*:\s*true/.test(x)).pop() || lines.pop()
  try { return JSON.parse(line) } catch { return { ok: false, code: 'probe_parse_failed', error: line || String(r.stderr || '').slice(0, 300) } }
}

try {
  if (!state) {
    console.log(`BLOCKED: fixture did not start${stderr ? `: ${stderr.slice(0, 300)}` : ''}`)
    process.exitCode = 2
  } else {
    if (Number(state.pid) !== Number(child.pid)) {
      record('fixture pid matches state', false, `state=${state.pid} child=${child.pid}`)
    } else {
      record('fixture pid matches state', true, `pid=${state.pid}`)
    }
    record('fixture title/token', String(state.title || '').includes(stamp), JSON.stringify(state.title))
    record('fixture text', String(state.text) === 'alpha beta gamma delta', JSON.stringify(state.text))

    const text = runSidecar('beta')
    const stText = await waitSelection((s) => s.selectionStart === 6 && s.selectionLength === 4 && s.selectedText === 'beta')
    record('text=beta', text.ok === true && text.selectedText === 'beta'
      && stText?.selectionStart === 6 && stText?.selectionLength === 4 && stText?.selectedText === 'beta',
      JSON.stringify({ code: text.code, sidecar: text.selectedText, fixture: selSummary(stText) }))
    const pref = runSidecar('gamma', { prefix: 'beta ', suffix: ' delta', selectionType: 'text' })
    const stPref = await waitSelection((s) => s.selectionStart === 11 && s.selectionLength === 5 && s.selectedText === 'gamma')
    record('prefix/suffix=gamma', pref.ok === true && pref.selectedText === 'gamma'
      && stPref?.selectionStart === 11 && stPref?.selectionLength === 5 && stPref?.selectedText === 'gamma',
      JSON.stringify({ code: pref.code, sidecar: pref.selectedText, fixture: selSummary(stPref) }))
    const before = runSidecar('beta', { selectionType: 'cursor_before' })
    const stBefore = await waitSelection((s) => s.selectionStart === 6 && s.selectionLength === 0)
    record('cursor_before', before.ok === true && before.selectedText === ''
      && stBefore?.selectionStart === 6 && stBefore?.selectionLength === 0 && stBefore?.selectedText === '',
      JSON.stringify({ code: before.code, sidecar: before.selectedText, fixture: selSummary(stBefore) }))
    const after = runSidecar('beta', { selectionType: 'cursor_after' })
    const stAfter = await waitSelection((s) => s.selectionStart === 10 && s.selectionLength === 0)
    record('cursor_after', after.ok === true && after.selectedText === ''
      && stAfter?.selectionStart === 10 && stAfter?.selectionLength === 0 && stAfter?.selectedText === '',
      JSON.stringify({ code: after.code, sidecar: after.selectedText, fixture: selSummary(stAfter) }))
    const missing = runSidecar('nosuch', { selectionType: 'text' })
    record('not_found diagnostic', missing.ok === false && missing.code === 'text_not_found', JSON.stringify({ code: missing.code }))
  }
} finally {
  if (state?.hwnd) {
    spawnSync(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', closeFile, '-Hwnd', String(state.hwnd)], {
      encoding: 'utf8', timeout: 10000, windowsHide: true,
    })
  }
  for (let i = 0; i < 30; i++) {
    if (child.exitCode !== null) break
    await sleep(100)
  }
  if (child.exitCode === null) {
    try { child.kill() } catch { /* exact test PID only */ }
  }
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok)
if (process.exitCode === 2) {
  process.exit(2)
}
if (failed.length > 0) {
  console.log(`RESULT: FAIL ${failed.length}/${results.length}`)
  process.exit(1)
}
console.log(`RESULT: PASS ${results.length}/${results.length}`)
