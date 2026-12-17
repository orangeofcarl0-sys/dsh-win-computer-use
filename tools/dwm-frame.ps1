# Read-only DWM extended frame bounds query (diagnostic / optional coordinate helper).
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Usage: powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File dwm-frame.ps1 -Hwnd <hwnd>
# Output: one JSON line on stdout.
param(
  [Parameter(Mandatory = $true)][long]$Hwnd
)

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshDwmFrame {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@

  try { [void][DshDwmFrame]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {
    try { [void][DshDwmFrame]::SetProcessDPIAware() } catch { }
  }

  function Rect-Obj($r) {
    return @{ x = [int]$r.Left; y = [int]$r.Top; width = [int]($r.Right - $r.Left); height = [int]($r.Bottom - $r.Top) }
  }

  $h = [IntPtr]$Hwnd
  if (-not [DshDwmFrame]::IsWindow($h)) {
    @{ ok = $false; code = 'window_not_found'; error = 'hwnd is not a window' } | ConvertTo-Json -Compress
    exit 0
  }

  $wr = New-Object DshDwmFrame+RECT
  $hasWr = [DshDwmFrame]::GetWindowRect($h, [ref]$wr)
  $er = New-Object DshDwmFrame+RECT
  $dwmHr = [DshDwmFrame]::DwmGetWindowAttribute($h, 9, [ref]$er, [System.Runtime.InteropServices.Marshal]::SizeOf($er))
  $source = 'dwm'
  $ext = $er
  $warning = ''
  if ($dwmHr -ne 0) {
    $source = 'getwindowrect'
    $ext = $wr
    $warning = "DwmGetWindowAttribute failed hr=0x$('{0:X8}' -f $dwmHr)"
  }

  $w = Rect-Obj $wr
  $e = Rect-Obj $ext
  $inset = @{
    left = $w.x - $e.x
    top = $w.y - $e.y
    right = ($e.x + $e.width) - ($w.x + $w.width)
    bottom = ($e.y + $e.height) - ($w.y + $w.height)
  }
  $out = @{
    ok = $true
    hwnd = [long]$Hwnd
    source = $source
    windowRect = $w
    extendedFrameBounds = $e
    inset = $inset
    hasWindowRect = [bool]$hasWr
    dwmHr = [int]$dwmHr
  }
  if ($warning) { $out['warning'] = $warning }
  $out | ConvertTo-Json -Compress -Depth 6
} catch {
  @{ ok = $false; code = 'dwm_frame_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
