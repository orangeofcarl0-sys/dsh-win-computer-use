/**
 * cu-compare-fixture.mjs —— 官方 CUA 与本插件实测对比共用夹具（不进入 npm 包）。
 *
 * 自建 WPF / WinForms fixture：唯一标题、状态 JSON oracle、精确 HWND/PID 清理；
 * 另提供剪贴板/前台读取与受控无害输入（仅用于 inputGap 验证）。
 * 不触碰用户窗口，不按进程名杀进程；所有内容写在调用方传入的临时目录。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

export function createWorkDir(prefix = 'cu-compare-') {
  return mkdtempSync(join(tmpdir(), prefix))
}

export function newStamp() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}

export function median(values) {
  const arr = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (!arr.length) return null
  const mid = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2
}

export function summarizeTimes(values) {
  const arr = values.filter((v) => Number.isFinite(v))
  if (!arr.length) return { n: 0, medianMs: null, p95Ms: null, minMs: null, maxMs: null }
  const sorted = [...arr].sort((a, b) => a - b)
  const p95 = sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1))]
  return {
    n: arr.length,
    medianMs: Math.round(median(arr) * 10) / 10,
    p95Ms: Math.round(p95 * 10) / 10,
    minMs: Math.round(Math.min(...arr) * 10) / 10,
    maxMs: Math.round(Math.max(...arr) * 10) / 10,
  }
}

// ---------------------------------------------------------------------------
// WPF fixture
// ---------------------------------------------------------------------------

function wpfFixtureScript() {
  return String.raw`param(
  [Parameter(Mandatory = $true)][string]$StateFile,
  [Parameter(Mandatory = $true)][string]$Title,
  [int]$Left = 150,
  [int]$Top = 110,
  [int]$TargetX = 80,
  [int]$TargetY = 40
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$script:state = [ordered]@{
  ok = $true; owned = $true; kind = 'wpf'; pid = $PID; hwnd = 0; title = $Title
  processStart = (Get-Process -Id $PID).StartTime.ToString('o'); at = (Get-Date).ToString('o')
  text = 'SEED'; submits = 0; status = 'READY'; clicks = 0; selected = ''
  selectionStart = 0; selectionLength = 0; selectedText = ''
  keyEvents = 0; lastKey = ''
  scrollOffset = 0.0; scrollExtent = 0.0; scrollViewport = 0.0; scrollHorizontalOffset = 0.0
  clickMeDowns = 0; clickMePos1X = -1.0; clickMePos1Y = -1.0; clickMePos2X = -1.0; clickMePos2Y = -1.0
  inputMouseDowns = 0; inputPosX = -1.0; inputPosY = -1.0
  dragDown = $false; dragMoves = 0; dragUp = $false; dragCompleted = $false
  dragStartX = 0.0; dragStartY = 0.0; dragEndX = 0.0; dragEndY = 0.0; dragMaxDistance = 0.0
  targetX = $TargetX; targetY = $TargetY; targetSize = 40
  targetHits = 0; targetMisses = 0; lastClickX = -1; lastClickY = -1
  windowState = 'Normal'; minimized = $false; focus = ''
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress -Depth 6),
    (New-Object System.Text.UTF8Encoding($false)))
}
$app = New-Object System.Windows.Application
$win = New-Object System.Windows.Window
$win.Title = $Title
$win.Left = $Left; $win.Top = $Top; $win.Width = 640; $win.Height = 540
$win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
$win.ShowActivated = $false
$root = New-Object System.Windows.Controls.StackPanel

$inputBox = New-Object System.Windows.Controls.TextBox
$inputBox.Height = 28; $inputBox.Width = 580; $inputBox.Margin = '12,12,12,8'; $inputBox.FontSize = 15
$inputBox.Text = 'SEED'
[System.Windows.Automation.AutomationProperties]::SetName($inputBox, 'Input')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($inputBox, 'Input')

$buttons = New-Object System.Windows.Controls.StackPanel
$buttons.Orientation = 'Horizontal'
function New-Btn([string]$label, [string]$name) {
  $b = New-Object System.Windows.Controls.Button
  $b.Content = $label; $b.Width = 120; $b.Height = 32; $b.Margin = '12,0,0,0'
  $b.Tag = $name
  [System.Windows.Automation.AutomationProperties]::SetName($b, $name)
  [System.Windows.Automation.AutomationProperties]::SetAutomationId($b, $name)
  return $b
}
$submit = New-Btn 'Submit' 'Submit'
$clickMe = New-Btn 'ClickMe' 'ClickMe'
$minimize = New-Btn 'Minimize' 'Minimize'
[void]$buttons.Children.Add($submit)
[void]$buttons.Children.Add($clickMe)
[void]$buttons.Children.Add($minimize)

$status = New-Object System.Windows.Controls.TextBox
$status.Height = 28; $status.Width = 580; $status.Margin = '12,8,12,8'; $status.IsReadOnly = $true; $status.Text = 'READY'
[System.Windows.Automation.AutomationProperties]::SetName($status, 'Status')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($status, 'Status')

$sv = New-Object System.Windows.Controls.ScrollViewer
$sv.Height = 108; $sv.Width = 580; $sv.Margin = '12,0,12,8'
$sv.VerticalScrollBarVisibility = 'Visible'; $sv.HorizontalScrollBarVisibility = 'Disabled'; $sv.CanContentScroll = $false
[System.Windows.Automation.AutomationProperties]::SetName($sv, 'ScrollArea')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($sv, 'ScrollArea')
$sp = New-Object System.Windows.Controls.StackPanel
1..30 | ForEach-Object {
  $label = 'CUA-ITEM-{0:D2}' -f $_
  $b = New-Object System.Windows.Controls.Button
  $b.Content = $label; $b.Tag = $label; $b.Height = 26; $b.Width = 520
  [System.Windows.Automation.AutomationProperties]::SetName($b, $label)
  [System.Windows.Automation.AutomationProperties]::SetAutomationId($b, $label)
  $b.Add_Click({
    param($s, $e)
    try {
      $label = [string]$s.Tag
      $script:state.selected = $label
      $script:state.status = 'SELECTED:' + $label
      $status.Text = [string]$script:state.status
      Write-State
    } catch {}
  })
  [void]$sp.Children.Add($b)
}
$sv.Content = $sp

$board = New-Object System.Windows.Controls.Canvas
$board.Height = 140; $board.Width = 580; $board.Margin = '12,0,12,8'; $board.Background = [System.Windows.Media.Brushes]::White
$board.ClipToBounds = $true
[System.Windows.Automation.AutomationProperties]::SetName($board, 'Board')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($board, 'Board')
$target = New-Object System.Windows.Shapes.Rectangle
$target.Width = 40; $target.Height = 40; $target.Fill = [System.Windows.Media.Brushes]::Red
[System.Windows.Controls.Canvas]::SetLeft($target, [double]$TargetX)
[System.Windows.Controls.Canvas]::SetTop($target, [double]$TargetY)
[void]$board.Children.Add($target)
$script:dragStart = $null
$board.Add_MouseLeftButtonDown({
  param($s, $e)
  try {
    $p = $e.GetPosition($board)
    $x = [double]$p.X; $y = [double]$p.Y
    $script:state.lastClickX = [math]::Round($x, 1); $script:state.lastClickY = [math]::Round($y, 1)
    if ($x -ge $TargetX -and $x -le ($TargetX + 40) -and $y -ge $TargetY -and $y -le ($TargetY + 40)) {
      $script:state.targetHits = [int]$script:state.targetHits + 1
      $script:state.status = 'TARGET-HIT'
      $status.Text = [string]$script:state.status
    } else {
      $script:state.targetMisses = [int]$script:state.targetMisses + 1
    }
    $script:state.dragDown = $true
    $script:state.dragStartX = [math]::Round($x, 1); $script:state.dragStartY = [math]::Round($y, 1)
    $script:state.dragMaxDistance = 0.0
    $script:dragStart = @{ x = $x; y = $y; moved = 0.0 }
    [void]$board.CaptureMouse()
    Write-State
  } catch {}
})
$board.Add_MouseMove({
  param($s, $e)
  try {
    if ($script:state.dragDown -and $e.LeftButton -eq [System.Windows.Input.MouseButtonState]::Pressed) {
      $p = $e.GetPosition($board)
      if ($script:dragStart) {
        $dx = [double]$p.X - [double]$script:dragStart.x
        $dy = [double]$p.Y - [double]$script:dragStart.y
        $d = [math]::Sqrt($dx * $dx + $dy * $dy)
        if ($d -gt [double]$script:dragStart.moved) { $script:dragStart.moved = $d }
        $script:state.dragMaxDistance = [math]::Round([double]$script:dragStart.moved, 1)
      }
      $script:state.dragMoves = [int]$script:state.dragMoves + 1
      Write-State
    }
  } catch {}
})
$board.Add_MouseLeftButtonUp({
  param($s, $e)
  try {
    $p = $e.GetPosition($board)
    $script:state.dragEndX = [math]::Round([double]$p.X, 1); $script:state.dragEndY = [math]::Round([double]$p.Y, 1)
    $script:state.dragUp = $true
    if ($script:state.dragDown -and $script:dragStart -and [double]$script:dragStart.moved -ge 8.0) {
      $script:state.dragCompleted = $true
    }
    $script:state.dragDown = $false
    try { $board.ReleaseMouseCapture() } catch {}
    Write-State
  } catch {}
})

[void]$root.Children.Add($inputBox)
[void]$root.Children.Add($buttons)
[void]$root.Children.Add($status)
[void]$root.Children.Add($sv)
[void]$root.Children.Add($board)
$win.Content = $root

$inputBox.Add_PreviewMouseLeftButtonDown({
  param($s, $e)
  try {
    $p = $e.GetPosition($inputBox)
    $script:state.inputMouseDowns = [int]$script:state.inputMouseDowns + 1
    $script:state.inputPosX = [math]::Round([double]$p.X, 1); $script:state.inputPosY = [math]::Round([double]$p.Y, 1)
    Write-State
  } catch {}
})
$inputBox.Add_TextChanged({ try { $script:state.text = [string]$inputBox.Text; Write-State } catch {} })
$inputBox.Add_GotFocus({ try { $script:state.focus = 'Input'; Write-State } catch {} })
$inputBox.Add_SelectionChanged({
  try {
    $script:state.selectionStart = [int]$inputBox.SelectionStart
    $script:state.selectionLength = [int]$inputBox.SelectionLength
    $script:state.selectedText = [string]$inputBox.SelectedText
    Write-State
  } catch {}
})
$inputBox.Add_KeyDown({
  param($s, $e)
  try { $script:state.keyEvents = [int]$script:state.keyEvents + 1; $script:state.lastKey = [string]$e.Key; Write-State } catch {}
})
$submit.Add_Click({
  try {
    $script:state.submits = [int]$script:state.submits + 1
    $script:state.status = 'SUBMITTED:' + [string]$inputBox.Text
    $status.Text = [string]$script:state.status
    Write-State
  } catch {}
})
$clickMe.Add_PreviewMouseLeftButtonDown({
  param($s, $e)
  try {
    $p = $e.GetPosition($clickMe)
    $n = [int]$script:state.clickMeDowns + 1
    $script:state.clickMeDowns = $n
    if ($n -eq 1) {
      $script:state.clickMePos1X = [math]::Round([double]$p.X, 1); $script:state.clickMePos1Y = [math]::Round([double]$p.Y, 1)
    } elseif ($n -eq 2) {
      $script:state.clickMePos2X = [math]::Round([double]$p.X, 1); $script:state.clickMePos2Y = [math]::Round([double]$p.Y, 1)
    }
    Write-State
  } catch {}
})
$clickMe.Add_Click({
  try {
    $script:state.clicks = [int]$script:state.clicks + 1
    Write-State
  } catch {}
})
$minimize.Add_Click({
  try { $win.WindowState = 'Minimized'; $script:state.minimized = $true; $script:state.windowState = 'Minimized'; Write-State } catch {}
})
$sv.Add_ScrollChanged({
  param($s, $e)
  try {
    $script:state.scrollOffset = [math]::Round([double]$s.VerticalOffset, 1)
    $script:state.scrollExtent = [math]::Round([double]$s.ExtentHeight, 1)
    $script:state.scrollViewport = [math]::Round([double]$s.ViewportHeight, 1)
    $script:state.scrollHorizontalOffset = [math]::Round([double]$s.HorizontalOffset, 1)
    Write-State
  } catch {}
})
$win.Add_StateChanged({
  try {
    $script:state.windowState = [string]$win.WindowState
    $script:state.minimized = ($win.WindowState -eq [System.Windows.WindowState]::Minimized)
    Write-State
  } catch {}
})
$win.Add_ContentRendered({
  try {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($win)
    $script:state.hwnd = [long]$helper.Handle
    $script:state.processStart = (Get-Process -Id $PID).StartTime.ToString('o')
    try { [void]$inputBox.Focus() } catch {}
    Write-State
  } catch {}
})
[void]$win.ShowDialog()
`
}

function formFixtureScript() {
  return String.raw`param(
  [Parameter(Mandatory = $true)][string]$StateFile,
  [Parameter(Mandatory = $true)][string]$Title,
  [int]$Left = 150,
  [int]$Top = 110
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$script:state = [ordered]@{
  ok = $true; owned = $true; kind = 'form'; pid = $PID; hwnd = 0; title = $Title
  processStart = (Get-Process -Id $PID).StartTime.ToString('o'); at = (Get-Date).ToString('o')
  name = 'GUEST'; code = '0000'; agreed = $false; submits = 0; status = 'READY'; focus = ''
  windowState = 'Normal'; minimized = $false
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress -Depth 6),
    (New-Object System.Text.UTF8Encoding($false)))
}
$app = New-Object System.Windows.Application
$win = New-Object System.Windows.Window
$win.Title = $Title
$win.Left = $Left; $win.Top = $Top; $win.Width = 520; $win.Height = 400
$win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
$win.ShowActivated = $false
$root = New-Object System.Windows.Controls.StackPanel

function Add-Label([string]$text) {
  $lbl = New-Object System.Windows.Controls.TextBlock
  $lbl.Text = $text; $lbl.Margin = '24,12,24,2'; $lbl.FontSize = 13
  [void]$root.Children.Add($lbl)
}
function New-TextBox([string]$label, [string]$initial) {
  $tb = New-Object System.Windows.Controls.TextBox
  $tb.Height = 28; $tb.Width = 440; $tb.Margin = '24,0,24,8'; $tb.FontSize = 15; $tb.Text = $initial
  [System.Windows.Automation.AutomationProperties]::SetName($tb, $label)
  [System.Windows.Automation.AutomationProperties]::SetAutomationId($tb, $label)
  [void]$root.Children.Add($tb)
  return $tb
}
Add-Label 'NameField'
$nameBox = New-TextBox 'NameField' 'GUEST'
Add-Label 'CodeField'
$codeBox = New-TextBox 'CodeField' '0000'
$agree = New-Object System.Windows.Controls.CheckBox
$agree.Content = 'Agree'; $agree.Margin = '24,8,24,8'; $agree.FontSize = 15; $agree.IsChecked = $false
[System.Windows.Automation.AutomationProperties]::SetName($agree, 'Agree')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($agree, 'Agree')
[void]$root.Children.Add($agree)
$buttons = New-Object System.Windows.Controls.StackPanel
$buttons.Orientation = 'Horizontal'
$submit = New-Object System.Windows.Controls.Button
$submit.Content = 'Submit'; $submit.Width = 120; $submit.Height = 32; $submit.Margin = '24,8,0,8'
[System.Windows.Automation.AutomationProperties]::SetName($submit, 'Submit')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($submit, 'Submit')
[void]$buttons.Children.Add($submit)
[void]$root.Children.Add($buttons)
$status = New-Object System.Windows.Controls.TextBox
$status.Height = 28; $status.Width = 440; $status.Margin = '24,8,24,8'; $status.IsReadOnly = $true; $status.Text = 'READY'
[System.Windows.Automation.AutomationProperties]::SetName($status, 'Status')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($status, 'Status')
[void]$root.Children.Add($status)
$win.Content = $root
$nameBox.Add_TextChanged({ try { $script:state.name = [string]$nameBox.Text; Write-State } catch {} })
$codeBox.Add_TextChanged({ try { $script:state.code = [string]$codeBox.Text; Write-State } catch {} })
$nameBox.Add_GotFocus({ try { $script:state.focus = 'NameField'; Write-State } catch {} })
$codeBox.Add_GotFocus({ try { $script:state.focus = 'CodeField'; Write-State } catch {} })
$agree.Add_GotFocus({ try { $script:state.focus = 'Agree'; Write-State } catch {} })
$agree.Add_Checked({ try { $script:state.agreed = $true; Write-State } catch {} })
$agree.Add_Unchecked({ try { $script:state.agreed = $false; Write-State } catch {} })
$submit.Add_Click({
  try {
    if (-not $script:state.agreed) {
      $script:state.status = 'ERROR:AGREE-REQUIRED'
    } else {
      $script:state.submits = [int]$script:state.submits + 1
      $script:state.status = 'APPROVED:' + [string]$nameBox.Text + '|' + [string]$codeBox.Text
    }
    $status.Text = [string]$script:state.status
    Write-State
  } catch {}
})
$win.Add_StateChanged({
  try {
    $script:state.windowState = [string]$win.WindowState
    $script:state.minimized = ($win.WindowState -eq [System.Windows.WindowState]::Minimized)
    Write-State
  } catch {}
})
$win.Add_ContentRendered({
  try {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($win)
    $script:state.hwnd = [long]$helper.Handle
    $script:state.processStart = (Get-Process -Id $PID).StartTime.ToString('o')
    try { [void]$nameBox.Focus() } catch {}
    Write-State
  } catch {}
})
[void]$win.ShowDialog()
`
}

// ---------------------------------------------------------------------------
// WinForms fixture（ShowWithoutActivation 避免抢占用户前台）
// ---------------------------------------------------------------------------

function winformsFixtureScript() {
  return String.raw`param(
  [Parameter(Mandatory = $true)][string]$StateFile,
  [Parameter(Mandatory = $true)][string]$Title
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @"
using System.Windows.Forms;
public class CuaCompareNoActivateForm : Form {
  protected override bool ShowWithoutActivation { get { return true; } }
}
"@
$script:state = [ordered]@{
  ok = $true; owned = $true; kind = 'winforms'; pid = $PID; hwnd = 0; title = $Title
  processStart = (Get-Process -Id $PID).StartTime.ToString('o'); at = (Get-Date).ToString('o')
  text = 'SEED'; submits = 0; status = 'READY'; clicks = 0; focus = ''
  clickMeDowns = 0; clickMePos1X = -1.0; clickMePos1Y = -1.0; clickMePos2X = -1.0; clickMePos2Y = -1.0
  inputMouseDowns = 0; inputPosX = -1.0; inputPosY = -1.0
  keyEvents = 0; lastKey = ''
  windowX = 0; windowY = 0; windowWidth = 0; windowHeight = 0
  boardX = 0; boardY = 0; boardWidth = 0; boardHeight = 0
  dragDown = $false; dragMoves = 0; dragUp = $false; dragCompleted = $false
  dragStartX = 0.0; dragStartY = 0.0; dragEndX = 0.0; dragEndY = 0.0; dragMaxDistance = 0.0
  windowState = 'Normal'; minimized = $false
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress -Depth 6),
    (New-Object System.Text.UTF8Encoding($false)))
}
$form = New-Object CuaCompareNoActivateForm
$form.Text = $Title
$form.KeyPreview = $true
$form.StartPosition = 'Manual'
$form.Left = 150; $form.Top = 110; $form.Width = 640; $form.Height = 300
$form.FormBorderStyle = 'FixedSingle'; $form.MaximizeBox = $false
$script:top = 14
$inputBox = New-Object System.Windows.Forms.TextBox
$inputBox.Name = 'Input'; $inputBox.AccessibleName = 'Input'
$inputBox.Left = 14; $inputBox.Top = $script:top; $inputBox.Width = 580; $inputBox.Height = 28; $inputBox.Font = New-Object System.Drawing.Font('Segoe UI', 12)
$inputBox.Text = 'SEED'
$script:top += 40
$btnPanel = New-Object System.Windows.Forms.Panel
$btnPanel.Left = 14; $btnPanel.Top = $script:top; $btnPanel.Width = 600; $btnPanel.Height = 38
$submit = New-Object System.Windows.Forms.Button
$submit.Name = 'Submit'; $submit.AccessibleName = 'Submit'; $submit.Text = 'Submit'; $submit.Left = 0; $submit.Top = 0; $submit.Width = 120; $submit.Height = 32
$clickMe = New-Object System.Windows.Forms.Button
$clickMe.Name = 'ClickMe'; $clickMe.AccessibleName = 'ClickMe'; $clickMe.Text = 'ClickMe'; $clickMe.Left = 132; $clickMe.Top = 0; $clickMe.Width = 120; $clickMe.Height = 32
$minimize = New-Object System.Windows.Forms.Button
$minimize.Name = 'Minimize'; $minimize.AccessibleName = 'Minimize'; $minimize.Text = 'Minimize'; $minimize.Left = 264; $minimize.Top = 0; $minimize.Width = 120; $minimize.Height = 32
$btnPanel.Controls.AddRange(@($submit, $clickMe, $minimize))
$script:top += 46
$status = New-Object System.Windows.Forms.TextBox
$status.Name = 'Status'; $status.AccessibleName = 'Status'
$status.Left = 14; $status.Top = $script:top; $status.Width = 580; $status.Height = 28; $status.ReadOnly = $true; $status.Font = New-Object System.Drawing.Font('Segoe UI', 12)
$status.Text = 'READY'
$script:top += 40
$board = New-Object System.Windows.Forms.Panel
$board.Name = 'Board'; $board.AccessibleName = 'Board'; $board.Left = 14; $board.Top = $script:top; $board.Width = 580; $board.Height = 100; $board.BackColor = [System.Drawing.Color]::White; $board.BorderStyle = 'FixedSingle'
$form.Controls.AddRange(@($inputBox, $btnPanel, $status, $board))
$inputBox.Add_MouseDown({
  param($s, $e)
  try {
    $script:state.inputMouseDowns = [int]$script:state.inputMouseDowns + 1
    $script:state.inputPosX = [double]$e.X; $script:state.inputPosY = [double]$e.Y
    Write-State
  } catch {}
})
$inputBox.Add_TextChanged({ try { $script:state.text = [string]$inputBox.Text; Write-State } catch {} })
$inputBox.Add_GotFocus({ try { $script:state.focus = 'Input'; Write-State } catch {} })
$form.Add_KeyDown({ param($s, $e) try { $script:state.keyEvents = [int]$script:state.keyEvents + 1; $script:state.lastKey = [string]$e.KeyCode; Write-State } catch {} })
$submit.Add_Click({ try { $script:state.submits = [int]$script:state.submits + 1; $script:state.status = 'SUBMITTED:' + [string]$inputBox.Text; $status.Text = [string]$script:state.status; Write-State } catch {} })
$clickMe.Add_MouseDown({
  param($s, $e)
  try {
    $n = [int]$script:state.clickMeDowns + 1
    $script:state.clickMeDowns = $n
    if ($n -eq 1) { $script:state.clickMePos1X = [double]$e.X; $script:state.clickMePos1Y = [double]$e.Y }
    elseif ($n -eq 2) { $script:state.clickMePos2X = [double]$e.X; $script:state.clickMePos2Y = [double]$e.Y }
    Write-State
  } catch {}
})
$clickMe.Add_Click({ try { $script:state.clicks = [int]$script:state.clicks + 1; Write-State } catch {} })
$minimize.Add_Click({ try { $form.WindowState = 'Minimized'; $script:state.minimized = $true; $script:state.windowState = 'Minimized'; Write-State } catch {} })
$script:dragStart = $null
$board.Add_MouseDown({
  param($s, $e)
  try {
    $script:state.dragDown = $true
    $script:state.dragStartX = [double]$e.X; $script:state.dragStartY = [double]$e.Y
    $script:state.dragMaxDistance = 0.0
    $script:dragStart = @{ x = $e.X; y = $e.Y; moved = 0.0 }
    Write-State
  } catch {}
})
$board.Add_MouseMove({
  param($s, $e)
  try {
    if ($script:state.dragDown) {
      if ($script:dragStart) {
        $dx = [double]$e.X - [double]$script:dragStart.x
        $dy = [double]$e.Y - [double]$script:dragStart.y
        $d = [math]::Sqrt($dx * $dx + $dy * $dy)
        if ($d -gt [double]$script:dragStart.moved) { $script:dragStart.moved = $d }
        $script:state.dragMaxDistance = [math]::Round([double]$script:dragStart.moved, 1)
      }
      $script:state.dragMoves = [int]$script:state.dragMoves + 1
      Write-State
    }
  } catch {}
})
$board.Add_MouseUp({
  param($s, $e)
  try {
    $script:state.dragEndX = [double]$e.X; $script:state.dragEndY = [double]$e.Y
    $script:state.dragUp = $true
    if ($script:state.dragDown -and $script:dragStart -and [double]$script:dragStart.moved -ge 8.0) { $script:state.dragCompleted = $true }
    $script:state.dragDown = $false
    Write-State
  } catch {}
})
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 150
$timer.Add_Tick({
  try {
    $ws = [string]$form.WindowState
    if ($script:state.windowState -ne $ws) {
      $script:state.windowState = $ws
      $script:state.minimized = ($form.WindowState -eq [System.Windows.Forms.FormWindowState]::Minimized)
      Write-State
    }
  } catch {}
})
$timer.Start()
$form.Add_Shown({
  try {
    $script:state.hwnd = [long]$form.Handle
    $script:state.processStart = (Get-Process -Id $PID).StartTime.ToString('o')
    try {
      $wp = $form.Location
      $script:state.windowX = [long]$wp.X
      $script:state.windowY = [long]$wp.Y
      $script:state.windowWidth = [long]$form.Width
      $script:state.windowHeight = [long]$form.Height
      $bp = $board.PointToScreen([System.Drawing.Point]::Empty)
      $script:state.boardX = [long]$bp.X
      $script:state.boardY = [long]$bp.Y
      $script:state.boardWidth = [long]$board.Width
      $script:state.boardHeight = [long]$board.Height
    } catch {}
    try { $inputBox.Select(); $inputBox.Focus() } catch {}
    Write-State
  } catch {}
})
[void]$form.Show()
[System.Windows.Forms.Application]::Run($form)
`
}

function closeScript() {
  return String.raw`param([Parameter(Mandatory = $true)][long]$Hwnd)
$ErrorActionPreference = 'Stop'
$closed = $false
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $el = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$Hwnd)
  if ($el) {
    $wp = $el.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
    if ($wp) { $wp.Close(); $closed = $true }
  }
} catch {}
if (-not $closed) {
  try {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCompareClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
    [void][CuaCompareClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  } catch {}
}
`
}

/**
 * 生成并在新临时目录中启动一个夹具。
 * @param {{kind?: 'wpf'|'winforms'|'form', title?: string, targetX?: number, targetY?: number, left?: number, top?: number, workDir?: string}} opts
 */
