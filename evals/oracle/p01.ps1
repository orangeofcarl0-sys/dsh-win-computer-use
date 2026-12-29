param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $resultFile = Join-Path $base 'out\result.json'
  if (-not (Test-Path $resultFile)) {
    $checks += (Add-Check 'result file exists' $false $resultFile)
    Out-Finish -Ok $false -Checks $checks
  }
  $checks += (Add-Check 'result file exists' $true $resultFile)
  $r = Get-Content $resultFile -Raw | ConvertFrom-Json
  $hit = ($r.hit -eq $true)
  $cell = [string]$r.cell
  $target = [string]$r.target
  $checks += (Add-Check 'target cell is C2' ($target -ceq 'C2') ("target=$target"))
  $checks += (Add-Check 'clicked cell is C2' ($cell -ceq 'C2') ("cell=$cell"))
  $checks += (Add-Check 'hit is true' $hit ("hit=$hit"))
  $runId = [string]$state.runId
  $checks += (Add-Check 'signed runId present' ($runId -ne '' -and [string]$r.runId -eq $runId) ("runId=$runId resultRunId=$($r.runId)"))
  $events = @(Read-S4ServerLog ([string]$state.serverLog))
  $posts = @($events | Where-Object { $_.method -eq 'POST' -and $_.path -eq '/hit' })
  $postsOk = $posts.Count -eq 1 -and [int]$posts[0].status -eq 200 -and $posts[0].good -eq $true -and [string]$posts[0].runId -eq $runId
  $checks += (Add-Check 'server log exactly one correct first attempt with runId' $postsOk ("attempts=$($posts.Count)"))
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
