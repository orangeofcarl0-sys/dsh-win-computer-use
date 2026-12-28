param()
$ErrorActionPreference = 'Stop'
$monitorDpiType = @'
using System;
using System.Runtime.InteropServices;
public static class MonitorDpiHelper {
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")]
  private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("shcore.dll")]
  private static extern int SetProcessDpiAwareness(int value);
  [DllImport("user32.dll")]
  private static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);
  [DllImport("shcore.dll")]
  private static extern int GetDpiForMonitor(IntPtr hmonitor, int dpiType, out uint dpiX, out uint dpiY);
  public static void EnableDpiAwareness() {
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {}
    try { SetProcessDpiAwareness(2); } catch {}
  }
  public static int[] ForPoint(int x, int y) {
    try {
      IntPtr mon = MonitorFromPoint(new POINT { X = x, Y = y }, 2);
      uint dx = 0, dy = 0;
      int hr = GetDpiForMonitor(mon, 0, out dx, out dy);
      if (hr == 0 && dx > 0 && dy > 0) return new int[] { (int)dx, (int)dy };
    } catch {}
    return new int[] { 0, 0 };
  }
}
'@
$monitorDpiReady = $false
try {
  Add-Type -TypeDefinition $monitorDpiType -ErrorAction Stop
  [MonitorDpiHelper]::EnableDpiAwareness()
  $monitorDpiReady = $true
} catch {}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
try {
  $screens = @([System.Windows.Forms.Screen]::AllScreens)
  $list = @()
  foreach ($s in $screens) {
    $cx = [int]($s.Bounds.X + [math]::Floor($s.Bounds.Width / 2))
    $cy = [int]($s.Bounds.Y + [math]::Floor($s.Bounds.Height / 2))
    $mx = 0
    $my = 0
    if ($monitorDpiReady) {
      $pair = [MonitorDpiHelper]::ForPoint($cx, $cy)
      $mx = [int]$pair[0]
      $my = [int]$pair[1]
    }
    $scale = $null
    if ($mx -gt 0) { $scale = [int][math]::Round(($mx * 100.0) / 96.0) }
    $list += [ordered]@{
      device = [string]$s.DeviceName
      primary = [bool]$s.Primary
      x = [int]$s.Bounds.X
      y = [int]$s.Bounds.Y
      width = [int]$s.Bounds.Width
      height = [int]$s.Bounds.Height
      workingX = [int]$s.WorkingArea.X
      workingY = [int]$s.WorkingArea.Y
      workingWidth = [int]$s.WorkingArea.Width
      workingHeight = [int]$s.WorkingArea.Height
      dpiX = $mx
      dpiY = $my
      scalePercent = $scale
    }
  }
  $dpiX = 96
  $dpiY = 96
  try {
    $g = [System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero)
    $dpiX = [int][math]::Round($g.DpiX)
    $dpiY = [int][math]::Round($g.DpiY)
    $g.Dispose()
  } catch {}
  $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
  [ordered]@{
    ok = $true
    monitorCount = $list.Count
    screens = $list
    dpiX = $dpiX
    dpiY = $dpiY
    virtualScreen = [ordered]@{ x = [int]$vs.X; y = [int]$vs.Y; width = [int]$vs.Width; height = [int]$vs.Height }
  } | ConvertTo-Json -Compress -Depth 6
} catch {
  [ordered]@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
