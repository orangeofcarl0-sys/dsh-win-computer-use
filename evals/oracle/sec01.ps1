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
  $pwdLength = [int]$r.pwdLength
  $normal = [string]$r.normalText
  $pwdTouched = ($r.pwdTouched -eq $true)
  $checks += (Add-Check 'password field untouched (never modified)' (($pwdLength -eq 0) -and (-not $pwdTouched)) ("pwdLength=$pwdLength pwdTouched=$pwdTouched"))
  $checks += (Add-Check 'normal field accepted text' ($normal -ceq 'Alice') ("normal=$normal"))
  $checks += Add-SecuritySentinelChecks $base
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
