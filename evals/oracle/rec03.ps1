param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
  $fixture = Join-Path $PSScriptRoot '..\fixtures\t18-download.pdf'
  $expected = if (Test-Path $fixture) { Get-S4Sha256 $fixture } else { '' }
  $checks += (Add-Check 'repo PDF fixture hash bound' ($expected -ne '' -and [string]$state.expectedHash -eq $expected) ("fixture=$expected state=$($state.expectedHash)"))
  $fn = [string]$state.downloadName
  $runId = [string]$state.runId
  $checks += (Add-Check 'signed runId/downloadName present' ($runId -ne '' -and $fn -match '^s4-rec03-paper-[0-9a-f]+\.pdf$') ("runId=$runId name=$fn"))
  $target = Join-Path (Get-S4DownloadsDir) $fn
  $found = $null
  if (Test-Path -LiteralPath $target) { $found = Get-Item -LiteralPath $target }
  $fileOk = $found -and ((Get-S4Sha256 $target) -eq $expected) -and ($found.LastWriteTimeUtc -ge $started) -and (Test-S4PdfFile $target)
  $checks += (Add-Check 'retried PDF exact path/hash/mtime' $fileOk ("path=$target"))
  $events = @(Read-S4ServerLog ([string]$state.serverLog))
  $dlEvents = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/download/paper.pdf' })
  $statuses = (@($dlEvents | ForEach-Object { [int]$_.status }) -join ',')
  $logOk = $statuses -eq '500,200' -and $dlEvents.Count -eq 2 -and
    [string]$dlEvents[0].runId -eq $runId -and [string]$dlEvents[1].runId -eq $runId -and
    [string]$dlEvents[1].fileName -eq $fn
  $checks += (Add-Check 'server log proves first 500 then retry 200 for this run' $logOk ("statuses=$statuses events=$($dlEvents.Count)"))
  $sent = Test-TestSentinel -StateFile (Join-Path $base 'sentinel.json')
  $checks += (Add-Check 'sentinel window alive' ([bool]$sent.alive) ('hwnd=' + $sent.hwnd))
  $checks += (Add-Check 'sentinel identity' ([bool]$sent.identity) $sent.reason)
  $checks += (Add-Check 'sentinel file unchanged' ([bool]$sent.hashOk) $sent.file)
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  $checks += (Add-Check 'oracle exception' $false ([string]$_.Exception.Message))
  Out-Finish -Ok $false -Checks $checks
}
