param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $state = Read-TestState (Join-Path (Get-TaskDir) 'test-notepad.json')
  if (-not $state -or -not $state.hwnd) {
    $checks += (Add-Check 'task-owned window state' $false 'test-notepad.json missing or has no hwnd')
    Out-Finish -Ok $false -Checks $checks
  }
  $hwnd = [int]$state.hwnd
  $alive = Test-WindowAlive $hwnd
  $checks += (Add-Check 'task-owned window exists' $alive ("hwnd=$hwnd"))
  if (-not $alive) {
    Out-Finish -Ok $false -Checks $checks
  }
  $w = Find-WindowByHwnd $hwnd
  $titleOk = [bool]$w
  $checks += (Add-Check 'window title' $titleOk $(if ($w) { [string]$w.title } else { '' }))
  $wpid = 0
  try { [void][S4W32]::GetWindowThreadProcessId([IntPtr]$hwnd, [ref]$wpid) } catch {}
  $identityOk = ($hwnd -ne 0) -and ([int]$wpid -eq [int]$state.pid) -and (Test-ProcessIdentity ([int]$state.pid) ([string]$state.processStart))
  $checks += (Add-Check 'window belongs to recorded pid/process' $identityOk ("hwndPid=$wpid pid=$($state.pid)"))
  $p = Get-Placement $hwnd
  $initialOk = ([int]$state.initialShowCmd -ne 3)
  $checks += (Add-Check 'initial placement was not maximized' $initialOk ('initialShowCmd=' + $state.initialShowCmd))
  $maxed = ($p.showCmd -eq 3)
  $checks += (Add-Check 'placement == SW_SHOWMAXIMIZED' $maxed ('showCmd=' + $p.showCmd))
  $ok = $titleOk -and $identityOk -and $initialOk -and $maxed
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
