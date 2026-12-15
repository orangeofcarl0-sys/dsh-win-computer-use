# UIA password scan sidecar (persistent JSON-lines).
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Protocol: startup emits {"ready":true}; then read one {"hwnd":<n>} per stdin line.
# Success: {"ok":true,"window":{...},"password":[...],"count":n}
# Request failure: {"ok":false,"error":"..."} (process stays alive)
# {"cmd":"shutdown"} or EOF exits. Pure read: no network, no file writes.
$ErrorActionPreference = 'Stop'

function Write-JsonLine($value) {
  try {
    [Console]::Out.WriteLine((ConvertTo-Json $value -Compress -Depth 5))
  } catch {
    try { [Console]::Out.WriteLine('{"ok":false,"error":"json serialization failed"}') } catch {}
  }
}

try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class W32Scan {
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
}
"@
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}

Write-JsonLine ([ordered]@{ ready = $true })

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  try {
    $req = $line | ConvertFrom-Json
    if ($req.cmd -eq 'shutdown') { break }
    $hwnd = [long]$req.hwnd
    if ($hwnd -le 0) { throw 'invalid hwnd' }

    $root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$hwnd)
    if (-not $root) { throw "no automation element for hwnd $hwnd" }
    $wr = $root.Current.BoundingRectangle

    # Password = UIA IsPassword (modern providers: XAML/UWP) OR ES_PASSWORD style bit
    # on the element's native hwnd (classic Win32 Edit - managed/com UIA maps this to
    # IsPassword=false, verified by probe; the style bit is the system-truth signal).
    $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants,
      [System.Windows.Automation.Condition]::TrueCondition)

    $items = @()
    foreach ($el in $all) {
      try {
        $isPw = $false
        try { $isPw = $el.Current.IsPassword } catch {}
        if (-not $isPw) {
          $h = 0
          try { $h = [int]$el.Current.NativeWindowHandle } catch {}
          if ($h -ne 0) {
            $style = [W32Scan]::GetWindowLong([IntPtr]$h, -16)
            if (($style -band 0x20) -ne 0) { $isPw = $true }
          }
        }
        if (-not $isPw) { continue }
        $r = $el.Current.BoundingRectangle
        if ($r.Width -le 0 -and $r.Height -le 0) { continue }
        $items += ,@{ name = [string]$el.Current.Name; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height }
      } catch { continue }
    }

    $payload = [ordered]@{
      ok = $true
      window = [ordered]@{ left = [int]$wr.X; top = [int]$wr.Y; width = [int]$wr.Width; height = [int]$wr.Height }
      password = $items
      count = $items.Count
    }
    Write-JsonLine $payload
  } catch {
    Write-JsonLine ([ordered]@{ ok = $false; error = [string]$_.Exception.Message })
  }
}

exit 0
