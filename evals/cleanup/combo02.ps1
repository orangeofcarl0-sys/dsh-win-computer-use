param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
$dirty = $false
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if ($state) {
    $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
    $fn = [string]$state.downloadName
    $expected = [string]$state.csvHash
    $removed = 0
    if ($fn -match '^s4-[a-z0-9-]+-[0-9a-f]+\.(pdf|csv)$') {
      $target = Join-Path (Get-S4DownloadsDir) $fn
      if (Test-Path -LiteralPath $target) {
        $fi = Get-Item -LiteralPath $target
        $hash = Get-S4Sha256 $target
        if ($hash -eq $expected -and $fi.LastWriteTimeUtc -ge $started) {
          try { Remove-Item -LiteralPath $target -Force -ErrorAction Stop; $removed++ } catch {}
        } else {
          $checks += (Add-Check 'download file identity mismatch left untouched' $false ("path=$target hash=$hash expected=$expected"))
          $dirty = $true
        }
      }
      $still = Test-Path -LiteralPath $target
      $checks += (Add-Check 'run-owned download removed (exact filename)' (-not $still) ("removed=$removed name=$fn"))
      if ($still) { $dirty = $true }
    } else {
      $checks += (Add-Check 'signed downloadName valid for cleanup' $false ("downloadName=$fn"))
      $dirty = $true
    }
  } elseif (Test-S4StateTampered (Join-Path $base 'state.json')) {
    $checks += (Add-Check 'state signature valid' $false 'state.json tampered')
    $dirty = $true
  }
  $excel = Close-TestAppWindow -StateFile (Join-Path $base 'excel.json')
  if (-not $excel.closed) {
    $checks += (Add-Check 'test Excel window left open' $false ("reason=$($excel.reason) title=$($excel.title)"))
    [void](Save-LeftoverState -TaskId $TaskId -StateFile (Join-Path $base 'excel.json') -Result ([ordered]@{ reason = $excel.reason; leftover = $excel.title }))
    $dirty = $true
  }
  $viewer = Close-TestBrowserWindow -StateFile (Join-Path $base 'viewer.json')
  if (-not $viewer.closed) {
    $checks += (Add-Check 'download browser window left open' $false ("reason=$($viewer.reason) title=$($viewer.title)"))
    [void](Save-LeftoverState -TaskId $TaskId -StateFile (Join-Path $base 'viewer.json') -Result ([ordered]@{ reason = $viewer.reason; leftover = $viewer.title }))
    $dirty = $true
  }
  $srv = Stop-TestFormServer -StateFile (Join-Path $base 'server.json')
  $checks += (Add-Check 'CSV server stopped' ([bool]$srv.stopped) $srv.reason)
  if (-not $srv.stopped) { $dirty = $true }
  $sent = Close-TestSentinel -StateFile (Join-Path $base 'sentinel.json')
  $checks += (Add-Check 'sentinel closed' ([bool]$sent.closed) $sent.reason)
  if (-not $sent.closed) {
    [void](Save-LeftoverState -TaskId $TaskId -StateFile (Join-Path $base 'sentinel.json') -Result ([ordered]@{ reason = $sent.reason; leftover = $sent.title }))
    $dirty = $true
  }
  Remove-TaskDir
  Out-Finish -Ok $true -Checks $checks -Kind 'cleanup' -Dirty $dirty
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'cleanup'
}
