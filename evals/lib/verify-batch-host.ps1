# verify-batch-host.ps1 — run several eval step scripts in ONE PowerShell process.
# Child scripts are invoked with & and exit with 0/1/2; PowerShell only exits the
# child script and sets $LASTEXITCODE (verified), so the host can sequence steps
# while preserving each step's own JSON receipt and exit code.
# Output protocol (all on stdout via Console.Out, ordered):
#   __STEP_BEGIN__<name>
#   <child stdout lines (JSON receipt)>
#   __STEP_END__<name>|<code>|<ms>
#   __BATCH_ENV_STOP__<name>  (when stopOnEnv and code==2)
#   __BATCH_DONE__
# Node runner allocates per-step stdout from between markers and writes logs/parses JSON.
param(
  [Parameter(Mandatory = $true)][string]$TaskId,
  [Parameter(Mandatory = $true)][string]$ManifestPath
)
$ErrorActionPreference = 'Continue'
$evalsRoot = Split-Path $PSScriptRoot -Parent
try {
  $manifest = Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
  [Console]::Error.WriteLine("verify-batch-host: manifest read failed: " + $_.Exception.Message)
  [Console]::Out.WriteLine('__BATCH_DONE__')
  exit 0
}
foreach ($step in @($manifest.steps)) {
  $name = [string]$step.name
  $kind = [string]$step.kind
  $script = Join-Path $evalsRoot (Join-Path $kind ($TaskId + '.ps1'))
  [Console]::Out.WriteLine('__STEP_BEGIN__' + $name)
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  if (-not (Test-Path -LiteralPath $script)) {
    $sw.Stop()
    [Console]::Out.WriteLine('__STEP_END__' + $name + '|126|' + [int]$sw.ElapsedMilliseconds)
    continue
  }
  $global:LASTEXITCODE = 0
  try {
    & $script $TaskId
  } catch {
    [Console]::Error.WriteLine("verify-batch-host[$name]: " + $_.Exception.Message)
    if (-not $LASTEXITCODE -or [int]$LASTEXITCODE -eq 0) { $global:LASTEXITCODE = 1 }
  }
  $sw.Stop()
  $code = if ($null -ne $LASTEXITCODE) { [int]$LASTEXITCODE } else { 0 }
  [Console]::Out.WriteLine('__STEP_END__' + $name + '|' + $code + '|' + [int]$sw.ElapsedMilliseconds)
  if ($step.stopOnEnv -and $code -eq 2) {
    [Console]::Out.WriteLine('__BATCH_ENV_STOP__' + $name)
    break
  }
}
[Console]::Out.WriteLine('__BATCH_DONE__')