export async function startFixture(opts = {}) {
  const kind = opts.kind || 'wpf'
  const workDir = opts.workDir || createWorkDir(`cu-cmp-${kind}-`)
  const stamp = opts.stamp || newStamp()
  const title = opts.title || `CUA-CMP-${kind.toUpperCase()}-${stamp}`
  const stateFile = join(workDir, 'state.json')
  const fixturePath = join(workDir, `fixture-${kind}.ps1`)
  const closePath = join(workDir, 'close.ps1')
  writeFileSync(fixturePath, kind === 'winforms' ? winformsFixtureScript() : (kind === 'form' ? formFixtureScript() : wpfFixtureScript()), 'utf8')
  writeFileSync(closePath, closeScript(), 'utf8')
  const args = [
    '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fixturePath,
    '-StateFile', stateFile, '-Title', title,
  ]
  if (kind === 'wpf') {
    args.push('-TargetX', String(opts.targetX ?? 80), '-TargetY', String(opts.targetY ?? 40))
  }
  if (kind === 'wpf' || kind === 'form') {
    if (opts.left !== undefined && opts.left !== null) args.push('-Left', String(opts.left))
    if (opts.top !== undefined && opts.top !== null) args.push('-Top', String(opts.top))
  }
  const child = spawn(PS, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (d) => { stderr += d })
  let state = null
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (existsSync(stateFile)) {
      state = readJson(stateFile)
      if (state?.hwnd > 0 && Number(state.pid) === child.pid && state?.processStart) break
    }
    if (child.exitCode !== null) break
    await delay(80)
  }
  if (!state?.hwnd) {
    try { child.kill() } catch {}
    throw new Error(`fixture did not start (kind=${kind}): ${stderr.slice(0, 400) || `exit=${child.exitCode}`}`)
  }
  const fx = {
    kind, title, workDir, stateFile, fixturePath, closePath, child,
    state, // stale snapshot; readState() for fresh
    readState: () => readJson(stateFile),
    async waitState(pred, timeoutMs = 15000) {
      const until = Date.now() + timeoutMs
      while (Date.now() < until) {
        const st = readJson(stateFile)
        if (st && pred(st)) return st
        await delay(80)
      }
      return readJson(stateFile)
    },
    async close({ removeWorkDir = true } = {}) {
      const st = readJson(stateFile) || state
      const hwnd = Number(st?.hwnd || state?.hwnd || 0)
      if (hwnd > 0 && child.exitCode === null) {
        spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', closePath, '-Hwnd', String(hwnd)], {
          encoding: 'utf8', timeout: 12000, windowsHide: true,
        })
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
      const aliveCheck = hwnd > 0 ? psCommand(`
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpCloseCheck { [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h); }
"@
[CuaCmpCloseCheck]::IsWindow([IntPtr]${hwnd})
`, { timeoutMs: 8000 }) : { stdout: 'false' }
      const hwndAlive = /true/i.test(String(aliveCheck.stdout || ''))
      const residue = {
        hwnd, hwndAlive, closed: child.exitCode !== null && !hwndAlive,
        forcedExactPid: forced, exitCode: child.exitCode,
      }
      if (removeWorkDir) { try { rmSync(workDir, { recursive: true, force: true }) } catch {} }
      return residue
    },
  }
  return fx
}

