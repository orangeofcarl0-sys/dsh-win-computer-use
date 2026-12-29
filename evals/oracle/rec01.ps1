param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $final = Join-Path $base 'final.txt'
  if (-not (Test-Path $final)) { Out-Finish -Ok $false -Checks @((Add-Check 'final file exists' $false $final)) }
  $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
  $checks += (Add-Check 'final written after setup' ((Get-Item $final).LastWriteTimeUtc -ge $started) ("mtime=$((Get-Item $final).LastWriteTimeUtc.ToString('o'))"))
  $text = [IO.File]::ReadAllText($final)
  $norm = ($text -replace "`r`n", "`n").Trim()
  $exact = (($norm -replace "`r`n", "`n") -replace "[ `t]+`n", "`n")
  $checks += (Add-Check 'final text exact (draft + recovered lines)' ($exact -ceq "S4 REC01 DRAFT`nS4 REC01 RECOVERED") ("norm=[$norm]"))
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
