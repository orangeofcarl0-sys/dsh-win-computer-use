param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $result = Join-Path $base 'out\result.json'
  if (-not (Test-Path $result)) { Out-Finish -Ok $false -Checks @((Add-Check 'form result exists' $false $result)) }
  $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
  $checks += (Add-Check 'result written after setup' ((Get-Item $result).LastWriteTimeUtc -ge $started) ("mtime=$((Get-Item $result).LastWriteTimeUtc.ToString('o')) started=$($started.ToString('o'))"))
  $r = Get-Content $result -Raw | ConvertFrom-Json
  $runId = [string]$state.runId
  $checks += (Add-Check 'signed runId present' ($runId -ne '') ("runId=$runId"))
  $checks += (Add-Check 'result carries this runId' ([string]$r.runId -eq $runId) ("resultRunId=$($r.runId)"))
  $checks += (Add-Check 'name exact' ([string]$r.name -ceq 'S4 B01') ("name=[$($r.name)]"))
  $checks += (Add-Check 'notes exact' ([string]$r.notes -ceq 'TAB B') ("notes=[$($r.notes)]"))
  $events = @(Read-S4ServerLog ([string]$state.serverLog))
  $getRoot = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/' -and [int]$_.status -eq 200 -and [string]$_.runId -eq $runId })
  $getA = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/tabs/a' -and [int]$_.status -eq 200 -and [string]$_.runId -eq $runId })
  $getB = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/tabs/b' -and [int]$_.status -eq 200 -and [string]$_.runId -eq $runId })
  $posts = @($events | Where-Object { $_.method -eq 'POST' -and $_.path -eq '/submit' })
  $goodPosts = @($posts | Where-Object { [int]$_.status -eq 200 -and [string]$_.runId -eq $runId -and [string]$_.name -eq 'S4 B01' -and [string]$_.notes -eq 'TAB B' })
  $logCond = ($getRoot.Count -ge 1 -and $getA.Count -ge 1 -and $getB.Count -ge 1 -and $goodPosts.Count -eq 1)
  $logDetail = "root=$($getRoot.Count) a=$($getA.Count) b=$($getB.Count) posts=$($posts.Count) good=$($goodPosts.Count)"
  $checks += (Add-Check 'server log: GET /, /tabs/a, /tabs/b before POST /submit' $logCond $logDetail)
  $iA = -1
  $iB = -1
  $iP = -1
  if ($getA.Count -gt 0) { $iA = [array]::IndexOf($events, $getA[0]) }
  if ($getB.Count -gt 0) { $iB = [array]::IndexOf($events, $getB[0]) }
  if ($goodPosts.Count -gt 0) { $iP = [array]::IndexOf($events, $goodPosts[0]) }
  $checks += (Add-Check 'tabs opened before submit' ($iA -ge 0 -and $iB -ge 0 -and $iP -gt $iA -and $iP -gt $iB) ("iA=$iA iB=$iB iP=$iP"))
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
