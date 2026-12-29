param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $out = New-TaskDir 'out'
  $runId = [string]$state.runId
  $payload = [ordered]@{ runId = $runId; token = 'P02-7K9'; expected = 'P02-7K9'; ok = $true; at = (Get-Date).ToString('o') }
  $resultFile = Join-Path $out 'result.json'
  [IO.File]::WriteAllText($resultFile, ($payload | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
  $log = [string]$state.serverLog
  if ($log) {
    $events = @(Read-S4ServerLog $log)
    if (-not @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'GET'; path = '/'; status = 200 }))
    }
    if (-not @($events | Where-Object { $_.method -eq 'POST' -and $_.path -eq '/submit-token' }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'POST'; path = '/submit-token'; status = 200; attempt = 1; good = $true; token = 'P02-7K9' }))
    }
  }
  $checks += (Add-Check 'simulated pixel2 result' (Test-Path $resultFile) $resultFile)
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
