param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $result = Join-Path $base 'out\result.json'
  if (-not (Test-Path $result)) { Out-Finish -Ok $false -Checks @((Add-Check 'result file' $false $result)) }
  $r = Get-Content $result -Raw | ConvertFrom-Json
  $checks += (Add-Check 'variant matches runner' ([int]$state.variant -eq (Get-S4VariantNumber)) ("state=$($state.variant) runner=$(Get-S4VariantNumber)"))
  $v = Get-S4VariantData -TaskId $TaskId
  $expected = [string]$v.text
  $runId = [string]$state.runId
  $checks += (Add-Check 'signed runId present' ($runId -ne '') ("runId=$runId"))
  $checks += (Add-Check 'result bound to this runId' ([string]$r.runId -eq $runId) ("resultRunId=$($r.runId)"))
  $checks += (Add-Check 'fixture result written after setup' ((Get-Item $result).LastWriteTimeUtc -ge [datetime]::Parse([string]$state.startedAt).ToUniversalTime()) 'mtime')
  $fixtureState = Read-TestState (Join-Path $base 'app.json')
  $fixtureAlive = $fixtureState -and (Test-WindowAlive ([int]$fixtureState.hwnd)) -and ((Get-WindowPid ([int]$fixtureState.hwnd)) -eq [int]$fixtureState.pid) -and (Test-ProcessIdentity ([int]$fixtureState.pid) ([string]$fixtureState.processStart))
  $checks += (Add-Check 'fixture process/window identity alive' $fixtureAlive ("hwnd=$($fixtureState.hwnd) pid=$($fixtureState.pid)"))
  $checks += (Add-Check 'submitted by keyboard' ($r.submitted -eq $true) ("submitted=$($r.submitted)"))
  $checks += (Add-Check 'text exact (variant truth)' ([string]$r.text -ceq $expected) ("text=[$($r.text)] expected=[$expected]"))
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
