/**
 * external-input.mjs —— 测试专用外部输入干扰封装（不进入 npm 包）。
 *
 * 只用合成输入（SendInput 相对移动 / 1px 复位），不作为真实用户证据；
 * 复用 cu-compare-fixture 的 GetLastInputInfo / 前景 / 窗口辅助，补充连续光标运动
 * 以稳定触发 background-input/inputGap 的 desktop_busy / USER_ACTIVE 判定。
 */
import { spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  PS, getInputIdleMs, injectHarmlessInput, getForegroundWindow, windowAction,
  getWindowInfo, psCommand,
} from './cu-compare-fixture.mjs'

export {
  PS, getInputIdleMs, injectHarmlessInput, getForegroundWindow, windowAction,
  getWindowInfo, psCommand,
}

/** 轮询等待 Windows 最后输入空闲时长达到 minMs；返回 {ok, idleMs}。 */
export async function waitInputIdle(minMs, timeoutMs = 8000) {
  const until = Date.now() + timeoutMs
  let idle = null
  while (Date.now() < until) {
    idle = getInputIdleMs()
    if (idle === null) return { ok: false, idle: null }
    if (idle >= minMs) return { ok: true, idle }
    await delay(90)
  }
  return { ok: false, idle }
}

const MOTION_SCRIPT = String.raw`param(
  [int]$DurationMs = 900,
  [int]$Step = 8,
  [string]$ReadyFile = '',
  [string]$StopFile = ''
)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshExtInput {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public MOUSEINPUT mi; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  public static uint Move(int dx, int dy) {
    INPUT[] a = new INPUT[1];
    a[0].type = 0;
    a[0].mi.dx = dx; a[0].mi.dy = dy;
    a[0].mi.dwFlags = 0x0001;
    return SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
$saved = New-Object DshExtInput+POINT
[void][DshExtInput]::GetCursorPos([ref]$saved)
if ($ReadyFile -ne '') { [IO.File]::WriteAllText($ReadyFile, 'ready', (New-Object System.Text.UTF8Encoding($false))) }
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$sign = 1
$count = 0
while ($sw.ElapsedMilliseconds -lt $DurationMs) {
  if ($StopFile -ne '' -and (Test-Path -LiteralPath $StopFile)) { break }
  [void][DshExtInput]::Move($sign * $Step, 0)
  $count++
  if (($count % 20) -eq 0) { $sign = -$sign }
  Start-Sleep -Milliseconds 16
}
[void][DshExtInput]::SetCursorPos($saved.X, $saved.Y)
Write-Output ("MOVED {0} restored={1},{2}" -f $count, $saved.X, $saved.Y)
`

/**
 * 启动后台/同步外部光标运动：在 durationMs 内持续相对移动光标（触发 desktop_busy），
 * 结束后恢复原光标位置。返回 { child, done }；调用方应 await done（或 stop()）。
 */
export function startCursorMotion({ durationMs = 900, step = 8, workDir }) {
  if (!workDir) throw new Error('startCursorMotion: 需要 workDir')
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const scriptPath = join(workDir, 'external-cursor-motion.ps1')
  const readyFile = join(workDir, `motion-${stamp}.ready`)
  const stopFile = join(workDir, `motion-${stamp}.stop`)
  writeFileSync(scriptPath, MOTION_SCRIPT, 'utf8')
  const child = spawn(PS, [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath,
    '-DurationMs', String(Math.max(200, Number(durationMs) || 900)),
    '-Step', String(Math.max(3, Number(step) || 8)),
    '-ReadyFile', readyFile, '-StopFile', stopFile,
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  let err = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { err += d })
  const done = new Promise((resolve) => {
    child.on('error', (e) => resolve({ code: -1, out, err: `${err}${String(e?.message || e)}` }))
    child.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim() }))
  })
  return {
    child,
    done,
    readyFile,
    stopFile,
    stop() {
      try { writeFileSync(stopFile, '1', 'utf8') } catch { /* ignore */ }
    },
  }
}

/** 等待运动脚本就绪（Add-Type 编译完成后开始移动光标）。 */
export async function waitMotionReady(motion, timeoutMs = 6000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    if (motion?.readyFile && existsSync(motion.readyFile)) return true
    if (motion?.child?.exitCode !== null) return false
    await delay(40)
  }
  return false
}

/** 读取当前光标屏幕坐标（只读）。 */
export function getCursorPoint() {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshExtCursor {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
}
"@
$p = New-Object DshExtCursor+POINT
if ([DshExtCursor]::GetCursorPos([ref]$p)) { Write-Output ("{0},{1}" -f $p.X, $p.Y) } else { Write-Output '-1,-1' }
`
  const r = psCommand(script)
  const m = String(r.stdout || '').trim().match(/^(-?\d+),(-?\d+)$/)
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null
}
