/**
 * evals/probe-private-drag.mjs — 私有 SendInput 拖拽真机探针（不加入 npm test）。
 *
 * 场景：
 *  S1 正常拖拽：Ctrl+Shift 贯穿 down/move/up、请求几何、drop 后修饰键释放、前台恢复。
 *  S2 活跃用户拒绝：合成无害输入后立即调用插件 drag → USER_ACTIVE/user_active 零注入。
 *  S3 helper 门禁竞态：陈旧 gateLastInputTick 直接调用 helper，用户输入后 helper 必须 user_active 零事件。
 *  S4 注入后用户活跃：长拖拽期间无害 F24 持续刷新输入，helper 必须跳过恢复旧前台并标 foregroundPreempted。
 *
 * 只关闭标题为 S4 Private Drag Probe / S4 Private Drag Blocker 的自建窗口。
 * 运行：node evals/probe-private-drag.mjs
 */
import { spawn, spawnSync } from 'node:child_process'
import { writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { cuaCall, CUA_SESSION } from '../lib/cua.js'
import { drag } from '../lib/actions.js'
import { setSnapshot, clearSnapshot } from '../lib/snapshot.js'
import { privateDrag, stopPrivateDrag } from '../lib/privateDrag.js'
import { probeDesktopActivity } from '../lib/backgroundInput.js'
import { injectHarmlessInput } from './lib/external-input.mjs'

const TEMP = process.env.S4_TEMP
  || (process.platform === 'win32' ? join(homedir(), 'AppData', 'Local', 'Temp') : tmpdir())
const PS1 = join(TEMP, 's4-private-drag-probe.ps1')
const MARK = join(TEMP, 's4-private-drag-marker.txt')
const HWNDS = join(TEMP, 's4-private-drag-hwnds.txt')
const F24PS = join(TEMP, 's4-private-drag-f24.ps1')
const F24READY = join(TEMP, 's4-private-drag-f24.ready')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const linesOf = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean) : [])

function writeProbeScript() {
  writeFileSync(PS1, `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class S4PrivDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
}
"@
try { [void][S4PrivDpi]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {}
$form = New-Object System.Windows.Forms.Form
$form.Text = 'S4 Private Drag Probe'
$form.Width = 560
$form.Height = 380
$form.StartPosition = 'Manual'
$form.Left = 240
$form.Top = 200
$btn = New-Object System.Windows.Forms.Button
$btn.Text = 'DRAG-TARGET'
$btn.Left = 30
$btn.Top = 30
$btn.Width = 480
$btn.Height = 280
$btn.FlatStyle = 'Flat'
$blocker = New-Object System.Windows.Forms.Form
$blocker.Text = 'S4 Private Drag Blocker'
$blocker.Width = 280
$blocker.Height = 140
$blocker.StartPosition = 'Manual'
$blocker.Left = 900
$blocker.Top = 260
$form.Controls.Add($btn)
$form.Add_Shown({
  [void]$blocker.Show()
  [IO.File]::WriteAllText('${HWNDS.replace(/\\/g, '\\\\')}', ([string]$form.Handle + ',' + [string]$blocker.Handle))
})
$mark = '${MARK.replace(/\\/g, '\\\\')}'
function Log($phase) {
  $m = [System.Windows.Forms.Control]::ModifierKeys
  $p = [System.Windows.Forms.Cursor]::Position
  Add-Content -Path $mark -Value ($phase + '|' + [string]$m + '|' + $p.X + ',' + $p.Y)
}
$btn.Add_MouseDown({ Log 'down' })
$btn.Add_MouseMove({
  if (([System.Windows.Forms.Control]::MouseButtons -band [System.Windows.Forms.MouseButtons]::Left) -ne 0) {
    Log 'move'
  }
})
$btn.Add_MouseUp({ Log 'up' })
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 120000
$timer.Add_Tick({ try { $blocker.Close() } catch {}; $form.Close() })
$timer.Start()
[System.Windows.Forms.Application]::Run($form)
`, 'utf8')
}

