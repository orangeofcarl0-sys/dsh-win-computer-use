# Persistent WinRT OCR helper (Windows 10/11; optional visualEnhance).
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Protocol: stdout {"ready":true}; each stdin JSON line {pngBase64} -> one stdout JSON line.
param()

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]
  if ($null -eq $asTaskGeneric) { throw 'AsTask generic method not found' }
  function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
  }
  try {
    [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
    [Windows.Storage.Streams.DataWriter, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
    [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
    [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    $initError = if ($null -eq $engine) { 'WinRT OCR engine unavailable (language pack missing?)' } else { '' }
  } catch {
    $engine = $null
    $initError = $_.Exception.Message
  }
  Write-Output (@{ ready = $true; ocrReady = ($null -ne $engine); initError = $initError } | ConvertTo-Json -Compress)
  [Console]::Out.Flush()

  $maxDim = 0
  try { $maxDim = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension } catch { $maxDim = 0 }

  while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if (-not $line.Trim()) { continue }
    $resp = $null
    try {
      if ($null -eq $engine) {
        $resp = @{ ok = $false; code = 'ocr_unavailable'; error = $initError }
      } else {
        $req = $line | ConvertFrom-Json
        $bytes = [Convert]::FromBase64String([string]$req.pngBase64)
        $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        $output = $stream.GetOutputStreamAt(0)
        $writer = New-Object Windows.Storage.Streams.DataWriter($output)
        [void]$writer.WriteBytes($bytes)
        [void](Await ($writer.StoreAsync()) ([uint32]))
        [void]$writer.DetachStream()
        $writer.Dispose()
        [void]$stream.Seek(0)
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        $lines = @()
        foreach ($ln in $result.Lines) {
          $minX = [double]::MaxValue; $minY = [double]::MaxValue; $maxX = 0.0; $maxY = 0.0
          foreach ($w in $ln.Words) {
            $r = $w.BoundingRect
            if ($r.X -lt $minX) { $minX = $r.X }
            if ($r.Y -lt $minY) { $minY = $r.Y }
            if (($r.X + $r.Width) -gt $maxX) { $maxX = $r.X + $r.Width }
            if (($r.Y + $r.Height) -gt $maxY) { $maxY = $r.Y + $r.Height }
          }
          if ($minX -eq [double]::MaxValue) { continue }
          $lines += @{
            text = [string]$ln.Text
            x = [int][Math]::Round($minX); y = [int][Math]::Round($minY)
            w = [int][Math]::Round($maxX - $minX); h = [int][Math]::Round($maxY - $minY)
          }
        }
        $resp = @{ ok = $true; lines = $lines; width = [int]$decoder.PixelWidth; height = [int]$decoder.PixelHeight; source = 'winrt-ocr'; maxDim = $maxDim }
        $bitmap.Dispose()
        $stream.Dispose()
      }
    } catch {
      $resp = @{ ok = $false; code = 'ocr_unavailable'; error = $_.Exception.Message }
    }
    Write-Output ($resp | ConvertTo-Json -Compress -Depth 8)
    [Console]::Out.Flush()
  }
} catch {
  Write-Output (@{ ready = $true; ocrReady = $false; initError = $_.Exception.Message } | ConvertTo-Json -Compress)
  [Console]::Out.Flush()
}