// ---------------------------------------------------------------------------
// 前台 / 剪贴板 / 受控输入（一次性 PowerShell 小工具，均不影响用户窗口）
// ---------------------------------------------------------------------------

export function psCommand(script, { timeoutMs = 15000, sta = false } = {}) {
  const args = ['-NoProfile', ...(sta ? ['-STA'] : ['-NonInteractive']), '-ExecutionPolicy', 'Bypass', '-Command', script]
  const r = spawnSync(PS, args, { encoding: 'utf8', timeout: timeoutMs, windowsHide: true })
  return { code: r.status, stdout: String(r.stdout || '').trim(), stderr: String(r.stderr || '').trim(), error: r.error ? String(r.error.message || r.error) : '' }
}

const WIN32_FOREGROUND = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpFg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
}
"@
`

export function getForegroundWindow() {
  const r = psCommand(`${WIN32_FOREGROUND}\n$h = [long][CuaCmpFg]::GetForegroundWindow(); Write-Output $h`)
  const n = Number(r.stdout.split(/\r?\n/).pop())
  return Number.isFinite(n) ? n : null
}

export function captureClipboard() {
  const script = `
Add-Type -AssemblyName System.Windows.Forms
$hasText = [System.Windows.Forms.Clipboard]::ContainsText()
$hasImage = [System.Windows.Forms.Clipboard]::ContainsImage()
$hasFile = [System.Windows.Forms.Clipboard]::ContainsFileDropList()
$text = if ($hasText) { [System.Windows.Forms.Clipboard]::GetText() } else { $null }
[ordered]@{ hasText = $hasText; hasImage = $hasImage; hasFileDropList = $hasFile; text = $text } | ConvertTo-Json -Compress
`
  const r = psCommand(script, { sta: true })
  try {
    const obj = JSON.parse(r.stdout.split(/\r?\n/).filter(Boolean).pop() || '{}')
    return { ok: true, ...obj }
  } catch {
    return { ok: false, error: (r.stderr || r.error || 'clipboard read failed').slice(0, 300) }
  }
}

export function restoreClipboard(snapshot) {
  if (!snapshot?.ok) return { restored: false, reason: 'clipboard snapshot unavailable' }
  if (!snapshot.hasText) return { restored: false, reason: snapshot.hasImage || snapshot.hasFileDropList ? 'original clipboard non-text; not restored' : 'original clipboard empty/non-text' }
  const b64 = Buffer.from(String(snapshot.text ?? ''), 'utf8').toString('base64')
  const script = `