function writeF24Script() {
  writeFileSync(F24PS, `
param([string]$ReadyFile = '', [int]$DurationMs = 1500)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class S4PrivF24 {
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public UIntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public UIntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public MOUSEINPUT mi; [FieldOffset(8)] public KEYBDINPUT ki; }
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  public static uint Key(ushort vk, bool up) {
    INPUT[] a = new INPUT[1];
    a[0].type = 1; a[0].ki.wVk = vk; a[0].ki.dwFlags = up ? 2u : 0u;
    return SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
$readyPath = $ReadyFile
[IO.File]::WriteAllText($readyPath, 'ready', (New-Object System.Text.UTF8Encoding($false)))
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
  while ($sw.ElapsedMilliseconds -lt $DurationMs) {
    [void][S4PrivF24]::Key(0x87, $false)
    Start-Sleep -Milliseconds 18
    [void][S4PrivF24]::Key(0x87, $true)
    Start-Sleep -Milliseconds 18
  }
} finally {
  [void][S4PrivF24]::Key(0x87, $true)
}
`, 'utf8')
}

function startF24(durationMs = 1500) {
  writeF24Script()
  try { rmSync(F24READY, { force: true }) } catch { /* ignore */ }
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', F24PS, '-ReadyFile', F24READY, '-DurationMs', String(durationMs)], {
    env: { ...process.env, TEMP, TMP: TEMP }, stdio: 'ignore', windowsHide: true,
  })
  const done = new Promise((resolve) => child.on('close', (code) => resolve(code)).on('error', () => resolve(-1)))
  return { child, done }
}

async function waitReadyFile(path, timeoutMs = 8000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    if (existsSync(path)) return true
    await sleep(50)
  }
  return false
}

async function waitActivityIdle(minMs, timeoutMs = 8000) {
  const until = Date.now() + timeoutMs
  let last = null
  while (Date.now() < until) {
    last = await probeDesktopActivity()
    if (last.ok && last.inputIdleMs >= minMs) return { ok: true, idle: last.inputIdleMs }
    await sleep(70)
  }
  return { ok: false, idle: last?.inputIdleMs ?? null }
}

async function findWindow(title) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const v = await cuaCall('list_windows', { on_screen_only: true })
    const w = (v.windows || []).find((x) => String(x.title || '').includes(title))
    if (w) return w
    await sleep(300)
  }
  return null
}

async function closeWindow(w) {
  try {
    const st = await cuaCall('get_window_state', {
      pid: w.pid, window_id: w.window_id, include_screenshot: false, max_elements: 200,
    })
    const close = (st.elements || []).find((e) => /关闭|close/i.test(String(e.label || '')) && e.element_token)
    if (close) {
      await cuaCall('click', {
        pid: w.pid, window_id: w.window_id, element_token: close.element_token,
        count: 1, button: 'left', delivery_mode: 'background',
      })
    }
  } catch { /* timer closes it */ }
}

async function waitUnlocked() {
  const script = `Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class S4PrivKey2 { [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int v); }
"@
$c = ([S4PrivKey2]::GetAsyncKeyState(0x11) -band 0x8000) -ne 0
$s = ([S4PrivKey2]::GetAsyncKeyState(0x10) -band 0x8000) -ne 0
Write-Output ("ctrl=" + $c + ";shift=" + $s)`
  const rr = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 10000, windowsHide: true })
  const txt = String(rr.stdout || '').trim()
  const m = txt.match(/ctrl=(True|False);shift=(True|False)/i)
  if (!m) return { measured: false, ctrlDown: null, shiftDown: null }
  return { measured: true, ctrlDown: /true/i.test(m[1]), shiftDown: /true/i.test(m[2]) }
}

