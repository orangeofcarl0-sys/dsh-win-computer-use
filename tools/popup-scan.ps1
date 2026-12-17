# Read-only popup scan/capture (same-pid visible top-level windows; optional PNG capture).
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Usage: powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File popup-scan.ps1 -TargetPid <pid> [-ExcludeHwnd <hwnd>]
#        powershell ... -Hwnd <hwnd> -Capture
param(
  [int]$TargetPid = 0,
  [long]$ExcludeHwnd = 0,
  [long]$Hwnd = 0,
  [switch]$Capture
)

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -ReferencedAssemblies 'System.Drawing.dll' -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;

public static class DshPopupScan {
  public delegate bool EnumProc(IntPtr h, IntPtr lp);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint gaFlags);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

  public class Row {
    public long hwnd; public int pid; public string title; public string cls; public long owner;
    public int x; public int y; public int width; public int height;
  }

  public static List<Row> ListForPid(int targetPid, long excludeHwnd) {
    var rows = new List<Row>();
    EnumWindows(delegate (IntPtr h, IntPtr lp) {
      if (!IsWindowVisible(h)) return true;
      uint pid = 0;
      GetWindowThreadProcessId(h, out pid);
      if ((int)pid != targetPid) return true;
      if (excludeHwnd > 0 && h.ToInt64() == excludeHwnd) return true;
      var sb = new StringBuilder(512);
      GetWindowTextW(h, sb, sb.Capacity);
      var sc = new StringBuilder(256);
      GetClassNameW(h, sc, sc.Capacity);
      RECT r;
      GetWindowRect(h, out r);
      IntPtr owner = GetWindow(h, 4);
      rows.Add(new Row {
        hwnd = h.ToInt64(), pid = (int)pid, title = sb.ToString(), cls = sc.ToString(),
        owner = owner.ToInt64(), x = r.Left, y = r.Top,
        width = r.Right - r.Left, height = r.Bottom - r.Top
      });
      return true;
    }, IntPtr.Zero);
    return rows;
  }

  public static Bitmap CaptureWindow(IntPtr hwnd) {
    RECT r;
    if (!GetWindowRect(hwnd, out r)) throw new Exception("GetWindowRect failed");
    int w = r.Right - r.Left; int h = r.Bottom - r.Top;
    if (w <= 0 || h <= 0) throw new Exception("empty window");
    Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    bool ok = false;
    try {
      using (Graphics g = Graphics.FromImage(bmp)) {
        IntPtr hdc = g.GetHdc();
        try { ok = PrintWindow(hwnd, hdc, 2); if (!ok) ok = PrintWindow(hwnd, hdc, 0); }
        finally { g.ReleaseHdc(hdc); }
      }
      if (!ok) {
        using (Graphics g = Graphics.FromImage(bmp)) {
          g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(w, h), CopyPixelOperation.SourceCopy);
        }
      }
      return bmp;
    } catch {
      bmp.Dispose();
      throw;
    }
  }
}
"@
  try { [void][DshPopupScan]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {
    try { [void][DshPopupScan]::SetProcessDPIAware() } catch { }
  }
  if ($Capture) {
    if ($Hwnd -le 0) { @{ ok = $false; code = 'bad_hwnd'; error = 'Hwnd required' } | ConvertTo-Json -Compress; exit 0 }
    if ($TargetPid -le 0) { @{ ok = $false; code = 'bad_pid'; error = 'TargetPid required for capture' } | ConvertTo-Json -Compress; exit 0 }
    $h = [IntPtr]$Hwnd
    if (-not [DshPopupScan]::IsWindow($h) -or -not [DshPopupScan]::IsWindowVisible($h)) {
      @{ ok = $false; code = 'hwnd_not_target'; error = 'hwnd not a visible window' } | ConvertTo-Json -Compress; exit 0
    }
    [uint32]$winPid = 0
    [void][DshPopupScan]::GetWindowThreadProcessId($h, [ref]$winPid)
    if ([int]$winPid -ne $TargetPid) {
      @{ ok = $false; code = 'hwnd_not_target'; error = 'hwnd does not belong to TargetPid' } | ConvertTo-Json -Compress; exit 0
    }
    if ([DshPopupScan]::GetAncestor($h, 2).ToInt64() -ne $Hwnd) {
      @{ ok = $false; code = 'hwnd_not_target'; error = 'hwnd is not a top-level window' } | ConvertTo-Json -Compress; exit 0
    }
    $bmp = [DshPopupScan]::CaptureWindow($h)
    try {
      $ms = New-Object System.IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $w = $bmp.Width; $h = $bmp.Height
      $b64 = [Convert]::ToBase64String($ms.ToArray())
      $ms.Dispose()
      @{ ok = $true; hwnd = [long]$Hwnd; width = $w; height = $h; pngBase64 = $b64 } | ConvertTo-Json -Compress
    } finally { $bmp.Dispose() }
    exit 0
  }
  if ($TargetPid -le 0) { @{ ok = $false; code = 'bad_pid'; error = 'TargetPid required' } | ConvertTo-Json -Compress; exit 0 }
  $rows = [DshPopupScan]::ListForPid($TargetPid, $ExcludeHwnd)
  $wins = @()
  foreach ($r in $rows) {
    $wins += @{
      hwnd = [long]$r.hwnd; pid = [int]$r.pid; title = [string]$r.title; className = [string]$r.cls; owner = [long]$r.owner
      rect = @{ x = [int]$r.x; y = [int]$r.y; width = [int]$r.width; height = [int]$r.height }
    }
  }
  @{ ok = $true; pid = $TargetPid; windows = $wins } | ConvertTo-Json -Compress -Depth 6
} catch {
  @{ ok = $false; code = 'popup_scan_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
