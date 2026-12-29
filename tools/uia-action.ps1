# UIA control-pattern action helper (semantic, no synthetic input).
# Persistent sidecar: ASCII-only on purpose (Windows PowerShell 5.1 parses BOM-less files as ANSI).
# Protocol: stdin one JSON request per line; stdout one JSON response per line.
#   {"cmd":"act","hwnd":77,"pid":4242,"role":"CheckBox","name":"Accept",
#    "automationId":"","rect":{"x":10,"y":20,"w":80,"h":24},"action":"toggle"}
#   {"cmd":"shutdown"}
# Startup emits {"ready":true} after Add-Type compiles.
# Matching: target HWND -> UIA subtree, unique ControlType+Name+rect match; ambiguity fails closed.
# No screenshot, no file writes, no network.
$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type -AssemblyName WindowsBase
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshUiaActNative {
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
  try { [void][DshUiaActNative]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {
    try { [void][DshUiaActNative]::SetProcessDPIAware() } catch { }
  }
} catch {
  $initError = $_.Exception.Message -replace '"', "'"
  [Console]::Out.WriteLine("{`"ready`":false,`"error`":`"$initError`"}")
  exit 1
}

$script:lastFailure = $null

function New-Failure([string]$code, [string]$message, [bool]$dispatched = $false, $diag = $null) {
  $payload = [ordered]@{
    ok = $false
    code = $code
    error = $message
    dispatched = $dispatched
    unknown = $dispatched
  }
  if ($diag) { $payload.diagnostics = $diag }
  $script:lastFailure = $payload
  throw 'DSH_UIA_ACTION_FAILURE'
}

function ControlTypeForRole([string]$role) {
  $r = ([string]$role).Trim().ToLowerInvariant()
  switch ($r) {
    'button' { return [System.Windows.Automation.ControlType]::Button }
    'checkbox' { return [System.Windows.Automation.ControlType]::CheckBox }
    'radiobutton' { return [System.Windows.Automation.ControlType]::RadioButton }
    'tabitem' { return [System.Windows.Automation.ControlType]::TabItem }
    'listitem' { return [System.Windows.Automation.ControlType]::ListItem }
    'treeitem' { return [System.Windows.Automation.ControlType]::TreeItem }
    'menuitem' { return [System.Windows.Automation.ControlType]::MenuItem }
    'hyperlink' { return [System.Windows.Automation.ControlType]::Hyperlink }
    'splitbutton' { return [System.Windows.Automation.ControlType]::SplitButton }
    'combobox' { return [System.Windows.Automation.ControlType]::ComboBox }
    default { return $null }
  }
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
      w = (SafeInt $r.Width); h = (SafeInt $r.Height)
    }
  } catch { return $null }
}

function RectScore($r, [double]$tx, [double]$ty, [double]$tw, [double]$th) {
  if ($null -eq $r) { return 0.0 }
  try {
    if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { return 0.0 }
    $rx = [double]$r.X; $ry = [double]$r.Y; $rw = [double]$r.Width; $rh = [double]$r.Height
    $ix1 = [Math]::Max($rx, $tx)
    $iy1 = [Math]::Max($ry, $ty)
    $ix2 = [Math]::Min($rx + $rw, $tx + $tw)
    $iy2 = [Math]::Min($ry + $rh, $ty + $th)
    $iw = [Math]::Max(0.0, $ix2 - $ix1)
    $ih = [Math]::Max(0.0, $iy2 - $iy1)
    $inter = $iw * $ih
    if ($inter -le 0) { return 0.0 }
    $union = ($rw * $rh) + ($tw * $th) - $inter
    if ($union -le 0) { return 0.0 }
    $iou = $inter / $union
    $dx = [Math]::Abs(($rx + $rw / 2.0) - ($tx + $tw / 2.0))
    $dy = [Math]::Abs(($ry + $rh / 2.0) - ($ty + $th / 2.0))
    $centerBoost = 0.0
    if ($dx -le 4.0 -and $dy -le 4.0) { $centerBoost = 0.05 }
    return [Math]::Min(1.0, $iou + $centerBoost)
  } catch { return 0.0 }
}

