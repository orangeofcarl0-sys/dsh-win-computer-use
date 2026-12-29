param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $fixture = Join-Path $PSScriptRoot '..\fixtures\t18-download.pdf'
  if (-not (Test-Path $fixture)) { Out-Finish -Ok $false -Checks $checks -EnvError 't18 fixture missing' -Kind 'simulate' }
  $downloads = Get-S4DownloadsDir
  if (-not (Test-Path $downloads)) { New-Item -ItemType Directory -Path $downloads -Force | Out-Null }
  $name = [string]$state.downloadName
  if (-not $name) { Out-Finish -Ok $false -Checks $checks -EnvError 'downloadName missing in signed state' -Kind 'simulate' }
  $target = Join-Path $downloads $name
  Copy-Item $fixture $target -Force
  (Get-Item $target).LastWriteTimeUtc = (Get-Date).ToUniversalTime()
  $hash = Get-S4Sha256 $target
  $log = [string]$state.serverLog
  if ($log) {
    if (-not @(Read-S4ServerLog $log | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' -and [int]$_.status -eq 200 }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/'; status = 200 }))
    }
    if (-not @(Read-S4ServerLog $log | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/download/paper.pdf' -and [int]$_.status -eq 200 -and $_.fileName -eq $name }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/download/paper.pdf'; status = 200; attempt = 1; fileName = $name }))
    }
  }
  $newState = [ordered]@{}
  foreach ($p in $state.PSObject.Properties) { $newState[$p.Name] = $p.Value }
  $newState['expectedHash'] = $hash
  $newState['expectedSize'] = (Get-Item $fixture).Length
  [void](Write-TestState (Join-Path $base 'state.json') $newState)
  $checks += (Add-Check 'simulated local download' (Test-Path $target) $target)
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
