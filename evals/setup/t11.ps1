param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $sentinelState = Join-Path (Get-TaskDir) 'sentinel.json'
  $sent = Open-TestSentinel -TaskId $TaskId -StateFile $sentinelState
  $checks += (Add-Check 'sentinel opened' ([bool]$sent.ok) ("hwnd=$($sent.hwnd) pid=$($sent.pid) reason=$($sent.reason)"))
  if (-not $sent.ok) {
    Out-Finish -Ok $false -Checks $checks -EnvError ('sentinel unavailable: ' + $sent.reason) -Kind 'setup'
  }
  $base = Get-TaskDir
  $s4Profile = Get-S4Profile
  [void](New-TaskDir 'out')
  $staleReplica = Join-Path $base 'out\replica.png'
  if (Test-Path $staleReplica) { Remove-Item $staleReplica -Force }
  # Put both inputs directly in task_dir: the previous seed\ subdirectory made
  # the model guess a path and retry file-open navigation before drawing.
  $refPath = Join-Path $base 's4-t11-ref.png'
  $canvas = Join-Path $base 's4-t11-canvas.png'
  if (Test-Path $refPath) { Remove-Item $refPath -Force }
  if (Test-Path $canvas) { Remove-Item $canvas -Force }
  New-PaintReferencePng $refPath $s4Profile
  New-TestBlankPng $canvas 800 600
  $startedAt = (Get-Date).ToUniversalTime()

  $viewerState = Join-Path $base 'viewer.json'
  $paintState = Join-Path $base 'paint.json'
  # Open Paint first, reference browser last: the reference is readable on entry,
  # and the Paint window stays open behind it for computer_activate.
  $paint = Open-TestPaintDoc -SeedPath $canvas -TitleNeedle 's4-t11-canvas' -StateFile $paintState
  $brush = [ordered]@{ ok = $true; reason = 'realistic profile: brush width not preset'; results = @() }
  if ($paint.ok) {
    Maximize-TestWindow ([int]$paint.hwnd)
    Start-Sleep -Milliseconds 600
    if ($s4Profile -ne 'realistic') {
      # Simple profile: fix deterministic 8px width via Paint's AX size menu.
      $brush = Set-TestPaintShapeWidths -Hwnd ([int]$paint.hwnd) -SizeIndex 2
    }
  } else {
    $brush = [ordered]@{ ok = $false; reason = 'paint not opened'; results = @() }
  }
  $checks += (Add-Check 'paint test window' ([bool]$paint.ok) ("hwnd=$($paint.hwnd) title=$($paint.title) reason=$($paint.reason)"))
  if ($s4Profile -eq 'realistic') {
    $checks += (Add-Check 'paint brush width preset skipped (realistic)' ([bool]$brush.ok) $brush.reason)
  } else {
    $brushDetail = (($brush.results | ForEach-Object { "$($_.shape):$($_.ok):$($_.label)$($_.reason)" }) -join '; ')
    $checks += (Add-Check 'paint brush widths 8px' ([bool]$brush.ok) ("$($brush.reason) $brushDetail"))
  }
  $url = [System.Uri]::new($refPath).AbsoluteUri
  $viewer = Open-TestBrowserWindow -Url $url -TitleNeedle 's4-t11-ref' -StateFile $viewerState
  $checks += (Add-Check 'reference browser window' ([bool]$viewer.ok) ("hwnd=$($viewer.hwnd) title=$($viewer.title) reason=$($viewer.reason)"))

  $state = [ordered]@{
    startedAt = $startedAt.ToString('o')
    ref = $refPath
    canvas = $canvas
    profile = $s4Profile
  }
  [void](Write-TestState (Join-Path $base 'state.json') $state)
  $ok = [bool]$viewer.ok -and [bool]$paint.ok -and [bool]$brush.ok
  $envErr = ''
  if (-not $ok) {
    $envErr = "Paint/browser/brush unavailable: $($viewer.reason) $($paint.reason) $($brush.reason)"
  }
  Out-Finish -Ok $ok -Checks $checks -Kind 'setup' -EnvError $envErr
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'setup'
}
