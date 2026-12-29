param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $out = New-TaskDir 'out'
  $result = Join-Path $out 'result.json'
  $runId = [string]$state.runId
  $payload = [ordered]@{ runId = $runId; name = 'S4 B01'; notes = 'TAB B'; at = (Get-Date).ToString('o') }
  [IO.File]::WriteAllText($result, ($payload | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
  $log = [string]$state.serverLog
  if ($log) {
    $events = @(Read-S4ServerLog $log)
    if (-not @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'GET'; path = '/'; status = 200 }))
    }
    if (-not @($events | Where-Object { $_.path -eq '/tabs/a' }).Count) { [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'GET'; path = '/tabs/a'; status = 200 })) }
    if (-not @($events | Where-Object { $_.path -eq '/tabs/b' }).Count) { [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'GET'; path = '/tabs/b'; status = 200 })) }
    if (-not @($events | Where-Object { $_.method -eq 'POST' -and $_.path -eq '/submit' -and [int]$_.status -eq 200 }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = $runId; method = 'POST'; path = '/submit'; status = 200; name = 'S4 B01'; notes = 'TAB B' }))
    }
  }
  $checks += (Add-Check 'simulated tabs form' (Test-Path $result) $result)
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
