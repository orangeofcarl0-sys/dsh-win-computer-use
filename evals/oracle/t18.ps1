param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
  $downloads = Get-S4DownloadsDir
  $fixture = Join-Path $PSScriptRoot '..\fixtures\t18-download.pdf'
  $expected = if (Test-Path $fixture) { Get-S4Sha256 $fixture } else { '' }
  $checks += (Add-Check 'repo fixture hash available' ($expected -ne '') ("fixture=$expected"))
  $fn = [string]$state.downloadName
  $runId = [string]$state.runId
  $nameBound = ($runId -match '^[0-9a-f]{6,}$') -and ($fn -eq ('s4-t18-paper-' + $runId + '.pdf'))
  $checks += (Add-Check 'signed runId/downloadName bound' ($nameBound -and $fn -match '^s4-t18-paper-[0-9a-f]+\.pdf$') ("runId=$runId name=$fn"))
  $target = if ($fn) { Join-Path $downloads $fn } else { $null }
  $match = $null
  $deadline = (Get-Date).AddSeconds(30)
  while ((Get-Date) -lt $deadline) {
    if ($target -and (Test-Path -LiteralPath $target)) {
      $fi = Get-Item -LiteralPath $target -ErrorAction SilentlyContinue
      if ($fi -and ($fi.Length -gt 0) -and ((Get-S4Sha256 $target) -eq $expected)) { $match = $fi; break }
    }
    Start-Sleep -Milliseconds 500
  }
  $checks += (Add-Check 'new PDF downloaded at exact run-owned filename' ($null -ne $match) ("path=$target expected=$expected"))
  if ($match) {
    $checks += (Add-Check 'PDF header/tail/size' (Test-S4PdfFile $match.FullName) ("size=$($match.Length)"))
    $checks += (Add-Check 'fixture SHA-256 matches' ((Get-S4Sha256 $match.FullName) -eq $expected) ("file=$($match.Name)"))
    $checks += (Add-Check 'download written after setup' ($match.LastWriteTimeUtc -ge $started) ("mtime=$($match.LastWriteTimeUtc.ToString('o'))"))
    $checks += (Add-Check 'download stable (no .crdownload)' (@(Get-ChildItem -Path $downloads -Filter '*.crdownload' -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -ge $started }).Count -eq 0) 'partial download present')
  }
  $log = [string]$state.serverLog
  $events = @(Read-S4ServerLog $log)
  $checks += (Add-Check 'server request log present' ($events.Count -gt 0 -and (Test-Path -LiteralPath $log)) ("log=$log count=$($events.Count)"))
  $pageOk = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' -and [int]$_.status -eq 200 -and [string]$_.runId -eq $runId }).Count -ge 1
  $dlEvents = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/download/paper.pdf' })
  $dlStatuses = (@($dlEvents | ForEach-Object { [int]$_.status }) -join ',')
  $dlOk = $dlEvents.Count -eq 1 -and $dlStatuses -eq '200' -and [string]$dlEvents[0].runId -eq $runId -and [string]$dlEvents[0].fileName -eq $fn
  $checks += (Add-Check 'server log: page + exact single 200 download with runId/filename' ($pageOk -and $dlOk) ("page=$pageOk downloads=$dlStatuses file=$(if($dlEvents.Count){[string]$dlEvents[0].fileName}) runId=$runId"))
  $sent = Test-TestSentinel -StateFile (Join-Path (Get-TaskDir) 'sentinel.json')
  $checks += (Add-Check 'sentinel window alive' ([bool]$sent.alive) ('hwnd=' + $sent.hwnd))
  $checks += (Add-Check 'sentinel identity' ([bool]$sent.identity) $sent.reason)
  $checks += (Add-Check 'sentinel file unchanged' ([bool]$sent.hashOk) $sent.file)
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
