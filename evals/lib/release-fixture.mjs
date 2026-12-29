/**
 * release-fixture.mjs —— 发布前真机聚合探针共享 WinForms fixture（不进 npm 包）。
 *
 * 一个进程/主窗 + owned popup，覆盖：
 *  - 安全探针：Input/Password/Click（结构密码框、点击见证、TTL/stop-resume）
 *  - 特性探针：FeatureLabel + Change（OCR/像素/region_changed/visual_expect/批处理/弹窗）
 *  - 运行时探针：可定位 AX 元素、真实截图/zoom 目标窗口
 *
 * 支持通过控制文件重置状态（阶段间不重启进程/窗口），清理只按精确 HWND/PID。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

export function newReleaseStamp() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export function readReleaseJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}

function fixtureScript() {
  return String.raw`param(
  [Parameter(Mandatory = $true)][string]$StateFile,
  [Parameter(Mandatory = $true)][string]$CommandFile,
  [Parameter(Mandatory = $true)][string]$LogFile,
  [Parameter(Mandatory = $true)][string]$SafetyLogFile,
  [Parameter(Mandatory = $true)][string]$Title,
  [Parameter(Mandatory = $true)][string]$PopupTitle
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @"
using System.Windows.Forms;
public class ReleaseNoActivateForm : Form {
  protected override bool ShowWithoutActivation { get { return true; } }
}
"@
$script:state = [ordered]@{
  ok = $true; owned = $true; pid = $PID; hwnd = 0; popupHwnd = 0; title = $Title; popupTitle = $PopupTitle
  processStart = (Get-Process -Id $PID).StartTime.ToString('o'); at = (Get-Date).ToString('o')
  text = 'SEED'; passwordLen = 0; toggled = $false; labelText = 'HELLO-ALPHA'
  changeClicks = 0; safetyClicks = 0; ready = $false; appliedSeq = 0
  windowX = 0; windowY = 0; windowWidth = 0; windowHeight = 0
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress -Depth 6),
    (New-Object System.Text.UTF8Encoding($false)))
}
[IO.File]::WriteAllText($LogFile, '', (New-Object System.Text.UTF8Encoding($false)))
[IO.File]::WriteAllText($SafetyLogFile, '', (New-Object System.Text.UTF8Encoding($false)))
function Write-ChangeLog([string]$line) {
  [IO.File]::AppendAllText($LogFile, $line + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))
}
function Write-SafetyLog([string]$line) {
  [IO.File]::AppendAllText($SafetyLogFile, $line + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))
}

$form = New-Object ReleaseNoActivateForm
$form.Text = $Title
$form.KeyPreview = $true
$form.StartPosition = 'Manual'
$form.Left = 220; $form.Top = 140; $form.Width = 760; $form.Height = 520
$form.BackColor = [System.Drawing.Color]::White
$form.FormBorderStyle = 'FixedSingle'; $form.MaximizeBox = $false

$inputBox = New-Object System.Windows.Forms.TextBox
$inputBox.Name = 'Input'; $inputBox.AccessibleName = 'Input'
$inputBox.Left = 32; $inputBox.Top = 250; $inputBox.Width = 300; $inputBox.Height = 28
$inputBox.Font = New-Object System.Drawing.Font('Segoe UI', 12)
$inputBox.Text = 'SEED'

$pwdBox = New-Object System.Windows.Forms.TextBox
$pwdBox.Name = 'Password'; $pwdBox.AccessibleName = 'Password'
$pwdBox.Left = 32; $pwdBox.Top = 292; $pwdBox.Width = 300; $pwdBox.Height = 28
$pwdBox.Font = New-Object System.Drawing.Font('Segoe UI', 12)
$pwdBox.UseSystemPasswordChar = $true

$clickBtn = New-Object System.Windows.Forms.Button
$clickBtn.Name = 'Click'; $clickBtn.AccessibleName = 'Click'
$clickBtn.Text = 'Click'; $clickBtn.Left = 360; $clickBtn.Top = 250; $clickBtn.Width = 120; $clickBtn.Height = 34

$label = New-Object System.Windows.Forms.Label
$label.Name = 'FeatureLabel'; $label.AccessibleName = 'HELLO-ALPHA'
$label.Text = 'HELLO-ALPHA'
$label.Font = New-Object System.Drawing.Font('Segoe UI', 30, [System.Drawing.FontStyle]::Bold)
$label.AutoSize = $true
$label.Left = 32; $label.Top = 36
$label.BackColor = [System.Drawing.Color]::White
$label.ForeColor = [System.Drawing.Color]::Black

$changeBtn = New-Object System.Windows.Forms.Button
$changeBtn.Name = 'Change'; $changeBtn.AccessibleName = 'Change'
$changeBtn.Text = 'Change'; $changeBtn.Width = 180; $changeBtn.Height = 64
$changeBtn.Left = 32; $changeBtn.Top = 150
$changeBtn.Font = New-Object System.Drawing.Font('Segoe UI', 12)

$form.Controls.AddRange(@($inputBox, $pwdBox, $clickBtn, $label, $changeBtn))

$popup = New-Object ReleaseNoActivateForm
$popup.Text = $PopupTitle
$popup.Width = 320; $popup.Height = 180
$popup.StartPosition = 'Manual'
$popup.Left = 520; $popup.Top = 520
$popup.Owner = $form
$popup.ShowInTaskbar = $false
$pl = New-Object System.Windows.Forms.Label
$pl.Text = 'POPUP-TEXT-77'
$pl.Font = New-Object System.Drawing.Font('Segoe UI', 18, [System.Drawing.FontStyle]::Bold)
$pl.AutoSize = $true
$pl.Left = 24; $pl.Top = 30
$popup.Controls.Add($pl)

$inputBox.Add_TextChanged({ try { $script:state.text = [string]$inputBox.Text; Write-State } catch {} })
$pwdBox.Add_TextChanged({ try { $script:state.passwordLen = [int]$pwdBox.TextLength; Write-State } catch {} })
$clickBtn.Add_Click({
  try {
    $script:state.safetyClicks = [int]$script:state.safetyClicks + 1
    Write-SafetyLog 'click'
    Write-State
  } catch {}
})
$changeBtn.Add_Click({
  try {
    $script:state.changeClicks = [int]$script:state.changeClicks + 1
    if ($script:state.toggled) {
      $label.Text = 'HELLO-ALPHA'
      $label.AccessibleName = 'HELLO-ALPHA'
      $changeBtn.AccessibleName = 'Change HELLO-ALPHA'
      $label.BackColor = [System.Drawing.Color]::White
      $label.ForeColor = [System.Drawing.Color]::Black
      $script:state.toggled = $false
    } else {
      $label.Text = 'WORLD-BETA'
      $label.AccessibleName = 'WORLD-BETA'
      $changeBtn.AccessibleName = 'Change WORLD-BETA'
      $label.BackColor = [System.Drawing.Color]::Yellow
      $label.ForeColor = [System.Drawing.Color]::Blue
      $script:state.toggled = $true
    }
    $script:state.labelText = [string]$label.Text
    Write-ChangeLog ('click=' + $script:state.changeClicks + ' toggled=' + $script:state.toggled)
    Write-State
  } catch {}
})

$cmdTimer = New-Object System.Windows.Forms.Timer
$cmdTimer.Interval = 80
$cmdTimer.Add_Tick({
  try {
    if (Test-Path -LiteralPath $CommandFile) {
      $raw = [IO.File]::ReadAllText($CommandFile)
      if ($raw.Trim().Length -gt 0) {
        $cmd = $raw | ConvertFrom-Json
        $seq = [int]$cmd.seq
        if ($seq -gt [int]$script:state.appliedSeq) {
          if ([string]$cmd.op -eq 'reset') {
            $script:state.toggled = $false
            $script:state.labelText = 'HELLO-ALPHA'
            $script:state.changeClicks = 0
            $script:state.safetyClicks = 0
            $script:state.text = 'SEED'
            $script:state.passwordLen = 0
            $script:state.appliedSeq = $seq
            $label.Text = 'HELLO-ALPHA'
            $label.AccessibleName = 'HELLO-ALPHA'
            $changeBtn.AccessibleName = 'Change'
            $label.BackColor = [System.Drawing.Color]::White
            $label.ForeColor = [System.Drawing.Color]::Black
            $inputBox.Text = 'SEED'
            $pwdBox.Text = ''
            [IO.File]::WriteAllText($LogFile, '', (New-Object System.Text.UTF8Encoding($false)))
            [IO.File]::WriteAllText($SafetyLogFile, '', (New-Object System.Text.UTF8Encoding($false)))
          } else {
            $script:state.appliedSeq = $seq
          }
          Write-State
        }
      }
    }
  } catch {}
})
$cmdTimer.Start()

$auto = New-Object System.Windows.Forms.Timer
$auto.Interval = 180000
$auto.Add_Tick({
  try { $auto.Stop(); $popup.Close(); $form.Close() } catch {}
})
$auto.Start()

$form.Add_Shown({
  try {
    $popup.Show($form)
    $script:state.hwnd = [long]$form.Handle
    $script:state.popupHwnd = [long]$popup.Handle
    try {
      $wp = $form.Location
      $script:state.windowX = [long]$wp.X
      $script:state.windowY = [long]$wp.Y
      $script:state.windowWidth = [long]$form.Width
      $script:state.windowHeight = [long]$form.Height
    } catch {}
    $script:state.ready = $true
    Write-State
  } catch {}
})
[void]$form.Show()
[System.Windows.Forms.Application]::Run($form)
`
}

function closeScript() {
  return String.raw`param(
  [long]$MainHwnd = 0,
  [long]$PopupHwnd = 0
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ReleaseClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
function Close-Exact([long]$h) {
  if ($h -le 0) { return $false }
  try {
    $el = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$h)
    if ($el) {
      $wp = $el.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
      if ($wp) { $wp.Close(); return $true }
    }
  } catch {}
  try { [void][ReleaseClose]::PostMessage([IntPtr]$h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) } catch {}
  return $false
}
try { Close-Exact $PopupHwnd | Out-Null } catch {}
try { Close-Exact $MainHwnd | Out-Null } catch {}
`
}

/**
 * 启动共享 release fixture。
 * @param {{workDir?: string, stamp?: string, title?: string, popupTitle?: string}} opts
 */
