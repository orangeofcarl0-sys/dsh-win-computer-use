# Read-only host window / process-tree scan (for host-window self-protection).
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Usage: powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File host-window-scan.ps1 -TargetPid <pid>
# Output: one JSON line on stdout.
param(
  [Parameter(Mandatory = $true)][int]$TargetPid
)

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class DshHostScan {
  public delegate bool EnumProc(IntPtr h, IntPtr lp);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);

  public class Row {
    public long hwnd; public int pid; public string title; public string cls;
    public int x; public int y; public int width; public int height;
  }

  public static List<Row> WindowsForPids(HashSet<int> pids) {
    var rows = new List<Row>();
    EnumWindows(delegate (IntPtr h, IntPtr lp) {
      uint pid = 0;
      GetWindowThreadProcessId(h, out pid);
      if (!pids.Contains((int)pid)) return true;
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512);
      GetWindowTextW(h, sb, sb.Capacity);
      var sc = new StringBuilder(256);
      GetClassNameW(h, sc, sc.Capacity);
      RECT r;
      GetWindowRect(h, out r);
      rows.Add(new Row {
        hwnd = h.ToInt64(), pid = (int)pid, title = sb.ToString(), cls = sc.ToString(),
        x = r.Left, y = r.Top, width = r.Right - r.Left, height = r.Bottom - r.Top
      });
      return true;
    }, IntPtr.Zero);
    return rows;
  }
}
"@

  $pids = New-Object 'System.Collections.Generic.HashSet[int]'
  [void]$pids.Add($TargetPid)
  $parent = @{}
  $pnames = @{}
  try {
    $procs = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name -ErrorAction Stop
    foreach ($p in $procs) {
      $parent[[int]$p.ProcessId] = [int]$p.ParentProcessId
      $pnames[[int]$p.ProcessId] = [string]$p.Name
    }
    $targetName = if ($pnames.ContainsKey($TargetPid)) { $pnames[$TargetPid] } else { '' }
    $cur = $TargetPid
    for ($i = 0; $i -lt 16; $i++) {
      if (-not $parent.ContainsKey($cur)) { break }
      $pp = [int]$parent[$cur]
      if ($pp -le 0 -or $pids.Contains($pp)) { break }
      $name = if ($pnames.ContainsKey($pp)) { $pnames[$pp] } else { '' }
      # Only host-app ancestors (same executable or Electron/DSH family); never Explorer/shell/terminal.
      $same = $targetName -ne '' -and ($name -ieq $targetName)
      $family = $name -match '(?i)(electron|deepseek|harness|^dsh[-_. ]?)'
      if ($same -or $family) { [void]$pids.Add($pp) }
      $cur = $pp
    }
  } catch {
    # Parent chain unavailable: still scan the target pid itself.
  }

  $rows = [DshHostScan]::WindowsForPids($pids)
  $wins = @()
  foreach ($r in $rows) {
    $wins += @{
      hwnd = [long]$r.hwnd
      pid = [int]$r.pid
      title = [string]$r.title
      className = [string]$r.cls
      rect = @{ x = [int]$r.x; y = [int]$r.y; width = [int]$r.width; height = [int]$r.height }
    }
  }
  @{ ok = $true; targetPid = $TargetPid; pids = @($pids); windows = $wins } | ConvertTo-Json -Compress -Depth 6
} catch {
  @{ ok = $false; code = 'host_window_scan_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
