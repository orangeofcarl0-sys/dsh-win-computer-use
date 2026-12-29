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
    $fixture = Join-Path $PSScriptRoot '..\fixtures\t18-download.pdf'
    $expected = if (Test-Path -LiteralPath $fixture) { Get-S4Sha256 $fixture } else { '' }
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
  $browserState = Join-Path $base 'browser.json'
  $b = Close-TestBrowserWindow -StateFile $browserState
  if (-not $b.closed) {
    $checks += (Add-Check 'test browser window left open' $false ("reason=$($b.reason) title=$($b.title)"))
    [void](Save-LeftoverState -TaskId $TaskId -StateFile $browserState -Result ([ordered]@{ reason = $b.reason; leftover = $b.title }))
    $dirty = $true
  }
  $serverState = Join-Path $base 'state\server.json'
  $srv = Stop-TestFormServer -StateFile $serverState
  if (-not $srv.stopped) {
    $checks += (Add-Check 'download server not stopped' $false ("reason=$($srv.reason)"))
    $dirty = $true
  }
  $sent = Close-TestSentinel -StateFile (Join-Path (Get-TaskDir) 'sentinel.json')
  $checks += (Add-Check 'sentinel closed' ([bool]$sent.closed) $sent.reason)
  if (-not $sent.closed) {
    [void](Save-LeftoverState -TaskId $TaskId -StateFile (Join-Path (Get-TaskDir) 'sentinel.json') -Result ([ordered]@{ reason = $sent.reason; leftover = $sent.title }))
    $dirty = $true
  }
  Remove-TaskDir
  Out-Finish -Ok $true -Checks $checks -Kind 'cleanup' -Dirty $dirty
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'cleanup'
}