function ElementInfo($el) {
  if (-not $el) { return $null }
  try {
    $r = $el.Current.BoundingRectangle
    return [ordered]@{
      role = [string]$el.Current.ControlType.ProgrammaticName
      name = (([string]$el.Current.Name) -replace '\s+', ' ').Trim()
      automationId = [string]$el.Current.AutomationId
      className = [string]$el.Current.ClassName
      bounds = RectJson $r
    }
  } catch { return $null }
}

function Get-StateValue($el, [string]$patternName, [string]$prop) {
  $obj = $null
  try {
    $pattern = switch ($patternName) {
      'Toggle' { [System.Windows.Automation.TogglePattern]::Pattern }
      'SelectionItem' { [System.Windows.Automation.SelectionItemPattern]::Pattern }
      'ExpandCollapse' { [System.Windows.Automation.ExpandCollapsePattern]::Pattern }
      default { $null }
    }
    if (-not $pattern) { return $null }
    if (-not $el.TryGetCurrentPattern($pattern, [ref]$obj)) { return $null }
    if ($patternName -eq 'Toggle') { return [string]([System.Windows.Automation.TogglePattern]$obj).Current.ToggleState }
    if ($patternName -eq 'SelectionItem') { return [bool]([System.Windows.Automation.SelectionItemPattern]$obj).Current.IsSelected }
    if ($patternName -eq 'ExpandCollapse') { return [string]([System.Windows.Automation.ExpandCollapsePattern]$obj).Current.ExpandCollapseState }
  } catch { return $null }
  return $null
}

