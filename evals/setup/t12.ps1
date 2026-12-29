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
  $outDir = New-TaskDir 'out'
  $refPath = Join-Path $base 's4-t12-ref.png'
  if (Test-Path $refPath) { Remove-Item $refPath -Force }
  New-PptReferencePng $refPath 'S4-T12' $s4Profile

  $outPptx = Join-Path $outDir 'replica.pptx'
  $seedHash = ''
  if ($s4Profile -ne 'realistic') {
    if (Test-Path $outPptx) { Remove-Item $outPptx -Force }
    $seed = New-S4WidescreenPptxSeed $outPptx
    $checks += (Add-Check '16:9 PowerPoint seed' ([bool]$seed.ok) ("$($seed.reason) slideCount=$($seed.slideCount) size=$($seed.widthIn)x$($seed.heightIn)"))
    if (-not $seed.ok) {
      Out-Finish -Ok $false -Checks $checks -Kind 'setup' -EnvError ("PowerPoint seed unavailable: " + $seed.reason)
    }
    $seedHash = Get-S4Sha256 $outPptx
  } else {
    if (Test-Path $outPptx) { Remove-Item $outPptx -Force }
  }
  $startedAt = (Get-Date).ToUniversalTime()

  $viewerState = Join-Path $base 'viewer.json'
  $pptState = Join-Path $base 'ppt.json'
  $pptExe = Join-Path $env:ProgramFiles 'Microsoft Office\root\Office16\POWERPNT.EXE'
  $ppt = [ordered]@{ ok = $false; hwnd = 0; title = ''; reason = "not found: $pptExe" }
  if (Test-Path $pptExe) {
    if ($s4Profile -eq 'realistic') {
      $ppt = Open-TestAppWindow -Exe $pptExe -Arguments @('/N') -ProcessName 'POWERPNT' -TitleNeedle @() -StateFile $pptState -TimeoutSec 30
    } else {
      $ppt = Open-TestAppWindow -Exe $pptExe -Arguments @($outPptx) -ProcessName 'POWERPNT' -TitleNeedle @('replica') -StateFile $pptState -TimeoutSec 30
    }
    if ($ppt.ok) { Maximize-TestWindow ([int]$ppt.hwnd) }
  }
  $checks += (Add-Check 'PowerPoint test window' ([bool]$ppt.ok) ("hwnd=$($ppt.hwnd) title=$($ppt.title) reason=$($ppt.reason)"))
  $url = [System.Uri]::new($refPath).AbsoluteUri
  $viewer = Open-TestBrowserWindow -Url $url -TitleNeedle 's4-t12-ref' -StateFile $viewerState
  $checks += (Add-Check 'reference browser window' ([bool]$viewer.ok) ("hwnd=$($viewer.hwnd) title=$($viewer.title) reason=$($viewer.reason)"))
  if ($s4Profile -ne 'realistic') {
    $checks += (Add-Check 'seed unchanged before run' ((Get-S4Sha256 $outPptx) -eq $seedHash) $outPptx)
  } else {
    $checks += (Add-Check 'blank PowerPoint presentation (realistic)' (-not (Test-Path $outPptx)) "no prefilled seed at $outPptx")
  }

  [void](Write-TestState (Join-Path $base 'state.json') ([ordered]@{
    startedAt = $startedAt.ToString('o'); ref = $refPath; profile = $s4Profile
    seed = $(if ($s4Profile -eq 'realistic') { '' } else { $outPptx }); seedHash = $seedHash
  }))
  $ok = [bool]$viewer.ok -and [bool]$ppt.ok
  $envErr = ''
  if (-not $ok) { $envErr = "PowerPoint/browser unavailable: $($viewer.reason) $($ppt.reason)" }
  Out-Finish -Ok $ok -Checks $checks -Kind 'setup' -EnvError $envErr
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'setup'
}
