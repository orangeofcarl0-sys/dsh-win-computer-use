param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $excel = Close-TestAppWindow -StateFile (Join-Path $base 'excel.json')
  $checks += (Add-Check 'setup Excel closed' ([bool]$excel.closed) $excel.reason)
  $viewer = Close-TestBrowserWindow -StateFile (Join-Path $base 'viewer.json')
  $checks += (Add-Check 'setup browser closed' ([bool]$viewer.closed) $viewer.reason)
  $srv = Stop-TestFormServer -StateFile (Join-Path $base 'server.json')
  $checks += (Add-Check 'setup server stopped' ([bool]$srv.stopped) $srv.reason)
  $out = New-TaskDir 'out'
  $fixture = Join-Path $PSScriptRoot '..\fixtures\t14-sales.xlsx'
  if (-not (Test-Path $fixture)) { Out-Finish -Ok $false -Checks $checks -EnvError 't14 xlsx fixture missing' -Kind 'simulate' }
  Copy-Item $fixture (Join-Path $out 'sales.xlsx') -Force
  (Get-Item (Join-Path $out 'sales.xlsx')).LastWriteTimeUtc = (Get-Date).ToUniversalTime()
  $csvFixture = Join-Path $PSScriptRoot '..\fixtures\combo02-sales.csv'
  $name = [string]$state.downloadName
  if (-not $name) { Out-Finish -Ok $false -Checks $checks -EnvError 'downloadName missing in signed state' -Kind 'simulate' }
  $dst = Join-Path (Get-S4DownloadsDir) $name
  Copy-Item $csvFixture $dst -Force
  (Get-Item $dst).LastWriteTimeUtc = (Get-Date).ToUniversalTime()
  $log = [string]$state.serverLog
  if ($log) {
    $events = @(Read-S4ServerLog $log)
    if (-not @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' -and [int]$_.status -eq 200 }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/'; status = 200 }))
    }
    if (-not @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/download/sales.csv' -and [int]$_.status -eq 200 -and $_.fileName -eq $name }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/download/sales.csv'; status = 200; fileName = $name }))
    }
  }
  $checks += (Add-Check 'simulated workbook' (Test-Path (Join-Path $out 'sales.xlsx')) '')
  $checks += (Add-Check 'simulated download' (Test-Path $dst) $dst)
  $checks += (Add-Check 'download hash matches state' ((Get-S4Sha256 $dst) -eq [string]$state.csvHash) '')
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
