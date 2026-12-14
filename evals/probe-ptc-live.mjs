/**
 * probe-ptc-live.mjs —— 无模型真机 live 探针：paste 与 inputGap（不进入 npm 包）。
 *
 * 自建 WPF fixture（TextBox + Button，唯一标题），直接加载当前工作树插件 + 真实 cua-driver；
 * 只按精确 HWND/PID 关闭 fixture，不按进程名杀进程，不触碰用户窗口。
 *
 * 用法：
 *   node evals/probe-ptc-live.mjs --case paste
 *   node evals/probe-ptc-live.mjs --case inputgap
 * 退出：0 PASS，1 FAIL，2 BLOCKED/ENV。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

const args = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : dflt
}
const CASE = val('case', 'paste')

const checks = []
function record(name, ok, detail = '') {
  const rec = { name, ok, detail: String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) }
  checks.push(rec)
  if (ok === null) console.log(`NOTE ${name}${rec.detail ? ` — ${rec.detail}` : ''}`)
  else console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${rec.detail ? ` — ${rec.detail}` : ''}`)
}

const work = mkdtempSync(join(tmpdir(), 'cua-ptc-live-'))
const stateFile = join(work, 'state.json')
const fixturePath = join(work, 'fixture.ps1')
const closePath = join(work, 'close.ps1')
const stamp = Date.now().toString(36)
const title = `CUA-PTC-LIVE-${stamp}`

writeFileSync(fixturePath, `
param([Parameter(Mandatory = $true)][string]$StateFile, [Parameter(Mandatory = $true)][string]$Title)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$script:state = [ordered]@{
  ok = $true; owned = $true; pid = $PID; hwnd = 0; title = $Title
  text = ''; clicks = 0; focus = ''; at = (Get-Date).ToString('o')
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
}
$app = New-Object System.Windows.Application
$win = New-Object System.Windows.Window
$win.Title = $Title
$win.Left = 180; $win.Top = 180; $win.Width = 520; $win.Height = 260
$win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
$root = New-Object System.Windows.Controls.StackPanel
$tb = New-Object System.Windows.Controls.TextBox
$tb.Text = 'SEED'; $tb.Height = 30; $tb.Margin = '12,12,12,8'; $tb.FontSize = 16
[System.Windows.Automation.AutomationProperties]::SetName($tb, 'Input')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($tb, 'Input')
$btn = New-Object System.Windows.Controls.Button
$btn.Content = 'ClickMe'; $btn.Height = 34; $btn.Margin = '12,0,12,8'
[System.Windows.Automation.AutomationProperties]::SetName($btn, 'ClickMe')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($btn, 'ClickMe')
$status = New-Object System.Windows.Controls.TextBox
$status.IsReadOnly = $true; $status.Height = 28; $status.Margin = '12,0,12,8'
$status.Text = 'READY'
[System.Windows.Automation.AutomationProperties]::SetName($status, 'Status')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($status, 'Status')
$tb.Add_TextChanged({ try { $script:state.text = [string]$tb.Text; Write-State } catch {} })
$btn.Add_Click({ try { $script:state.clicks = [int]$script:state.clicks + 1; $status.Text = 'CLICKS:' + $script:state.clicks; Write-State } catch {} })
$tb.Add_GotFocus({ try { $script:state.focus = 'Input'; Write-State } catch {} })
[void]$root.Children.Add($tb)
[void]$root.Children.Add($btn)
[void]$root.Children.Add($status)
$win.Content = $root
$win.Add_ContentRendered({
  try {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($win)
    $script:state.hwnd = [long]$helper.Handle
    $script:state.text = [string]$tb.Text
    Write-State
    [void]$tb.Focus()
  } catch {}
})
[void]$win.ShowDialog()
`, 'utf8')

writeFileSync(closePath, `
param([Parameter(Mandatory = $true)][long]$Hwnd)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaLiveClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
[void][CuaLiveClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
`, 'utf8')

function readState() {
  try { return JSON.parse(readFileSync(stateFile, 'utf8')) } catch { return null }
}

function psSync(script, extra = [], timeoutMs = 15000) {
  return spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script, ...extra], {
    encoding: 'utf8', timeout: timeoutMs, windowsHide: true,
  })
}

let fixture = null
let fixtureState = null
let plugin = null
let defs = new Map()
let agent = null

function makeCtx() {
  const services = {
    attachments: {
      imageLimits: { maxImageBytes: 5e6, maxImagePixels: 4e7, maxImagesPerMessage: 20, maxMessageImageBytes: 1e8, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
      async saveImage(input) {
        return { attachmentId: 'sha256:' + 'a'.repeat(64), mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
      },
      async validateImage() {},
      async readImage(ref) { return { ref, data: new Uint8Array([1]) } },
    },
    llm: {
      async resolveModelInfo(provider, model) { return { provider, id: model, inputModalities: ['text', 'image'] } },
      async * stream() { throw new Error('stub') },
    },
    approval: { async request() { return 'allowed-once' } },
    agents: { list: () => [], get: () => null },
  }
  const registered = new Map()
  return {
    services,
    registered,
    ctx: {
      get: (n) => services[n],
      logger: { info() {}, warn() {}, error() {} },
      on: () => () => {},
      tools: {
        register(def) { registered.set(def.name, def); return () => registered.delete(def.name) },
        include() {},
      },
      toolsRuntime: null,
    },
  }
}

async function applyPlugin(extraConfig = {}) {
  const mod = await import(pathToFileURL(join(ROOT, 'index.js')).href + `?case=${CASE}-${Date.now()}`)
  const { ctx } = makeCtx()
  mod.default.apply(ctx, {
    ttlMs: 60000, maxElements: 300, deliveryMode: 'auto', nativeImage: 'auto',
    passwordScan: 'off', actionGuard: 'off', ...extraConfig,
  })
  plugin = mod
  defs = new Map(mod.toolDefinitions().map((d) => [d.name, d]))
  agent = {
    id: `live-probe-${CASE}`,
    options: { provider: 'p', model: 'm' },
    session: {
      id: `live-probe-${CASE}`,
      header: { origin: 'main' },
      requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
    },
  }
}

async function call(name, args = {}) {
  const def = defs.get(name)
  if (!def) throw new Error(`tool not defined: ${name}`)
  const exec = {
    agent,
    signal: new AbortController().signal,
    get signalSet() { return true },
  }
  try {
    const value = await def.execute(args, exec)
    return { ok: true, value }
  } catch (err) {
    return {
      ok: false,
      error: { name: err?.name, code: err?.code, message: String(err?.message || err), details: err?.details },
    }
  }
}

async function waitForState(pred, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const st = readState()
    if (st && pred(st)) return st
    await delay(100)
  }
  return readState()
}

async function cleanup() {
  if (fixtureState?.hwnd) {
    try {
      spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', closePath, '-Hwnd', String(fixtureState.hwnd)], {
        encoding: 'utf8', timeout: 10000, windowsHide: true,
      })
    } catch {}
  }
  if (fixture) {
    for (let i = 0; i < 30; i++) {
      if (fixture.exitCode !== null) break
      await delay(100)
    }
    if (fixture.exitCode === null) {
      try { fixture.kill() } catch {} // exact test-owned child PID only
    }
  }
  try { plugin?.toolDefinitions && await import(pathToFileURL(join(ROOT, 'lib', 'backgroundInput.js')).href).then((m) => m.stopBackgroundInput?.()).catch(() => {}) } catch {}
  try { rmSync(work, { recursive: true, force: true }) } catch {}
}

async function startFixture() {
  fixture = spawn(PS, ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fixturePath, '-StateFile', stateFile, '-Title', title], {
    windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
  })
  let stderr = ''
  fixture.stderr.setEncoding('utf8')
  fixture.stderr.on('data', (d) => { stderr += d })
  fixtureState = await waitForState((s) => s.hwnd > 0 && s.pid === fixture.pid, 30000)
  if (!fixtureState?.hwnd) throw new Error(`fixture did not start: ${stderr.slice(0, 400)}`)
  return fixtureState
}

async function casePaste() {
  const st = await startFixture()
  await applyPlugin({ ptcBridge: 'on', inputGapMs: 0, deliveryMode: 'auto' })
  record('paste fixture started', st.pid === fixture.pid && st.hwnd > 0, { pid: st.pid, hwnd: st.hwnd })

  const before = await call('computer_clipboard', { action: 'read' })
  const originalClipboard = before.ok && before.value?.ok === true && typeof before.value.text === 'string'
    ? before.value.text : null
  record('paste clipboard pre-read', before.ok && before.value?.ok === true,
    { ok: before.value?.ok, hasText: originalClipboard !== null && originalClipboard.length > 0 })

  const mark = `LIVE-PASTE-${stamp}`
  const pasted = await call('computer_cua', {
    method: 'paste',
    params: { appHandle: `pid:${st.pid}`, windowId: st.hwnd, text: mark },
  })
  record('paste call returns dispatched/clipboardOverwritten',
    pasted.ok && pasted.value?.dispatched === true && pasted.value?.clipboardOverwritten === true,
    pasted.ok ? pasted.value : pasted.error)
  const afterPaste = await waitForState((s) => String(s.text || '').includes(mark), 5000)
  record('paste text landed in WPF TextBox', String(afterPaste?.text || '').includes(mark),
    { text: String(afterPaste?.text || '').slice(0, 120), mark })
  const clip = await call('computer_clipboard', { action: 'read' })
  record('paste clipboard holds pasted text', clip.ok && clip.value?.ok === true && String(clip.value.text || '').includes(mark),
    { ok: clip.value?.ok, matches: String(clip.value?.text || '').includes(mark) })

  const html = await call('computer_cua', {
    method: 'paste',
    params: { appHandle: `pid:${st.pid}`, windowId: st.hwnd, text: mark + '-HTML', format: 'html' },
  })
  record('paste html rejected with CAPABILITY_OPTION_UNAVAILABLE',
    !html.ok && html.error?.code === 'CAPABILITY_OPTION_UNAVAILABLE',
    html.ok ? html.value : { code: html.error?.code, message: html.error?.message?.slice(0, 120) })
  await delay(250)
  const afterHtml = readState()
  const clipAfterHtml = await call('computer_clipboard', { action: 'read' })
  record('paste html leaves clipboard and text unchanged',
    String(afterHtml?.text || '') === String(afterPaste?.text || '')
      && String(clipAfterHtml.value?.text || '') === String(clip.value?.text || ''),
    { textSame: String(afterHtml?.text || '') === String(afterPaste?.text || ''), clipSame: String(clipAfterHtml.value?.text || '') === String(clip.value?.text || '') })

  // 尽量恢复原剪贴板文本（非文本/空剪贴板无法通过 text-only 接口恢复，如实记录）
  if (originalClipboard && originalClipboard.length > 0) {
    const restored = await call('computer_clipboard', { action: 'write', text: originalClipboard })
    record('paste clipboard restore best-effort', restored.ok && restored.value?.ok === true,
      { restored: restored.value?.ok === true })
  } else {
    record('paste clipboard restore skipped', null, 'original clipboard had no text; clipboardOverwritten is documented side effect')
  }
}

async function probeIdle(client, st) {
  const raw = await client.probe({ hwnd: Number(st.hwnd), pid: Number(st.pid) }).catch((e) => ({ ok: false, error: String(e?.message || e) }))
  return raw && raw.ok === true ? Number(raw.inputIdleMs) : -1
}

async function caseInputGap() {
  const st = await startFixture()
  await applyPlugin({ inputGapMs: 3000, deliveryMode: 'auto', actionGuard: 'off' })
  record('inputgap fixture started', st.pid === fixture.pid && st.hwnd > 0, { pid: st.pid, hwnd: st.hwnd })

  const bg = await import(pathToFileURL(join(ROOT, 'lib', 'backgroundInput.js')).href)
  const client = bg.createBackgroundInputClient()
  try {
    const obs = await call('screen_observe', { window_id: st.hwnd, mode: 'ax' })
    const elements = obs.value?.elements || []
    const button = elements.find((e) => /ClickMe/i.test(String(e.label || '')))
      || elements.find((e) => /ClickMe/i.test(String(e.name || '')))
      || elements.find((e) => /Button/i.test(String(e.role || '')))
    record('inputgap observe finds Button', obs.ok && obs.value?.ok === true && Boolean(button),
      { ok: obs.value?.ok, count: elements.length, button: button && { index: button.index, role: button.role, label: button.label } })
    if (!button) return

    const btnIndex = Number(button.index)
    const idleBefore = await probeIdle(client, st)
    record('inputgap helper probe inputIdleMs readable', idleBefore >= 0, { idleMs: idleBefore })

    // 注入一次无害 F24 键（不进字符流）；确认 GetLastInputInfo 确实刷新，否则尝试鼠标小移动。
    const inject = psSync(`
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaLiveInject {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[CuaLiveInject]::keybd_event(0x87, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 25
[CuaLiveInject]::keybd_event(0x87, 0, 2, [UIntPtr]::Zero)
`, [], 10000)
    await delay(30)
    const idleAfterInject = await probeIdle(client, st)
    let injectionRefreshed = idleAfterInject >= 0 && idleAfterInject < 1500
    if (!injectionRefreshed) {
      // 备用：记录/恢复光标位置，移动 1px 再移回
      psSync(`
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaLiveMove {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  public static string Bump() {
    POINT p; if (!GetCursorPos(out p)) return "nopos";
    mouse_event(1, 1, 0, 0, UIntPtr.Zero);
    mouse_event(1, -1, 0, 0, UIntPtr.Zero);
    return p.X + "," + p.Y;
  }
}
"@
[void][CuaLiveMove]::Bump()
`, [], 10000)
      await delay(30)
      const idleAfterMove = await probeIdle(client, st)
      injectionRefreshed = idleAfterMove >= 0 && idleAfterMove < 1500
      record('inputgap synthetic input refreshes inputIdleMs (F24 failed, pointer fallback)',
        injectionRefreshed, { idleAfterInject, idleAfterMove, stderr: String(inject.stderr || '').slice(0, 120) })
    } else {
      record('inputgap synthetic input refreshes inputIdleMs', true, { idleAfterInject })
    }

    if (!injectionRefreshed) {
      record('inputgap recent-input rejection check', null, 'BLOCKED: synthetic input did not refresh GetLastInputInfo on this host')
    } else {
      const refused = await call('computer_click', { element: btnIndex, foreground: true })
      const stAfterRefusal = readState()
      record('inputgap refuses recent-input foreground click with USER_ACTIVE',
        refused.ok && refused.value?.ok === false && /USER_ACTIVE/.test(String(refused.value?.result || '')),
        refused.ok ? String(refused.value?.result || '').slice(0, 180) : refused.error)
      record('inputgap refused click not delivered', Number(stAfterRefusal?.clicks || 0) === 0,
        { clicks: stAfterRefusal?.clicks })
    }

    // 等待空闲超过 inputGapMs，再做正向点击
    const gapMs = 3000
    const idleDeadline = Date.now() + gapMs + 3000
    let idleNow = -1
    while (Date.now() < idleDeadline) {
      idleNow = await probeIdle(client, st)
      if (idleNow >= gapMs) break
      await delay(150)
    }
    record('inputgap idle reached threshold', idleNow >= gapMs, { idleMs: idleNow, gapMs })
    const okClick = await call('computer_click', { element: btnIndex, foreground: true })
    const stAfterOk = await waitForState((s) => Number(s.clicks || 0) >= 1, 4000)
    record('inputgap foreground click succeeds after idle gap',
      okClick.ok && okClick.value?.ok === true && Number(stAfterOk?.clicks || 0) === 1,
      { result: okClick.ok ? String(okClick.value?.result || '').slice(0, 160) : okClick.error, clicks: stAfterOk?.clicks })
  } finally {
    await client.stop()
  }
}

try {
  if (CASE === 'paste') await casePaste()
  else if (CASE === 'inputgap') await caseInputGap()
  else throw new Error(`unknown --case: ${CASE}`)
} catch (err) {
  record('probe exception', false, String(err?.stack || err).slice(0, 800))
}
await cleanup()

const failed = checks.filter((c) => c.ok === false)
const blocked = checks.some((c) => c.ok === null && /BLOCKED|ENV/.test(c.detail))
const passed = checks.filter((c) => c.ok === true).length
const total = checks.filter((c) => c.ok !== null).length
console.log(`\nRESULT: ${failed.length ? `FAIL ${failed.length}` : blocked ? 'BLOCKED/ENV' : 'PASS'} (${passed}/${total})`)
process.exit(failed.length ? 1 : blocked ? 2 : 0)