function Invoke-Request($req) {
  $script:lastFailure = $null
  try {
    $Hwnd = [long]$req.hwnd
    $TargetPid = [int]$req.pid
    $Role = [string]$req.role
    $Name = [string]$req.name
    $Action = ([string]$req.action).Trim().ToLowerInvariant()
    if (-not $Action) { New-Failure 'invalid_request' 'missing action' }
    $ControlType = ControlTypeForRole $Role
    if (-not $ControlType) { New-Failure 'invalid_request' ("unsupported role: " + $Role) }

    $tx = 0.0; $ty = 0.0; $tw = 0.0; $th = 0.0
    if ($req.rect) {
      $tx = [double]$req.rect.x; $ty = [double]$req.rect.y
      $tw = [double]$req.rect.w; $th = [double]$req.rect.h
    }
    if (-not ($tw -gt 0) -or -not ($th -gt 0)) {
      New-Failure 'invalid_request' 'rect x/y/w/h required'
    }

    $target = [IntPtr]$Hwnd
    if (-not [DshUiaActNative]::IsWindow($target)) {
      New-Failure 'window_not_found' 'window not found'
    }
    $actualPid = 0
    [void][DshUiaActNative]::GetWindowThreadProcessId($target, [ref]$actualPid)
    if ([int]$actualPid -ne [int]$TargetPid) {
      New-Failure 'pid_mismatch' 'target hwnd belongs to another pid'
    }

    $rootEl = $null
    try { $rootEl = [System.Windows.Automation.AutomationElement]::FromHandle($target) } catch { }
    if (-not $rootEl) { New-Failure 'window_not_found' 'no UIA root element for target hwnd' }
    $rootProcess = 0
    try { $rootProcess = [int]$rootEl.Current.ProcessId } catch { }
    if ($rootProcess -ne 0 -and $rootProcess -ne $TargetPid) {
      New-Failure 'pid_mismatch' 'UIA root process does not match target pid'
    }

    $cond = $null
    $baseCond = New-Object System.Windows.Automation.PropertyCondition(
      [System.Windows.Automation.AutomationElement]::ControlTypeProperty, $ControlType)
    if (-not [string]::IsNullOrWhiteSpace($Name)) {
      $nameCond = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::NameProperty, $Name)
      $cond = New-Object System.Windows.Automation.AndCondition($baseCond, $nameCond)
    } else {
      $cond = $baseCond
    }

    $found = $null
    try {
      $found = $rootEl.FindAll([System.Windows.Automation.TreeScope]::Subtree, $cond)
    } catch {
      New-Failure 'uia_scan_failed' ('UIA subtree scan failed: ' + [string]$_.Exception.Message)
    }
    if (-not $found -or $found.Count -eq 0) {
      New-Failure 'target_unmatched' 'no UIA element matched role/name'
    }
    $limit = [Math]::Min($found.Count, 512)
    $scored = New-Object System.Collections.ArrayList
    for ($i = 0; $i -lt $limit; $i++) {
      $cand = $found.Item($i)
      if (-not $cand) { continue }
      $score = 0.0
      try { $score = RectScore ($cand.Current.BoundingRectangle) $tx $ty $tw $th } catch { $score = 0.0 }
      if ($score -gt 0.35) {
        [void]$scored.Add([pscustomobject]@{ el = $cand; score = $score })
      }
    }
    if ($scored.Count -eq 0) {
      New-Failure 'target_unmatched' 'matched role/name but no element at snapshot rect' $false ([ordered]@{
        candidates = [int]$found.Count; limit = [int]$limit
      })
    }
    $sorted = @($scored | Sort-Object -Property score -Descending)
    $best = $sorted[0]
    if ($best.score -lt 0.45) {
      New-Failure 'target_unmatched' 'rect match score below threshold' $false ([ordered]@{ best = [double]$best.score })
    }
    if ($sorted.Count -gt 1 -and ([double]$sorted[0].score - [double]$sorted[1].score) -lt 0.05) {
      New-Failure 'target_ambiguous' 'multiple UIA elements matched role/name/rect equally' $false ([ordered]@{
        best = [double]$sorted[0].score; second = [double]$sorted[1].score
      })
    }
    $el = $best.el
    try {
      if ([bool]$el.Current.IsPassword) { New-Failure 'password_denied' 'UIA target is a password element' }
      if (-not [bool]$el.Current.IsEnabled) { New-Failure 'disabled' 'UIA target is disabled' }
      if ([bool]$el.Current.IsOffscreen) { New-Failure 'offscreen' 'UIA target is offscreen' }
    } catch {
      if ($script:lastFailure) { throw 'DSH_UIA_ACTION_FAILURE' }
      New-Failure 'target_unreadable' ('cannot read UIA element state: ' + [string]$_.Exception.Message)
    }

    $info = ElementInfo $el
    $patternName = ''
    $stateBefore = $null
    $stateAfter = $null
    $effect = 'unverifiable'
    $confirmed = $false

    if ($Action -eq 'invoke') {
      $patternName = 'Invoke'
      $obj = $null
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$obj)) {
        New-Failure 'pattern_missing' 'InvokePattern not available'
      }
      try { ([System.Windows.Automation.InvokePattern]$obj).Invoke() } catch {
        New-Failure 'pattern_call_failed' ('Invoke failed: ' + [string]$_.Exception.Message) $true
      }
    } elseif ($Action -eq 'toggle') {
      $patternName = 'Toggle'
      $obj = $null
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$obj)) {
        New-Failure 'pattern_missing' 'TogglePattern not available'
      }
      $tp = [System.Windows.Automation.TogglePattern]$obj
      $stateBefore = [string]$tp.Current.ToggleState
      try { $tp.Toggle() } catch {
        New-Failure 'pattern_call_failed' ('Toggle failed: ' + [string]$_.Exception.Message) $true
      }
      for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Milliseconds 50
        try { $stateAfter = [string]$tp.Current.ToggleState } catch { $stateAfter = $null }
        if ($null -ne $stateAfter -and $stateAfter -ne $stateBefore) { $confirmed = $true; break }
      }
      if ($confirmed) { $effect = 'confirmed' }
    } elseif ($Action -eq 'select' -or $Action -eq 'add' -or $Action -eq 'remove') {
      $patternName = 'SelectionItem'
      $obj = $null
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$obj)) {
        New-Failure 'pattern_missing' 'SelectionItemPattern not available'
      }
      $sp = [System.Windows.Automation.SelectionItemPattern]$obj
      $stateBefore = [bool]$sp.Current.IsSelected
      $desired = ($Action -ne 'remove')
      try {
        if ($Action -eq 'select') { $sp.Select() }
        elseif ($Action -eq 'add') { $sp.AddToSelection() }
        else { $sp.RemoveFromSelection() }
      } catch {
        New-Failure 'pattern_call_failed' ('SelectionItem failed: ' + [string]$_.Exception.Message) $true
      }
      for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Milliseconds 50
        try { $stateAfter = [bool]$sp.Current.IsSelected } catch { $stateAfter = $null }
        if ($null -ne $stateAfter -and [bool]$stateAfter -eq $desired) { $confirmed = $true; break }
      }
      if ($confirmed) { $effect = 'confirmed' }
    } elseif ($Action -eq 'toggleexpand' -or $Action -eq 'expand' -or $Action -eq 'collapse') {
      $patternName = 'ExpandCollapse'
      $obj = $null
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$obj)) {
        New-Failure 'pattern_missing' 'ExpandCollapsePattern not available'
      }
      $ep = [System.Windows.Automation.ExpandCollapsePattern]$obj
      $stateBefore = [string]$ep.Current.ExpandCollapseState
      if ($stateBefore -eq 'LeafNode') {
        New-Failure 'not_applicable' 'ExpandCollapseState is LeafNode'
      }
      $doExpand = $true
      if ($Action -eq 'expand') { $doExpand = $true }
      elseif ($Action -eq 'collapse') { $doExpand = $false }
      else { $doExpand = ($stateBefore -ne 'Expanded') }
      try {
        if ($doExpand) { $ep.Expand() } else { $ep.Collapse() }
      } catch {
        New-Failure 'pattern_call_failed' ('ExpandCollapse failed: ' + [string]$_.Exception.Message) $true
      }
      $desired = if ($doExpand) { 'Expanded' } else { 'Collapsed' }
      for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Milliseconds 50
        try { $stateAfter = [string]$ep.Current.ExpandCollapseState } catch { $stateAfter = $null }
        if ($stateAfter -eq $desired) { $confirmed = $true; break }
      }
      if ($confirmed) { $effect = 'confirmed' }
    } elseif ($Action -eq 'scrollintoview') {
      $patternName = 'ScrollItem'
      $obj = $null
      if (-not $el.TryGetCurrentPattern([System.Windows.Automation.ScrollItemPattern]::Pattern, [ref]$obj)) {
        New-Failure 'pattern_missing' 'ScrollItemPattern not available'
      }
      try { ([System.Windows.Automation.ScrollItemPattern]$obj).ScrollIntoView() } catch {
        New-Failure 'pattern_call_failed' ('ScrollIntoView failed: ' + [string]$_.Exception.Message) $true
      }
    } else {
      New-Failure 'invalid_request' ('unsupported action: ' + $Action)
    }

    return [ordered]@{
      ok = $true
      dispatched = $true
      pattern = $patternName
      action = $Action
      effect = $effect
      confirmed = $confirmed
      stateBefore = $stateBefore
      stateAfter = $stateAfter
      element = $info
    }
  } catch {
    if ($script:lastFailure) {
      $failed = $script:lastFailure
      $script:lastFailure = $null
      return $failed
    }
    return [ordered]@{
      ok = $false
      code = 'uia_action_failed'
      error = [string]$_.Exception.Message
      dispatched = $false
    }
  }
}

[Console]::Out.WriteLine('{"ready":true}')
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if ([string]::IsNullOrEmpty($line)) { continue }
  $req = $null
  try { $req = $line | ConvertFrom-Json } catch {
    [Console]::Out.WriteLine('{"ok":false,"code":"bad_request","error":"invalid JSON","dispatched":false}')
    continue
  }
  if ($req.cmd -eq 'shutdown') { break }
  $result = $null
  try { $result = Invoke-Request $req } catch {
    if ($script:lastFailure) { $result = $script:lastFailure; $script:lastFailure = $null }
    else { $result = [ordered]@{ ok = $false; code = 'uia_action_failed'; error = [string]$_.Exception.Message; dispatched = $false } }
  }
  [Console]::Out.WriteLine((ConvertTo-Json $result -Compress -Depth 10))
}