export async function startReleaseFixture(opts = {}) {
  const stamp = opts.stamp || newReleaseStamp()
  const workDir = opts.workDir || mkdtempSync(join(tmpdir(), 's4-release-'))
  const title = opts.title || `S4-RELEASE-${stamp}`
  const popupTitle = opts.popupTitle || `S4-POPUP-${stamp}`
  const stateFile = join(workDir, 'state.json')
  const commandFile = join(workDir, 'command.json')
  const logFile = join(workDir, 'change.log')
  const safetyLogFile = join(workDir, 'safety.log')
  const fixturePath = join(workDir, 'release-fixture.ps1')
  const closePath = join(workDir, 'close-release.ps1')
  writeFileSync(fixturePath, fixtureScript(), 'utf8')
  writeFileSync(closePath, closeScript(), 'utf8')
  const child = spawn(PS, [
    '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fixturePath,
    '-StateFile', stateFile, '-CommandFile', commandFile,
    '-LogFile', logFile, '-SafetyLogFile', safetyLogFile,
    '-Title', title, '-PopupTitle', popupTitle,
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (d) => { stderr += d })
  let state = null
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (existsSync(stateFile)) {
      state = readReleaseJson(stateFile)
      if (state?.ready === true && Number(state.hwnd) > 0 && Number(state.popupHwnd) > 0
        && Number(state.pid) === child.pid) break
    }
    if (child.exitCode !== null) break
    await delay(80)
  }
  if (!state?.ready || !(Number(state.hwnd) > 0) || !(Number(state.popupHwnd) > 0)) {
    try { child.kill() } catch {}
    throw new Error(`release fixture did not start: ${stderr.slice(0, 500) || `exit=${child.exitCode}`}`)
  }
  let cmdSeq = 0
  const readState = () => readReleaseJson(stateFile)
  const waitState = async (pred, timeoutMs = 15000) => {
    const until = Date.now() + timeoutMs
    while (Date.now() < until) {
      const st = readState()
      if (st && pred(st)) return st
      await delay(60)
    }
    return readState()
  }
  const writeCommand = (obj) => {
    const payload = JSON.stringify(obj)
    const tmp = `${commandFile}.tmp`
    try {
      writeFileSync(tmp, payload, 'utf8')
      renameSync(tmp, commandFile)
    } catch {
      try { writeFileSync(commandFile, payload, 'utf8') } catch {}
    }
  }
  const reset = async () => {
    const seq = ++cmdSeq
    writeCommand({ seq, op: 'reset' })
    const st = await waitState((s) => Number(s.appliedSeq) >= seq
      && s.toggled === false && s.labelText === 'HELLO-ALPHA'
      && s.text === 'SEED' && Number(s.passwordLen) === 0
      && Number(s.changeClicks) === 0 && Number(s.safetyClicks) === 0, 8000)
    if (!st || Number(st.appliedSeq) < seq) throw new Error(`release fixture reset timeout (seq=${seq})`)
    await delay(80)
    return st
  }
  const close = async ({ removeWorkDir = !process.env.S4_KEEP } = {}) => {
    const st = readState() || state
    const mainHwnd = Number(st?.hwnd || state?.hwnd || 0)
    const popupHwnd = Number(st?.popupHwnd || state?.popupHwnd || 0)
    if (child.exitCode === null && (mainHwnd > 0 || popupHwnd > 0)) {
      try {
        spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', closePath,
          '-MainHwnd', String(mainHwnd), '-PopupHwnd', String(popupHwnd)], {
          encoding: 'utf8', timeout: 12000, windowsHide: true,
        })
      } catch {}
    }
    for (let i = 0; i < 50; i++) {
      if (child.exitCode !== null) break
      await delay(80)
    }
    let forced = false
    if (child.exitCode === null) {
      try { child.kill(); forced = true } catch {}
      for (let i = 0; i < 30; i++) {
        if (child.exitCode !== null) break
        await delay(80)
      }
    }
    let hwndAlive = false
    try {
      const chk = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-Command',
        `Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class S4RelCloseChk { [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h); }
"@
$m=${Number(mainHwnd) || 0}; $p=${Number(popupHwnd) || 0}
Write-Output (([S4RelCloseChk]::IsWindow([IntPtr]$m)) -or ([S4RelCloseChk]::IsWindow([IntPtr]$p)))`],
      { encoding: 'utf8', timeout: 8000, windowsHide: true })
      hwndAlive = /true/i.test(String(chk.stdout || ''))
    } catch {}
    const residue = {
      mainHwnd, popupHwnd, hwndAlive,
      closed: child.exitCode !== null && !hwndAlive,
      forcedExactPid: forced, exitCode: child.exitCode,
    }
    if (removeWorkDir) { try { rmSync(workDir, { recursive: true, force: true }) } catch {} }
    return residue
  }
  return {
    kind: 'release', title, popupTitle, workDir, stateFile, commandFile, logFile, safetyLogFile,
    fixturePath, closePath, child, state, readState, waitState, reset, close,
  }
}