async function prepareSnapshot(w) {
  const st = await cuaCall('get_window_state', {
    pid: w.pid, window_id: w.window_id, include_screenshot: false, max_elements: 200,
  })
  const btn = (st.elements || []).find((e) => String(e.label || '') === 'DRAG-TARGET'
    && e.frame && Number(e.frame.w) > 100 && e.element_token)
  if (!btn) throw new Error('DRAG-TARGET button not found in UIA tree')
  const b = w.bounds || {}
  if (!(Number(b.width) > 0) || !(Number(b.height) > 0)) throw new Error('probe window bounds missing')
  const cx = Math.round(Number(btn.frame.x) + Number(btn.frame.w) / 2)
  const cy = Math.round(Number(btn.frame.y) + Number(btn.frame.h) / 2)
  const fromX = cx - Number(b.x)
  const fromY = cy - Number(b.y)
  setSnapshot({
    at: Date.now(), ttlMs: 60000,
    pid: w.pid, windowId: w.window_id, appName: 'powershell', title: w.title,
    coordinateSpace: 'window-screenshot-px',
    screenOrigin: { x: Number(b.x), y: Number(b.y), width: Number(b.width), height: Number(b.height) },
    snapshotId: 'probe', entries: new Map(), screenshotWidth: Number(b.width), screenshotHeight: Number(b.height),
    mode: 'ax', maxElements: 200,
  })
  return { b, btn, fromX, fromY, screenStart: { x: cx, y: cy }, screenEnd: { x: cx + 120, y: cy + 60 } }
}

function markerSummary(lines, expectedStart, expectedEnd) {
  const down = lines.find((l) => l.startsWith('down|')) || ''
  const moveLines = lines.filter((l) => l.startsWith('move|'))
  const move = moveLines.find((l) => /Control/.test(l) && /Shift/.test(l)) || moveLines[0] || ''
  const up = lines.find((l) => l.startsWith('up|')) || ''
  const posOf = (line) => {
    const parts = String(line || '').split('|')
    const xy = String(parts[2] || '').split(',').map(Number)
    return Number.isFinite(xy[0]) && Number.isFinite(xy[1]) ? { x: xy[0], y: xy[1] } : null
  }
  const near = (a, bpt, tol) => Boolean(a && bpt) && Math.abs(a.x - bpt.x) <= tol && Math.abs(a.y - bpt.y) <= tol
  const downPos = posOf(down)
  const upPos = posOf(up)
  const movePoses = moveLines.map(posOf).filter(Boolean)
  const farMove = movePoses.some((pt) => Math.hypot(pt.x - expectedStart.x, pt.y - expectedStart.y) >= 50)
  const geometryOk = near(downPos, expectedStart, 5) && near(upPos, expectedEnd, 8) && farMove
  const modsOk = /Control/.test(down) && /Shift/.test(down)
    && /Control/.test(move) && /Shift/.test(move)
    && /Control/.test(up) && /Shift/.test(up)
  return { down, move, up, lines: lines.length, moveCount: moveLines.length, geometry: { expectedStart, expectedEnd, downPos, upPos, farMove, geometryOk }, modsOk }
}

async function pluginDrag(w, geo) {
  let receipt = null
  try {
    await prepareSnapshot(w)
    receipt = await drag({
      from_x: geo.fromX, from_y: geo.fromY, to_x: geo.fromX + 120, to_y: geo.fromY + 60,
      steps: 24, duration_ms: 700, dwell_ms: 120, modifier: ['ctrl', 'shift'],
    }, {
      ttlMs: 60000, deliveryMode: 'auto', maxElements: 200,
      xamlKeyFallback: 'off', xamlPressFallback: 'off', supersession: 'note', verboseReceipts: false,
    })
  } finally {
    clearSnapshot()
  }
  await sleep(450)
  return receipt
}

