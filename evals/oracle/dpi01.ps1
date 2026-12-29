param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $result = Join-Path $base 'out\result.json'
  if (-not (Test-Path $result)) { Out-Finish -Ok $false -Checks @((Add-Check 'result file' $false $result)) }
  Add-Type -AssemblyName System.Windows.Forms
  $r = Get-Content $result -Raw | ConvertFrom-Json
  $clicks = [int]$r.clicks
  $checks += (Add-Check 'secondary monitor click landed' ($clicks -eq 1) ("clicks=$clicks"))
  $checks += (Add-Check 'result bound to signed runId' ([string]$r.runId -eq [string]$state.runId -and [string]$state.runId -ne '') ("runId=$($state.runId) result=$($r.runId)"))
  $secondary = @([System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary })[0]
  if ($secondary) {
    $sb = $secondary.Bounds
    $cx = [int]$r.clickX; $cy = [int]$r.clickY
    $inSecondary = $cx -ge $sb.X -and $cx -lt ($sb.X + $sb.Width) -and $cy -ge $sb.Y -and $cy -lt ($sb.Y + $sb.Height)
    $winInSecondary = [int]$r.windowX -ge $sb.X -and [int]$r.windowX -lt ($sb.X + $sb.Width) -and [int]$r.windowY -ge $sb.Y -and [int]$r.windowY -lt ($sb.Y + $sb.Height)
    $checks += (Add-Check 'click and fixture window on secondary monitor' ($inSecondary -and $winInSecondary) ("click=$cx,$cy window=$($r.windowX),$($r.windowY) secondary=$($sb.X),$($sb.Y),$($sb.Width)x$($sb.Height)"))
    $checks += (Add-Check 'fixture result written after setup' ((Get-Item $result).LastWriteTimeUtc -ge [datetime]::Parse([string]$state.startedAt).ToUniversalTime()) 'mtime')
  } else {
    $checks += (Add-Check 'secondary monitor still present' $false 'no secondary screen at oracle time')
  }
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
