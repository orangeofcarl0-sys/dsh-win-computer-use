# Persistent image probe helper: region capture/diff (for optional visualEnhance) + SoM annotation.
# ASCII-only on purpose: PowerShell 5.1 parses BOM-less scripts as ANSI.
# Protocol: stdout {"ready":true}; each stdin JSON line -> one stdout JSON line.
# Ops: capture_before {token,hwnd,region:{x,y,w,h}}
#      compare_after  {token,hwnd,region:{x,y,w,h},keep,channelTolerance}
#      annotate       {pngBase64,boxes:[{x,y,w,h,label}]}
param()

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Add-Type -AssemblyName System.Drawing
  Add-Type -ReferencedAssemblies 'System.Drawing.dll' -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class DshImageProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

  public class CompareStats {
    public int changedPixels;
    public int totalPixels;
    public int maxDelta;
    public int minX;
    public int minY;
    public int maxX;
    public int maxY;
  }

  static byte[] BytesOf(Bitmap bmp) {
    Rectangle rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
    BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    try {
      int len = Math.Abs(data.Stride) * bmp.Height;
      byte[] bytes = new byte[len];
      Marshal.Copy(data.Scan0, bytes, 0, len);
      return bytes;
    } finally {
      bmp.UnlockBits(data);
    }
  }

  public static byte[] Capture(IntPtr hwnd, int rx, int ry, int rw, int rh, out int outW, out int outH) {
    outW = rw; outH = rh;
    if (rw <= 0 || rh <= 0) throw new Exception("invalid region");
    RECT r;
    if (!GetWindowRect(hwnd, out r)) throw new Exception("GetWindowRect failed");
    int ww = r.Right - r.Left;
    int wh = r.Bottom - r.Top;
    if (ww <= 0 || wh <= 0) throw new Exception("empty window rect");
    if (rx < 0 || ry < 0 || rx + rw > ww || ry + rh > wh) throw new Exception("region outside window bounds");
    bool printed = false;
    try {
      using (Bitmap full = new Bitmap(ww, wh, PixelFormat.Format32bppArgb)) {
        using (Graphics g = Graphics.FromImage(full)) {
          IntPtr hdc = g.GetHdc();
          try { printed = PrintWindow(hwnd, hdc, 2); if (!printed) printed = PrintWindow(hwnd, hdc, 0); }
          finally { g.ReleaseHdc(hdc); }
        }
        if (printed) {
          using (Bitmap crop = full.Clone(new Rectangle(rx, ry, rw, rh), PixelFormat.Format32bppArgb)) {
            return BytesOf(crop);
          }
        }
      }
    } catch {
      printed = false;
    }
    using (Bitmap crop = new Bitmap(rw, rh, PixelFormat.Format32bppArgb)) {
      using (Graphics g = Graphics.FromImage(crop)) {
        g.CopyFromScreen(r.Left + rx, r.Top + ry, 0, 0, new Size(rw, rh), CopyPixelOperation.SourceCopy);
      }
      return BytesOf(crop);
    }
  }

  public static CompareStats Compare(byte[] a, byte[] b, int width, int height, int tolerance) {
    CompareStats st = new CompareStats();
    int total = width * height;
    st.totalPixels = total;
    int len = Math.Min(a.Length, b.Length);
    int maxPixels = Math.Min(total, len / 4);
    bool any = false;
    for (int i = 0; i < maxPixels; i++) {
      int o = i * 4;
      int d = Math.Max(Math.Max(Math.Abs(a[o] - b[o]), Math.Abs(a[o+1] - b[o+1])),
                      Math.Max(Math.Abs(a[o+2] - b[o+2]), Math.Abs(a[o+3] - b[o+3])));
      if (d > st.maxDelta) st.maxDelta = d;
      if (d > tolerance) {
        st.changedPixels++;
        int x = i % width;
        int y = i / width;
        if (!any) { st.minX = x; st.minY = y; st.maxX = x; st.maxY = y; any = true; }
        else {
          if (x < st.minX) st.minX = x;
          if (y < st.minY) st.minY = y;
          if (x > st.maxX) st.maxX = x;
          if (y > st.maxY) st.maxY = y;
        }
      }
    }
    return st;
  }
}
"@
  try { [void][DshImageProbe]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {
    try { [void][DshImageProbe]::SetProcessDPIAware() } catch { }
  }

  $frames = @{}
  Write-Output (@{ ready = $true } | ConvertTo-Json -Compress)
  [Console]::Out.Flush()

  function Capture-Region($hwnd, $region) {
    $x = [int]$region.x; $y = [int]$region.y; $w = [int]$region.w; $h = [int]$region.h
    $outW = 0; $outH = 0
    $bytes = [DshImageProbe]::Capture([IntPtr]([long]$hwnd), $x, $y, $w, $h, [ref]$outW, [ref]$outH)
    return @{ bytes = $bytes; w = $outW; h = $outH }
  }

  while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if (-not $line.Trim()) { continue }
    $resp = $null
    try {
      $req = $line | ConvertFrom-Json
      $op = [string]$req.op
      if ($op -eq 'capture_before') {
        $cap = Capture-Region $req.hwnd $req.region
        $token = [string]$req.token
        $frames[$token] = @{ bytes = $cap.bytes; w = $cap.w; h = $cap.h }
        while ($frames.Count -gt 16) {
          $first = @($frames.Keys)[0]
          $frames.Remove($first)
        }
        $resp = @{ ok = $true; token = $token; width = $cap.w; height = $cap.h }
      } elseif ($op -eq 'compare_after') {
        $token = [string]$req.token
        $keep = ($req.keep -eq $true)
        try {
          if (-not $frames.ContainsKey($token)) {
            $resp = @{ ok = $false; code = 'no_baseline'; error = 'no baseline frame for token' }
          } else {
            $base = $frames[$token]
            $cur = Capture-Region $req.hwnd $req.region
            if ($cur.w -ne $base.w -or $cur.h -ne $base.h) {
              $resp = @{ ok = $false; code = 'region_mismatch'; error = 'captured size changed' }
            } else {
              $tol = 8
              if ($null -ne $req.channelTolerance) { $tol = [int]$req.channelTolerance }
              $stats = [DshImageProbe]::Compare($base.bytes, $cur.bytes, [int]$cur.w, [int]$cur.h, $tol)
              $bounds = $null
              if ($stats.changedPixels -gt 0) {
                $bounds = @{ x = [int]$stats.minX; y = [int]$stats.minY; w = [int]($stats.maxX - $stats.minX + 1); h = [int]($stats.maxY - $stats.minY + 1) }
              }
              $resp = @{
                ok = $true; token = $token; width = [int]$cur.w; height = [int]$cur.h
                changedPixels = [int]$stats.changedPixels; totalPixels = [int]$stats.totalPixels
                maxDelta = [int]$stats.maxDelta; bounds = $bounds
              }
            }
          }
        } catch {
          $resp = @{ ok = $false; code = 'image_probe_failed'; error = $_.Exception.Message }
        } finally {
          if (-not $keep) { $frames.Remove($token) }
        }
      } elseif ($op -eq 'discard_baseline') {
        $token = [string]$req.token
        $had = $frames.ContainsKey($token)
        if ($had) { $frames.Remove($token) }
        $resp = @{ ok = $true; token = $token; discarded = $had }
      } elseif ($op -eq 'annotate') {
        $bytes = [Convert]::FromBase64String([string]$req.pngBase64)
        $ms = New-Object System.IO.MemoryStream(,$bytes)
        $bmp = [System.Drawing.Bitmap]::new($ms)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $pen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(235, 255, 64, 64), 2)
        $font = [System.Drawing.Font]::new('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
        $bg = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(220, 255, 235, 0))
        $fg = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 20, 20, 20))
        try {
          $boxes = @($req.boxes)
          foreach ($b in $boxes) {
            $x = [int]$b.x; $y = [int]$b.y; $w = [int]$b.w; $h = [int]$b.h
            [void]$g.DrawRectangle($pen, $x, $y, $w, $h)
            $label = [string]$b.label
            if ($label) {
              $sz = $g.MeasureString($label, $font)
              $bx = [int]$x; $by = [Math]::Max(0, [int]($y - $sz.Height - 2))
              [void]$g.FillRectangle($bg, $bx, $by, [int][Math]::Ceiling($sz.Width) + 4, [int][Math]::Ceiling($sz.Height) + 2)
              [void]$g.DrawString($label, $font, $fg, $bx + 2, $by)
            }
          }
        } finally {
          $pen.Dispose(); $font.Dispose(); $bg.Dispose(); $fg.Dispose(); $g.Dispose()
        }
        $outMs = New-Object System.IO.MemoryStream
        $bmp.Save($outMs, [System.Drawing.Imaging.ImageFormat]::Png)
        $w = $bmp.Width; $h = $bmp.Height
        $bmp.Dispose(); $ms.Dispose()
        $resp = @{ ok = $true; pngBase64 = [Convert]::ToBase64String($outMs.ToArray()); width = $w; height = $h }
        $outMs.Dispose()
      } else {
        $resp = @{ ok = $false; code = 'bad_op'; error = "unknown op $op" }
      }
    } catch {
      $resp = @{ ok = $false; code = 'image_probe_failed'; error = $_.Exception.Message }
    }
    Write-Output ($resp | ConvertTo-Json -Compress -Depth 8)
    [Console]::Out.Flush()
  }
} catch {
  Write-Output (@{ ready = $true; initError = $_.Exception.Message } | ConvertTo-Json -Compress)
}