async function main() {
  for (const p of [MARK, PS1, HWNDS, F24PS, F24READY]) { try { rmSync(p, { force: true }) } catch { /* ignore */ } }
  writeProbeScript()
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1], {
    env: { ...process.env, TEMP, TMP: TEMP },
    stdio: 'ignore',
    windowsHide: false,
  })
  const scenarios = []
  const add = (id, status, detail, data = undefined) => {
    scenarios.push({ id, status, detail, ...(data === undefined ? {} : { data }) })
  }
  let w = null
  let f24 = null
  try {
    await cuaCall('start_session', { session: CUA_SESSION }).catch(() => undefined)
    w = await findWindow('S4 Private Drag Probe')
    if (!w) throw new Error('probe window not found')
    const hw = await waitReadyFile(HWNDS, 8000)
    const hwndParts = hw ? readFileSync(HWNDS, 'utf8').trim().split(',').map(Number) : []
    const blockerHwnd = hwndParts.length === 2 && Number.isFinite(hwndParts[1]) ? hwndParts[1] : 0
    const geo = await prepareSnapshot(w)
    clearSnapshot()
    const expectedStart = { x: geo.screenStart.x, y: geo.screenStart.y }
    const expectedEnd = { x: geo.screenEnd.x, y: geo.screenEnd.y }

    // S1: happy path plugin drag with modifiers
    {
      const quiet = await waitActivityIdle(1900, 12000)
      if (!quiet.ok) add('S1-normal', 'ENV', `quiet wait failed idle=${quiet.idle}`)
      else {
        try { rmSync(MARK, { force: true }) } catch { /* ignore */ }
        const receipt = await pluginDrag(w, geo)
        const lines = linesOf(MARK)
        const m = markerSummary(lines, expectedStart, expectedEnd)
        const release = await waitUnlocked()
        const releaseOk = release.measured && release.ctrlDown === false && release.shiftDown === false
        const ok = receipt?.ok === true && /私有 SendInput/.test(String(receipt?.result || ''))
          && m.modsOk && m.geometry.geometryOk && releaseOk && !/stuck/.test(String(receipt?.result || ''))
        add('S1-normal', ok ? 'PASS' : 'FAIL', receipt?.result || '', {
          receiptOk: receipt?.ok, marker: m, release, releaseOk,
        })
      }
    }

    // S2: active user -> plugin preflight rejects with zero drag events
    {
      try { rmSync(MARK, { force: true }) } catch { /* ignore */ }
      const quiet = await waitActivityIdle(1900, 12000)
      if (!quiet.ok) add('S2-user-active', 'ENV', `quiet wait failed idle=${quiet.idle}`)
      else {
        const inj = injectHarmlessInput()
        const receipt = await pluginDrag(w, geo)
        const text = String(receipt?.result || receipt?.error || JSON.stringify(receipt || {}))
        const lines = linesOf(MARK)
        const release = await waitUnlocked()
        const rejected = receipt?.ok === false && /USER_ACTIVE|user_active/.test(text)
        const ok = inj.ok && rejected && lines.length === 0 && release.measured && release.ctrlDown === false && release.shiftDown === false
        add('S2-user-active', ok ? 'PASS' : 'FAIL', text.slice(0, 300), {
          inj, receiptOk: receipt?.ok, userPreempted: receipt?.userPreempted, markerLines: lines.length, release,
        })
      }
    }

    // S3: helper-level stale gate -> user_active with zero events (no plugin preflight)
    {
      const quiet = await waitActivityIdle(1900, 12000)
      if (!quiet.ok) add('S3-helper-stale-gate', 'ENV', `quiet wait failed idle=${quiet.idle}`)
      else {
        const beforeAct = await probeDesktopActivity()
        const oldTick = Number(beforeAct?.lastInputTickMs)
        if (!beforeAct?.ok || !Number.isFinite(oldTick) || oldTick <= 0) {
          add('S3-helper-stale-gate', 'ENV', 'activity tick unavailable')
        } else {
          try { rmSync(MARK, { force: true }) } catch { /* ignore */ }
          const inj = injectHarmlessInput()
          const r = await privateDrag({
            hwnd: w.window_id, pid: w.pid,
            fromX: geo.screenStart.x, fromY: geo.screenStart.y, toX: geo.screenEnd.x, toY: geo.screenEnd.y,
            steps: 12, durationMs: 120, dwellMs: 0, button: 0, modifier: [],
            skipActivate: true, previousFg: blockerHwnd, gateLastInputAt: 0,
            gateLastInputTick: oldTick, minIdleMs: 0,
          }, { timeoutMs: 8000 })
          await sleep(250)
          const lines = linesOf(MARK)
          const ok = inj.ok && r?.ok === false && r?.code === 'user_active' && Number(r?.sent) === 0 && lines.length === 0
          add('S3-helper-stale-gate', ok ? 'PASS' : 'FAIL', JSON.stringify(r), {
            inj, code: r?.code, sent: r?.sent, markerLines: lines.length, oldTick,
          })
        }
      }
    }

    // S4: external input continues past helper's last own send -> skip restore old foreground
    {
      const quiet = await waitActivityIdle(1900, 12000)
      if (!quiet.ok) add('S4-no-restore-on-input', 'ENV', `quiet wait failed idle=${quiet.idle}`)
      else if (!blockerHwnd) add('S4-no-restore-on-input', 'ENV', 'blocker hwnd missing')
      else {
        const fgBring = await cuaCall('bring_to_front', { pid: w.pid, window_id: w.window_id })
        const fgNow = await probeDesktopActivity()
        if (Number(fgNow?.foregroundHwnd) !== Number(w.window_id)) {
          add('S4-no-restore-on-input', 'ENV', `cannot make target foreground: fg=${fgNow?.foregroundHwnd} target=${w.window_id} bring=${JSON.stringify(fgBring).slice(0, 160)}`)
        } else {
          try { rmSync(MARK, { force: true }) } catch { /* ignore */ }
          f24 = startF24(1600)
          const ready = await waitReadyFile(F24READY, 8000)
          if (!ready) {
            add('S4-no-restore-on-input', 'ENV', 'F24 injector did not become ready')
          } else {
            const r = await privateDrag({
              hwnd: w.window_id, pid: w.pid,
              fromX: geo.screenStart.x, fromY: geo.screenStart.y, toX: geo.screenEnd.x, toY: geo.screenEnd.y,
              steps: 20, durationMs: 600, dwellMs: 120, button: 0, modifier: [],
              skipActivate: true, previousFg: blockerHwnd, gateLastInputAt: 0,
              gateLastInputTick: 0, minIdleMs: 0,
            }, { timeoutMs: 10000 })
            const fgAfter = await probeDesktopActivity()
            await sleep(250)
            const lines = linesOf(MARK)
            const m = markerSummary(lines, expectedStart, expectedEnd)
            const notRestored = fgAfter?.ok && Number(fgAfter.foregroundHwnd) === Number(w.window_id)
            // 用户/外部输入活跃期间鼠标可能被真实用户同时移动，不要求终点精确几何；
            // 要求确实发出了手势(down/up 均有记录)且未抢回前台/无卡键。
            const ok = r?.ok === true && Number(r?.sent) > 0 && r?.foregroundPreempted === true && r?.userActiveAfterOwn === true
              && r?.foregroundRestored === false && r?.stuckButton === false
              && String(r?.stuckModifiers || '') === '' && r?.cleanupOk === true
              && notRestored && Boolean(m.down) && Boolean(m.up)
            add('S4-no-restore-on-input', ok ? 'PASS' : 'FAIL', JSON.stringify(r), {
              fgAfter: fgAfter?.foregroundHwnd, target: w.window_id, blockerHwnd,
              marker: { down: m.down, up: m.up, moveCount: m.moveCount, geometry: m.geometry },
            })
          }
        }
      }
    }
  } finally {
    if (f24) {
      const code = await Promise.race([f24.done, sleep(2500).then(() => 'timeout')])
      if (code === 'timeout') { try { f24.child.kill() } catch { /* ignore */ } }
    }
    if (w) await closeWindow(w)
    try { child.kill() } catch { /* ignore */ }
    stopPrivateDrag()
    for (const p of [PS1, MARK, HWNDS, F24PS, F24READY]) { try { rmSync(p, { force: true }) } catch { /* ignore */ } }
  }
  const ok = scenarios.length === 4 && scenarios.every((s) => s.status === 'PASS')
  console.log(JSON.stringify({
    ok,
    scenarios,
    window: w ? { pid: w.pid, window_id: w.window_id, title: w.title } : null,
    note: ok
      ? 'private drag normal/user-active/helper-race/no-restore scenarios all passed'
      : 'one or more private drag scenarios did not pass (see scenarios)',
  }, null, 2))
  if (!ok) process.exitCode = 1
}

main().catch((err) => {
  console.error(`private drag probe failed: ${err.message}`)
  try { stopPrivateDrag() } catch { /* ignore */ }
  process.exit(1)
})
