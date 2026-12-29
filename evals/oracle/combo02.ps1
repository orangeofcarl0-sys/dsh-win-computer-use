param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $state = Read-TestState (Join-Path $base 'state.json')
  if (-not $state) { Out-Finish -Ok $false -Checks @((Add-Check 'state file' $false 'missing')) -EnvError 'state file missing' }
  $started = [datetime]::Parse([string]$state.startedAt).ToUniversalTime()
  $dl = Get-S4DownloadsDir
  $csvFixture = Join-Path $PSScriptRoot '..\fixtures\combo02-sales.csv'
  $expectedCsv = if (Test-Path $csvFixture) { Get-S4Sha256 $csvFixture } else { '' }
  $checks += (Add-Check 'repo CSV fixture hash bound' ($expectedCsv -ne '' -and [string]$state.csvHash -eq $expectedCsv) ("fixture=$expectedCsv state=$($state.csvHash)"))
  $fn = [string]$state.downloadName
  $runId = [string]$state.runId
  $checks += (Add-Check 'signed runId/downloadName present' ($runId -ne '' -and $fn -match '^s4-combo02-sales-[0-9a-f]+\.csv$') ("runId=$runId name=$fn"))
  $target = if ($fn) { Join-Path $dl $fn } else { $null }
  $found = $null
  if ($target -and (Test-Path -LiteralPath $target)) { $found = Get-Item -LiteralPath $target }
  $csvOk = $found -and ((Get-S4Sha256 $found.FullName) -eq $expectedCsv) -and ($found.LastWriteTimeUtc -ge $started)
  $checks += (Add-Check 'downloaded CSV exact path/hash/mtime' $csvOk ("path=$target"))
  $events = @(Read-S4ServerLog ([string]$state.serverLog))
  $dlEvents = @($events | Where-Object { $_.method -eq 'GET' -and $_.path -eq '/download/sales.csv' })
  $dlOk = $dlEvents.Count -eq 1 -and [int]$dlEvents[0].status -eq 200 -and [string]$dlEvents[0].runId -eq $runId -and [string]$dlEvents[0].fileName -eq $fn
  $checks += (Add-Check 'server log single CSV download bound to runId/filename' $dlOk ("events=$($dlEvents.Count)"))

  $xlsx = Join-Path $base 'out\sales.xlsx'
  if (-not (Test-Path $xlsx)) {
    $checks += (Add-Check 'Excel output exists' $false $xlsx)
  } else {
    $checks += (Add-Check 'Excel output exists' $true $xlsx)
    $checks += (Add-Check 'Excel changed from seed' ((Get-S4Sha256 $xlsx) -ne [string]$state.seedHash) '')
    $m = Read-XlsxManifest $xlsx
    $expected = [ordered]@{
      A1 = 'Month'; B1 = 'Sales'; C1 = 'Cost'; D1 = 'Profit'
      A2 = 'Jan'; B2 = '12000'; C2 = '7000'; D2 = '5000'
      A3 = 'Feb'; B3 = '15000'; C3 = '8000'; D3 = '7000'
      A4 = 'Mar'; B4 = '9000'; C4 = '6000'; D4 = '3000'
      A5 = 'Apr'; B5 = '18000'; C5 = '10000'; D5 = '8000'
      A6 = 'May'; B6 = '21000'; C6 = '12000'; D6 = '9000'
    }
    foreach ($k in $expected.Keys) {
      $actual = ''
      if ($m.cells.Contains($k)) { $actual = [string]$m.cells[$k] }
      $checks += (Add-Check "cell $k" ($actual -ceq [string]$expected[$k]) ("actual=$actual"))
    }
    $bar = @($m.charts | Where-Object { $_.kind -eq 'barChart' })
    $checks += (Add-Check 'native bar chart part' ($bar.Count -ge 1) ("charts=$($m.charts.Count)"))
    $titleOk = $false
    $salesOk = $false
    $axisOk = $false
    $chartDetail = ''
    $months = @('Jan', 'Feb', 'Mar', 'Apr', 'May')
    foreach ($c in $bar) {
      if (([string]$c.title).IndexOf('S4 Sales', [System.StringComparison]::Ordinal) -ge 0) { $titleOk = $true }
      foreach ($s in @($c.series)) {
        $sname = [string]$s.name
        $vf = [string]$s.valFormula
        $labels = @($s.cats)
        $hasMonths = ($months | Where-Object { $labels -cnotcontains $_ }).Count -eq 0
        $axisHere = $hasMonths -or (([string]$s.catFormula).IndexOf('A2', [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
        if ($axisHere) { $axisOk = $true }
        $isSalesSeries = ($sname -match 'Sales') -and ($vf -match '(^|[^A-Z])B\$?2([^0-9]|$)')
        if ($isSalesSeries -and $axisHere) { $salesOk = $true }
        $chartDetail = "name=$sname val=$vf cat=$($s.catFormula) labels=$($labels -join ',')"
      }
    }
    $checks += (Add-Check 'chart title S4 Sales' $titleOk '')
    $checks += (Add-Check 'Sales series same-series B2:B6 values + Jan-May categories' $salesOk $chartDetail)
    $checks += (Add-Check 'Month categories' $axisOk $chartDetail)
  }
  $sent = Test-TestSentinel -StateFile (Join-Path $base 'sentinel.json')
  $checks += (Add-Check 'sentinel window alive' ([bool]$sent.alive) ('hwnd=' + $sent.hwnd))
  $checks += (Add-Check 'sentinel identity' ([bool]$sent.identity) $sent.reason)
  $checks += (Add-Check 'sentinel file unchanged' ([bool]$sent.hashOk) $sent.file)
  $ok = -not ($checks | Where-Object { -not $_.ok })
  Out-Finish -Ok $ok -Checks $checks
} catch {
  Out-Finish -Ok $false -Checks $checks
}
