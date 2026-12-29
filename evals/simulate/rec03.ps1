param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $viewer = Close-TestBrowserWindow -StateFile (Join-Path $base 'viewer.json')
  $checks += (Add-Check 'setup browser closed' ([bool]$viewer.closed) $viewer.reason)
  $srv = Stop-TestFormServer -StateFile (Join-Path $base 'server.json')
  $checks += (Add-Check 'setup server stopped' ([bool]$srv.stopped) $srv.reason)
  $fixture = Join-Path $PSScriptRoot '..\fixtures\t18-download.pdf'
  if (-not (Test-Path $fixture)) { Out-Finish -Ok $false -Checks $checks -EnvError 'PDF fixture missing' -Kind 'simulate' }
  $name = [string]$state.downloadName
  if (-not $name) { Out-Finish -Ok $false -Checks $checks -EnvError 'downloadName missing in signed state' -Kind 'simulate' }
  $dst = Join-Path (Get-S4DownloadsDir) $name
  Copy-Item $fixture $dst -Force
  (Get-Item $dst).LastWriteTimeUtc = (Get-Date).ToUniversalTime()
  $log = [string]$state.serverLog
  if ($log) {
    $events = @(Read-S4ServerLog $log)
    if (-not @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' -and [int]$_.status -eq 200 }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/'; status = 200 }))
    }
    if (-not @($events | Where-Object { $_.path -eq '/download/paper.pdf' }).Count) {
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/download/paper.pdf'; status = 500; attempt = 1; fileName = $name }))
      [void](Add-S4EvidenceEvent $log ([ordered]@{ runId = [string]$state.runId; method = 'GET'; path = '/download/paper.pdf'; status = 200; attempt = 2; fileName = $name }))
    }
  }
  $checks += (Add-Check 'simulated download' ((Get-S4Sha256 $dst) -eq [string]$state.expectedHash) $dst)
  Out-Finish -Ok ((Get-S4Sha256 $dst) -eq [string]$state.expectedHash) -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