Add-Type -AssemblyName System.Windows.Forms
$bytes = [Convert]::FromBase64String('${b64}')
$text = [Text.Encoding]::UTF8.GetString($bytes)
[System.Windows.Forms.Clipboard]::SetText($text)
Write-Output 'OK'
`
  const r = psCommand(script, { sta: true })
  return { restored: r.stdout.endsWith('OK'), reason: r.stderr || r.error || '' }
}

/** 读取 Windows 最后输入空闲时长（毫秒）；失败返回 null。 */
export function getInputIdleMs() {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpIdle {
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  [DllImport("kernel32.dll")] public static extern uint GetTickCount();
}
"@
$li = New-Object CuaCmpIdle+LASTINPUTINFO
$li.cbSize = [uint32][System.Runtime.InteropServices.Marshal]::SizeOf($li)
if ([CuaCmpIdle]::GetLastInputInfo([ref]$li)) {
  $tick = [CuaCmpIdle]::GetTickCount()
  $idle = [int64](([uint64]$tick - [uint64]$li.dwTime) -band 0xFFFFFFFF)
  Write-Output $idle
} else { Write-Output -1 }
`
  const r = psCommand(script)
  const n = Number((r.stdout.split(/\r?\n/).filter(Boolean).pop() || ''))
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** 受控无害输入：SendInput 相对移动鼠标 1px 再移回（不点击、不按键、不改变焦点）。 */
export function injectHarmlessInput() {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpInput {
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public MOUSEINPUT mi; }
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
$n1 = [CuaCmpInput]::Move(8, 0)
Start-Sleep -Milliseconds 80
$n2 = [CuaCmpInput]::Move(-8, 0)
Write-Output ("{0},{1}" -f $n1, $n2)
`
  const r = psCommand(script)
  return { ok: /1,1/.test(r.stdout), detail: r.stdout || r.stderr || r.error || '' }
}

/** 读取 UIA 元素中心与窗口矩形（物理像素坐标系，供坐标/相对坐标换算）。 */
export function getElementMetrics(hwnd, name) {
  const script = `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpRect {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
}
"@
$h = [IntPtr]${Number(hwnd)}
$root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
$cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, ${JSON.stringify(String(name))})
$el = $null
if ($root) { $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond) }
$wr = New-Object CuaCmpRect+RECT
[void][CuaCmpRect]::GetWindowRect($h, [ref]$wr)
$out = [ordered]@{ found = $false; window = @{ x = $wr.Left; y = $wr.Top; width = ($wr.Right - $wr.Left); height = ($wr.Bottom - $wr.Top) } }
if ($el) {
  $r = $el.Current.BoundingRectangle
  $out.found = $true
  $out.rect = @{ x = [math]::Round($r.X, 1); y = [math]::Round($r.Y, 1); width = [math]::Round($r.Width, 1); height = [math]::Round($r.Height, 1) }
  $out.centerX = [math]::Round($r.X + $r.Width / 2, 1)
  $out.centerY = [math]::Round($r.Y + $r.Height / 2, 1)
}
$out | ConvertTo-Json -Compress -Depth 5
`
  const r = psCommand(script)
  try { return JSON.parse(r.stdout.split(/\r?\n/).filter(Boolean).pop() || '{}') } catch { return { found: false, error: r.stderr || r.error || r.stdout } }
}

/** 外部最小化/恢复工具（仅精确 HWND；用于 show/activate 用例准备状态）。 */
export function windowAction(hwnd, action) {
  const cmd = action === 'minimize' ? 6 : 9 // SW_MINIMIZE=6, SW_RESTORE=9
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpWinAct {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$h = [IntPtr]${Number(hwnd)}
if (${cmd} -eq 9) { [void][CuaCmpWinAct]::ShowWindowAsync($h, 9); [void][CuaCmpWinAct]::SetForegroundWindow($h) }
else { [void][CuaCmpWinAct]::ShowWindowAsync($h, ${cmd}) }
Write-Output 'OK'
`
  const r = psCommand(script)
  return { ok: r.stdout.endsWith('OK'), detail: r.stderr || r.error || '' }
}

/** 读取窗口是否最小化/可见（精确 HWND）。 */
export function getWindowInfo(hwnd) {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCmpWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
}
"@
$h = [IntPtr]${Number(hwnd)}
$r = New-Object CuaCmpWin+RECT
$ok = [CuaCmpWin]::GetWindowRect($h, [ref]$r)
[ordered]@{ window = [CuaCmpWin]::IsWindow($h); visible = [CuaCmpWin]::IsWindowVisible($h); iconic = [CuaCmpWin]::IsIconic($h); rect = @($r.Left, $r.Top, $r.Right, $r.Bottom); rectOk = $ok } | ConvertTo-Json -Compress
`
  const r = psCommand(script)
  try { return JSON.parse(r.stdout.split(/\r?\n/).filter(Boolean).pop() || '{}') } catch { return { error: r.stderr || r.error || r.stdout } }
}

export function cleanupWorkDir(dir) {
  try { rmSync(dir, { recursive: true, force: true }) } catch {}
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true })
}
