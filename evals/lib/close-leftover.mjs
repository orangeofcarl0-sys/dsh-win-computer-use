#!/usr/bin/env node
/**
 * close-leftover.mjs — safely close a recorded leftover window from
 * ~/.dsh/s4-evals/_leftovers/<task>-<stamp>.json.
 *
 * Verifies the copied stateRaw HMAC (key at _keys/<task>.key) and then
 * HWND + PID + processStart (+ titleNeedle/className when recorded) before
 * closing. Refuses unsigned/tampered/mismatched records; never closes by title
 * or process name alone.
 *
 * Usage: node evals/lib/close-leftover.mjs <leftover.json> [--dry-run]
 */
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

const file = process.argv[2]
const dryRun = process.argv.includes('--dry-run')
function out(obj, code) {
  console.log(JSON.stringify(obj))
  process.exit(code)
}
if (!file || !existsSync(file)) out({ ok: false, error: 'leftover file missing' }, 2)
let rec = null
try { rec = JSON.parse(readFileSync(file, 'utf8')) } catch { out({ ok: false, error: 'leftover JSON invalid' }, 2) }
const task = String(rec?.task || '').toLowerCase()
const raw = String(rec?.stateRaw || '')
if (!task || !raw) out({ ok: false, error: 'leftover has no task/stateRaw' }, 2)

const keyPath = join(homedir(), '.dsh', 's4-evals', '_keys', `${task}.key`)
let key = ''
try { key = readFileSync(keyPath, 'utf8').trim() } catch {}
if (!/^[0-9a-f]{64}$/.test(key)) out({ ok: false, error: 'signing key unavailable; refusing to act on unsigned record' }, 2)
const m = raw.match(/,"_sig":"([0-9a-f]{64})"\s*}\s*$/)
if (!m) out({ ok: false, error: 'stateRaw has no signature; refusing to act' }, 2)
const unsigned = raw.slice(0, m.index) + '}'
const expected = createHmac('sha256', Buffer.from(key, 'utf8')).update(Buffer.from(unsigned, 'utf8')).digest('hex')
if (expected !== m[1]) out({ ok: false, error: 'stateRaw signature mismatch; refusing to act' }, 2)
let state = null
try { state = JSON.parse(unsigned) } catch { out({ ok: false, error: 'signed state JSON invalid' }, 2) }
const hwnd = Number(state.hwnd || 0)
const pid = Number(state.pid || 0)
const start = String(state.processStart || '')
if (!(hwnd > 0) || !(pid > 0) || !start) out({ ok: false, error: 'record lacks hwnd/pid/processStart' }, 2)
const payload = Buffer.from(JSON.stringify({
  hwnd, pid, processStart: start,
  className: String(state.className || ''),
  titleNeedles: Array.isArray(state.titleNeedle) ? state.titleNeedle.map(String) : [],
  dryRun,
}), 'utf8').toString('base64')

const ps = `
$ErrorActionPreference = 'Stop'
$s = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}')) | ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class S4LeftoverWin32 {
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
function Refuse([string]$why) { [ordered]@{ ok = $false; refused = $true; reason = $why } | ConvertTo-Json -Compress; exit 0 }
$h = [IntPtr][long]$s.hwnd
if (-not [S4LeftoverWin32]::IsWindow($h)) {
  [ordered]@{ ok = $true; alreadyGone = $true; hwnd = [long]$s.hwnd } | ConvertTo-Json -Compress; exit 0
}
$wpid = 0
[void][S4LeftoverWin32]::GetWindowThreadProcessId($h, [ref]$wpid)
if ([int]$wpid -ne [int]$s.pid) { Refuse "hwnd pid mismatch ($wpid != $($s.pid))" }
$proc = $null
try { $proc = Get-Process -Id ([int]$s.pid) -ErrorAction Stop } catch { Refuse 'process not found' }
if ($proc.StartTime.ToString('o') -ne [string]$s.processStart) { Refuse 'process start time mismatch' }
if ($s.className) {
  $sb = New-Object Text.StringBuilder 256
  [void][S4LeftoverWin32]::GetClassName($h, $sb, 256)
  if ($sb.ToString() -ne [string]$s.className) { Refuse 'window class mismatch' }
}
if (@($s.titleNeedles).Count -gt 0) {
  $tb = New-Object Text.StringBuilder 512
  [void][S4LeftoverWin32]::GetWindowText($h, $tb, 512)
  $title = $tb.ToString()
  $hit = $false
  foreach ($n in @($s.titleNeedles)) { if ($n -and $title.IndexOf([string]$n, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $hit = $true } }
  if (-not $hit) { Refuse 'window title does not match recorded needles' }
}
if ($s.dryRun) { [ordered]@{ ok = $true; verified = $true; dryRun = $true; hwnd = [long]$s.hwnd } | ConvertTo-Json -Compress; exit 0 }
try {
  $el = [System.Windows.Automation.AutomationElement]::FromHandle($h)
  if ($el) { $wp = $el.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern); if ($wp) { $wp.Close() } }
} catch {}
Start-Sleep -Milliseconds 900
if ([S4LeftoverWin32]::IsWindow($h)) { [void][S4LeftoverWin32]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero); Start-Sleep -Milliseconds 1200 }
$closed = -not [S4LeftoverWin32]::IsWindow($h)
[ordered]@{ ok = $closed; closed = $closed; verified = $true; hwnd = [long]$s.hwnd } | ConvertTo-Json -Compress
`
const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
  encoding: 'utf8', timeout: 20000, windowsHide: true,
})
let res = null
try { res = JSON.parse(String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop()) } catch {}
if (!res) out({ ok: false, error: 'verifier returned no JSON', stderr: String(r.stderr || '').slice(0, 200) }, 1)
if (res.refused) out({ ok: false, refused: true, reason: res.reason }, 1)
out(res, res.ok ? 0 : 1)
