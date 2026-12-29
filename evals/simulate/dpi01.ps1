param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  Add-Type -AssemblyName System.Windows.Forms
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks $checks -EnvError 'state file missing' -Kind 'simulate' }
  $secondary = @([System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary })[0]
  if (-not $secondary) { Out-Finish -Ok $false -Checks $checks -EnvError 'secondary monitor unavailable' -Kind 'simulate' }
  $sx = [int]$secondary.Bounds.X; $sy = [int]$secondary.Bounds.Y; $sw = [int]$secondary.Bounds.Width; $sh = [int]$secondary.Bounds.Height
  $out = New-TaskDir 'out'
  $result = Join-Path $out 'result.json'
  $payload = [ordered]@{ mode = 'click'; clicks = 1; pwdLength = 0; normalText = ''; runId = [string]$state.runId; windowX = ($sx + 260); windowY = ($sy + 220); windowWidth = 460; windowHeight = 240; clickX = ($sx + 400); clickY = ($sy + 300); at = (Get-Date).ToString('o') }
  [IO.File]::WriteAllText($result, ($payload | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
  $checks += (Add-Check 'simulated secondary click' (Test-Path $result) $result)
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
