# UIA TextPattern selectText for PTC (read/write accessibility action; no synthetic input).
# ASCII-only on purpose: Windows PowerShell 5.1 parses BOM-less files as ANSI.
# Usage:
#   powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File uia-text.ps1 `
#     -Hwnd <hwnd> -TargetPid <pid> -ScreenX <x> -ScreenY <y> `
#     -TextB64 <base64> [-PrefixB64 <base64>] [-SuffixB64 <base64>] [-SelectionType text]
# Output: one JSON line on stdout. No screenshot, no file writes.
param(
  [Parameter(Mandatory = $true)][long]$Hwnd,
  [Parameter(Mandatory = $true)][int]$TargetPid,
  [Parameter(Mandatory = $true)][int]$ScreenX,
  [Parameter(Mandatory = $true)][int]$ScreenY,
  [Parameter(Mandatory = $true)][string]$TextB64,
  [string]$PrefixB64 = '',
  [string]$SuffixB64 = '',
  [string]$SelectionType = 'text'
)
$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type -AssemblyName WindowsBase
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshTextNative {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@

  try { [void][DshTextNative]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {
    try { [void][DshTextNative]::SetProcessDPIAware() } catch { }
  }

  function B64Text([string]$v) {
    if ([string]::IsNullOrEmpty($v)) { return '' }
    try { return [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($v)) }
    catch { return '' }
  }

  function SafeInt([double]$v) {
    if ([double]::IsNaN($v) -or [double]::IsInfinity($v)) { return 0 }
    if ($v -gt [int]::MaxValue) { return [int]::MaxValue }
    if ($v -lt [int]::MinValue) { return [int]::MinValue }
    return [int]$v
  }

  function RectJson($r) {
    if ($null -eq $r) { return $null }
    try {
      if ($r.IsEmpty) { return $null }
      return [ordered]@{
        x = (SafeInt $r.X); y = (SafeInt $r.Y)
        width = (SafeInt $r.Width); height = (SafeInt $r.Height)
      }
    } catch { return $null }
  }

  function RectContains($r, [int]$x, [int]$y) {
    if ($null -eq $r) { return $false }
    try {
      if ($r.IsEmpty) { return $false }
      return ($x -ge $r.X) -and ($x -lt ($r.X + $r.Width)) -and ($y -ge $r.Y) -and ($y -lt ($r.Y + $r.Height))
    } catch { return $false }
  }

  function ElInfo($el) {
    if (-not $el) { return $null }
    try {
      $r = $el.Current.BoundingRectangle
      return [ordered]@{
        role = [string]$el.Current.ControlType.ProgrammaticName
        name = (([string]$el.Current.Name) -replace '\s+', ' ')
        automationId = [string]$el.Current.AutomationId
        className = [string]$el.Current.ClassName
        processId = [int]$el.Current.ProcessId
        offscreen = [bool]$el.Current.IsOffscreen
        bounds = RectJson $r
      }
    } catch { return $null }
  }

  function Test-TextElement($el, [string]$source) {
    if (-not $el) { return $null }
    $obj = $null
    try {
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$obj)) { return $null }
    } catch { return $null }
    try {
      $tp = [System.Windows.Automation.TextPattern]$obj
      $r = $el.Current.BoundingRectangle
      if ($source -eq 'subtree' -and -not (RectContains $r $ScreenX $ScreenY)) { return $null }
      $area = 0.0
      try { $area = [double]$r.Width * [double]$r.Height } catch { }
      return [pscustomobject]@{
        el = $el
        tp = $tp
        source = $source
        bounds = $r
        area = $area
        info = (ElInfo $el)
      }
    } catch { return $null }
  }

  function New-Failure([string]$code, [string]$message, $diag) {
    $payload = [ordered]@{
      ok = $false
      code = $code
      error = $message
      point = [ordered]@{ x = $ScreenX; y = $ScreenY }
      diagnostics = $diag
    }
    [Console]::Out.WriteLine((ConvertTo-Json $payload -Compress -Depth 10))
    exit 0
  }

  function Select-Range($tp, $range, [string]$selectionType) {
    if ($selectionType -eq 'cursor_before') {
      $range.MoveEndpointByRange(
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::End,
        $range,
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::Start)
    } elseif ($selectionType -eq 'cursor_after') {
      $range.MoveEndpointByRange(
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::Start,
        $range,
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::End)
    }
    $range.Select()
    $selected = ''
    try {
      $sel = $tp.GetSelection()
      if ($sel -and $sel.Length -gt 0) { $selected = [string]$sel[0].GetText(-1) }
    } catch { }
    return $selected
  }

  $text = B64Text $TextB64
  if ([string]::IsNullOrEmpty($text)) {
    New-Failure 'invalid_text' 'text is empty' $null
  }
  $prefix = B64Text $PrefixB64
  $suffix = B64Text $SuffixB64
  if ($SelectionType -notin @('text', 'cursor_before', 'cursor_after')) {
    New-Failure 'invalid_selection_type' 'selectionType must be text/cursor_before/cursor_after' $null
  }

  $target = [IntPtr]$Hwnd
  if (-not [DshTextNative]::IsWindow($target)) {
    New-Failure 'window_not_found' 'window not found' $null
  }
  $actualPid = 0
  [void][DshTextNative]::GetWindowThreadProcessId($target, [ref]$actualPid)
  if ([int]$actualPid -ne [int]$TargetPid) {
    New-Failure 'pid_mismatch' 'target hwnd belongs to another pid' $null
  }

  $p = New-Object DshTextNative+POINT
  $p.X = $ScreenX
  $p.Y = $ScreenY
  $hit = [DshTextNative]::WindowFromPoint($p)
  if ($hit -eq [IntPtr]::Zero) {
    New-Failure 'point_not_in_target' 'no window at point' $null
  }
  $targetRoot = [DshTextNative]::GetAncestor($target, 2)
  if ($targetRoot -eq [IntPtr]::Zero) { $targetRoot = $target }
  $hitRoot = [DshTextNative]::GetAncestor($hit, 2)
  if ($hitRoot -eq [IntPtr]::Zero) { $hitRoot = $hit }
  if ($hitRoot -ne $targetRoot) {
    New-Failure 'point_not_in_target' 'point belongs to another top-level window' ([ordered]@{
      targetRoot = $targetRoot.ToInt64(); hitRoot = $hitRoot.ToInt64()
    })
  }

  $rootEl = $null
  try { $rootEl = [System.Windows.Automation.AutomationElement]::FromHandle($target) } catch { }
  if (-not $rootEl) {
    New-Failure 'no_element' 'no automation element for target hwnd' $null
  }
  $rootProcess = 0
  try { $rootProcess = [int]$rootEl.Current.ProcessId } catch { }
  if ($rootProcess -ne 0 -and $rootProcess -ne $TargetPid) {
    New-Failure 'pid_mismatch' 'UIA root process does not match target pid' $null
  }

  $point = New-Object System.Windows.Point([double]$ScreenX, [double]$ScreenY)
  $fromPoint = $null
  try { $fromPoint = [System.Windows.Automation.AutomationElement]::FromPoint($point) } catch { }
  $fromPointInfo = ElInfo $fromPoint

  $candidates = New-Object System.Collections.ArrayList
  $cur = $fromPoint
  $depth = 0
  while ($cur -and $depth -lt 16) {
    $cand = Test-TextElement $cur 'point'
    if ($cand) { [void]$candidates.Add($cand) }
    try { $cur = [System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($cur) } catch { $cur = $null }
    $depth++
  }

  try {
    $all = $rootEl.FindAll([System.Windows.Automation.TreeScope]::Subtree,
      [System.Windows.Automation.Condition]::TrueCondition)
    $limit = [Math]::Min($all.Count, 5000)
    for ($i = 0; $i -lt $limit; $i++) {
      $cand = Test-TextElement $all.Item($i) 'subtree'
      if ($cand) { [void]$candidates.Add($cand) }
    }
  } catch { }

  if ($candidates.Count -eq 0) {
    New-Failure 'text_pattern_missing' 'no UIA TextPattern at point or in subtree' ([ordered]@{
      fromPoint = $fromPointInfo
    })
  }

  $chosen = $candidates | Sort-Object area | Select-Object -First 1
  $search = $prefix + $text + $suffix
  $range = $null
  try {
    $doc = $chosen.tp.DocumentRange
    $range = $doc.FindText($search, $false, $false)
  } catch {
    New-Failure 'text_failed' ('FindText failed: ' + $_.Exception.Message) ([ordered]@{ element = $chosen.info })
  }
  if (-not $range) {
    New-Failure 'text_not_found' 'text not found in TextPattern document' ([ordered]@{
      element = $chosen.info
      searched = $search.Length
    })
  }

  try {
    if ($prefix.Length -gt 0) {
      [void]$range.MoveEndpointByUnit(
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::Start,
        [System.Windows.Automation.Text.TextUnit]::Character,
        $prefix.Length)
    }
    if ($suffix.Length -gt 0) {
      [void]$range.MoveEndpointByUnit(
        [System.Windows.Automation.Text.TextPatternRangeEndpoint]::End,
        [System.Windows.Automation.Text.TextUnit]::Character,
        (-1 * $suffix.Length))
    }
  } catch {
    New-Failure 'text_failed' ('range adjust failed: ' + $_.Exception.Message) ([ordered]@{ element = $chosen.info })
  }

  $selected = ''
  try {
    $selected = Select-Range $chosen.tp $range $SelectionType
  } catch {
    New-Failure 'text_failed' ('Select failed: ' + $_.Exception.Message) ([ordered]@{ element = $chosen.info })
  }

  $payload = [ordered]@{
    ok = $true
    code = 'ok'
    method = 'uia_text'
    source = $chosen.source
    selectionType = $SelectionType
    selectedText = $selected
    role = [string]$chosen.info.role
    name = [string]$chosen.info.name
    automationId = [string]$chosen.info.automationId
    element = $chosen.info
    candidates = $candidates.Count
    point = [ordered]@{ x = $ScreenX; y = $ScreenY }
    diagnostics = [ordered]@{ fromPoint = $fromPointInfo }
  }
  [Console]::Out.WriteLine((ConvertTo-Json $payload -Compress -Depth 10))
} catch {
  $payload = [ordered]@{
    ok = $false
    code = 'text_failed'
    error = [string]$_.Exception.Message
  }
  [Console]::Out.WriteLine((ConvertTo-Json $payload -Compress -Depth 10))
  exit 0
}
