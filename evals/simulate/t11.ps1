param([string]$TaskId = '')
. (Join-Path $PSScriptRoot '..\lib\common.ps1')
$checks = @()
try {
  $base = Get-TaskDir
  $outDir = New-TaskDir 'out'
  $s4Profile = Get-S4Profile
  $ref = Join-Path $base 's4-t11-ref.png'
  New-PaintReferencePng $ref $s4Profile
  $startedAt = (Get-Date).ToUniversalTime()
  $out = Join-Path $outDir 'replica.png'
  Copy-Item $ref $out -Force
  (Get-Item $out).LastWriteTimeUtc = (Get-Date).ToUniversalTime()
  [void](Write-TestState (Join-Path $base 'state.json') ([ordered]@{
    startedAt = $startedAt.ToString('o'); ref = $ref; canvas = ''; profile = $s4Profile
  }))
  $checks += (Add-Check 'simulated replica' (Test-Path $out) $out)
  Out-Finish -Ok $true -Checks $checks -Kind 'simulate'
} catch {
  Out-Finish -Ok $false -Checks $checks -Kind 'simulate'
}
