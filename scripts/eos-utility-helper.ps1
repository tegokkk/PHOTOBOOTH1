<#
  Persistent Native Canon EOS Utility 3 Helper
  Communicates over stdin/stdout JSON lines with scripts/dslr-bridge-server.mjs
  Commands:
    {"cmd":"status"}
    {"cmd":"liveview","out":"C:\\...\\lv.jpg","quality":78}
    {"cmd":"shoot"}
#>
param()

Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class EosWinHelper {
    public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("gdi32.dll")] public static extern bool BitBlt(IntPtr hdcDest, int xDest, int yDest, int w, int h, IntPtr hdcSrc, int xSrc, int ySrc, int rop);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    public const uint PW_RENDERFULLCONTENT = 0x00000002;
    public const uint WM_LBUTTONDOWN = 0x0201;
    public const uint WM_LBUTTONUP = 0x0202;
    public const uint WM_KEYDOWN = 0x0100;
    public const uint WM_KEYUP = 0x0101;
    public const int VK_SPACE = 0x20;
    public const int MK_LBUTTON = 0x0001;

    public class EosWindows {
        public IntPtr LiveViewTop = IntPtr.Zero;
        public IntPtr LiveViewCanvas = IntPtr.Zero;
        public IntPtr RemoteShootingTop = IntPtr.Zero;
        public IntPtr ShutterControl = IntPtr.Zero;
        public string CameraName = "";
        public int CanvasW = 0;
        public int CanvasH = 0;
    }

    private static string GetText(IntPtr h) {
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        return sb.ToString();
    }

    private static string GetCls(IntPtr h) {
        var sb = new StringBuilder(256);
        GetClassName(h, sb, 256);
        return sb.ToString();
    }

    public static EosWindows FindWindows(uint targetPid) {
        var res = new EosWindows();
        EnumWindows((hWnd, lp) => {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid != targetPid || !IsWindowVisible(hWnd)) return true;
            string title = GetText(hWnd).Trim();
            if (title.IndexOf("Live View", StringComparison.OrdinalIgnoreCase) >= 0) {
                res.LiveViewTop = hWnd;
            } else if (title.StartsWith("EOS ", StringComparison.OrdinalIgnoreCase) &&
                       title.IndexOf("Utility", StringComparison.OrdinalIgnoreCase) < 0) {
                res.RemoteShootingTop = hWnd;
                res.CameraName = title;
            }
            return true;
        }, IntPtr.Zero);

        // Find the actual image canvas child inside Remote Live View window
        // Pick the deepest/innermost visible non-button child on the left half with area >= 120000
        if (res.LiveViewTop != IntPtr.Zero) {
            RECT topR; GetWindowRect(res.LiveViewTop, out topR);
            int topW = topR.Right - topR.Left;
            IntPtr bestCanvas = IntPtr.Zero;
            int bestArea = int.MaxValue;
            int bestW = 0, bestH = 0;

            EnumChildWindows(res.LiveViewTop, (ch, lp) => {
                if (!IsWindowVisible(ch)) return true;
                string cls = GetCls(ch);
                if (cls.IndexOf("BUTTON", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    cls.IndexOf("Tab", StringComparison.OrdinalIgnoreCase) >= 0) return true;
                RECT cr; GetWindowRect(ch, out cr);
                int cw = cr.Right - cr.Left;
                int chh = cr.Bottom - cr.Top;
                int relX = cr.Left - topR.Left;
                int area = cw * chh;
                // Left-side viewport panel: starts near left edge, large rectangle, pick innermost (smallest area > 120k)
                if (relX < topW * 0.2 && cw >= 320 && chh >= 220 && area >= 100000 && area < bestArea) {
                    bestArea = area;
                    bestCanvas = ch;
                    bestW = cw;
                    bestH = chh;
                }
                return true;
            }, IntPtr.Zero);

            res.LiveViewCanvas = bestCanvas != IntPtr.Zero ? bestCanvas : res.LiveViewTop;
            res.CanvasW = bestW;
            res.CanvasH = bestH;
        }

        // Find the 48x48 shutter release button in the Remote Shooting window (top-right area)
        if (res.RemoteShootingTop != IntPtr.Zero) {
            RECT topR; GetWindowRect(res.RemoteShootingTop, out topR);
            IntPtr bestShutter = IntPtr.Zero;
            EnumChildWindows(res.RemoteShootingTop, (ch, lp) => {
                if (!IsWindowVisible(ch)) return true;
                RECT cr; GetWindowRect(ch, out cr);
                int cw = cr.Right - cr.Left;
                int chh = cr.Bottom - cr.Top;
                int relX = cr.Left - topR.Left;
                int relY = cr.Top - topR.Top;
                // Canon EOS Utility 3 shutter button is a ~48x48 square around rel=(184, 58)
                if (cw >= 40 && cw <= 60 && chh >= 40 && chh <= 60 && Math.Abs(cw - chh) <= 4 && relX >= 140 && relY >= 30 && relY <= 120) {
                    bestShutter = ch;
                }
                return true;
            }, IntPtr.Zero);
            res.ShutterControl = bestShutter;
        }

        return res;
    }

    private static ImageCodecInfo GetJpegEncoder() {
        foreach (var codec in ImageCodecInfo.GetImageEncoders()) {
            if (codec.FormatID == ImageFormat.Jpeg.Guid) return codec;
        }
        return null;
    }

    private static IntPtr _lastCropHwnd = IntPtr.Zero;
    private static int _lastCropW = 0;
    private static int _lastCropH = 0;
    private static Rectangle _cachedCropRect = Rectangle.Empty;
    private static int _cropCacheAge = 0;

    private static byte[] EncodeCroppedWindowToJpegBytes(IntPtr targetHwnd, int maxWidth, long quality) {
        if (targetHwnd == IntPtr.Zero || IsIconic(targetHwnd)) return null;
        RECT r;
        if (!GetWindowRect(targetHwnd, out r)) return null;
        int w = r.Right - r.Left;
        int h = r.Bottom - r.Top;
        if (w < 40 || h < 40) return null;

        using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
            bool ok = false;
            using (var g = Graphics.FromImage(bmp)) {
                IntPtr hdcDest = g.GetHdc();
                // Fast path (~2-5ms): BitBlt directly from window DC
                IntPtr hdcSrc = GetDC(targetHwnd);
                if (hdcSrc != IntPtr.Zero) {
                    ok = BitBlt(hdcDest, 0, 0, w, h, hdcSrc, 0, 0, 0x00CC0020);
                    ReleaseDC(targetHwnd, hdcSrc);
                }
                if (!ok) {
                    ok = PrintWindow(targetHwnd, hdcDest, PW_RENDERFULLCONTENT);
                }
                g.ReleaseHdc(hdcDest);
            }
            if (!ok) return null;

            // If BitBlt captured a completely black frame (e.g. window occluded), fall back to PrintWindow
            Color p1 = bmp.GetPixel(w / 2, h / 2);
            Color p2 = bmp.GetPixel(w / 3, h / 3);
            Color p3 = bmp.GetPixel(2 * w / 3, 2 * h / 3);
            if ((p1.R | p1.G | p1.B | p2.R | p2.G | p2.B | p3.R | p3.G | p3.B) == 0) {
                using (var g = Graphics.FromImage(bmp)) {
                    IntPtr hdcDest = g.GetHdc();
                    ok = PrintWindow(targetHwnd, hdcDest, PW_RENDERFULLCONTENT);
                    g.ReleaseHdc(hdcDest);
                }
                if (!ok) return null;
            }

            Rectangle cropRect;
            if (_lastCropHwnd == targetHwnd && _lastCropW == w && _lastCropH == h && !_cachedCropRect.IsEmpty && _cropCacheAge < 120) {
                cropRect = _cachedCropRect;
                _cropCacheAge++;
            } else {
                // Trim uniform dark/grey letterbox bars if present around 3:2 Live View image
                int top = 0, bottom = h - 1, left = 0, right = w - 1;
                Color corner = bmp.GetPixel(1, 1);
                bool isGreyBg = Math.Abs(corner.R - corner.G) < 8 && Math.Abs(corner.G - corner.B) < 8;
                if (isGreyBg) {
                    Func<Color, bool> isBg = (c) =>
                        Math.Abs(c.R - corner.R) <= 6 &&
                        Math.Abs(c.G - corner.G) <= 6 &&
                        Math.Abs(c.B - corner.B) <= 6;

                    while (top < h / 3) {
                        if (!isBg(bmp.GetPixel(w / 2, top)) || !isBg(bmp.GetPixel(w / 4, top)) || !isBg(bmp.GetPixel(3 * w / 4, top))) break;
                        top++;
                    }
                    while (bottom > (2 * h) / 3) {
                        if (!isBg(bmp.GetPixel(w / 2, bottom)) || !isBg(bmp.GetPixel(w / 4, bottom)) || !isBg(bmp.GetPixel(3 * w / 4, bottom))) break;
                        bottom--;
                    }
                    while (left < w / 3) {
                        if (!isBg(bmp.GetPixel(left, h / 2)) || !isBg(bmp.GetPixel(left, h / 4)) || !isBg(bmp.GetPixel(left, 3 * h / 4))) break;
                        left++;
                    }
                    while (right > (2 * w) / 3) {
                        if (!isBg(bmp.GetPixel(right, h / 2)) || !isBg(bmp.GetPixel(right, h / 4)) || !isBg(bmp.GetPixel(right, 3 * h / 4))) break;
                        right--;
                    }
                }

                int cw = right - left + 1;
                int ch = bottom - top + 1;
                cropRect = (cw > w / 2 && ch > h / 2)
                    ? new Rectangle(left, top, cw, ch)
                    : new Rectangle(0, 0, w, h);
                _lastCropHwnd = targetHwnd;
                _lastCropW = w;
                _lastCropH = h;
                _cachedCropRect = cropRect;
                _cropCacheAge = 0;
            }

            int outW = cropRect.Width;
            int outH = cropRect.Height;
            if (maxWidth > 0 && outW > maxWidth) {
                outH = (int)Math.Round(outH * ((double)maxWidth / outW));
                outW = maxWidth;
            }

            using (var scaled = new Bitmap(outW, outH, PixelFormat.Format24bppRgb)) {
                using (var sg = Graphics.FromImage(scaled)) {
                    sg.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear;
                    sg.DrawImage(bmp, new Rectangle(0, 0, outW, outH), cropRect, GraphicsUnit.Pixel);
                }
                var enc = GetJpegEncoder();
                var ep = new EncoderParameters(1);
                ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
                using (var ms = new System.IO.MemoryStream()) {
                    scaled.Save(ms, enc, ep);
                    return ms.ToArray();
                }
            }
        }
    }

    public static bool CaptureWindowToJpeg(IntPtr targetHwnd, string outPath, long quality) {
        var bytes = EncodeCroppedWindowToJpegBytes(targetHwnd, 0, quality);
        if (bytes == null) return false;
        System.IO.File.WriteAllBytes(outPath, bytes);
        return true;
    }

    public static string CaptureWindowToJpegBase64(IntPtr targetHwnd, int maxWidth, long quality) {
        var bytes = EncodeCroppedWindowToJpegBytes(targetHwnd, maxWidth, quality);
        return bytes != null ? Convert.ToBase64String(bytes) : null;
    }

    public static bool TriggerShutter(EosWindows w) {
        if (w.ShutterControl != IntPtr.Zero) {
            RECT r; GetWindowRect(w.ShutterControl, out r);
            int cx = Math.Max(4, (r.Right - r.Left) / 2);
            int cy = Math.Max(4, (r.Bottom - r.Top) / 2);
            IntPtr lParam = (IntPtr)((cy << 16) | (cx & 0xFFFF));
            PostMessage(w.ShutterControl, WM_LBUTTONDOWN, (IntPtr)MK_LBUTTON, lParam);
            System.Threading.Thread.Sleep(80);
            PostMessage(w.ShutterControl, WM_LBUTTONUP, IntPtr.Zero, lParam);
            return true;
        }
        IntPtr fallback = w.LiveViewTop != IntPtr.Zero ? w.LiveViewTop : w.RemoteShootingTop;
        if (fallback != IntPtr.Zero) {
            PostMessage(fallback, WM_KEYDOWN, (IntPtr)VK_SPACE, IntPtr.Zero);
            System.Threading.Thread.Sleep(60);
            PostMessage(fallback, WM_KEYUP, (IntPtr)VK_SPACE, IntPtr.Zero);
            return true;
        }
        return false;
    }
}
"@

function Get-EosState {
    $proc = Get-Process -Name "EOS Utility 3" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $proc) {
        return @{
            running = $false
            liveViewOpen = $false
            remoteShootingOpen = $false
            shutterReady = $false
            cameraName = $null
            win = $null
        }
    }
    $w = [EosWinHelper]::FindWindows([uint32]$proc.Id)
    return @{
        running = $true
        liveViewOpen = ($w.LiveViewTop -ne [IntPtr]::Zero)
        remoteShootingOpen = ($w.RemoteShootingTop -ne [IntPtr]::Zero)
        shutterReady = (($w.ShutterControl -ne [IntPtr]::Zero) -or ($w.LiveViewTop -ne [IntPtr]::Zero))
        cameraName = if ($w.CameraName) { "Canon " + $w.CameraName } else { "Canon EOS (EOS Utility 3)" }
        canvasW = $w.CanvasW
        canvasH = $w.CanvasH
        win = $w
    }
}

[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()

$cachedCanvasHwnd = [IntPtr]::Zero

while ($null -ne ($line = [Console]::In.ReadLine())) {
    if (-not $line.Trim()) { continue }
    try {
        if ($line -eq "LV" -or $line -eq "LV_HD") {
            $mw = if ($line -eq "LV_HD") { 640 } else { 440 }
            $q = if ($line -eq "LV_HD") { 66 } else { 50 }
            $b64 = $null
            if ($cachedCanvasHwnd -ne [IntPtr]::Zero) {
                $b64 = [EosWinHelper]::CaptureWindowToJpegBase64($cachedCanvasHwnd, $mw, $q)
            }
            if (-not $b64) {
                $state = Get-EosState
                if ($state.liveViewOpen) {
                    $cachedCanvasHwnd = $state.win.LiveViewCanvas
                    $b64 = [EosWinHelper]::CaptureWindowToJpegBase64($cachedCanvasHwnd, $mw, $q)
                } else {
                    $cachedCanvasHwnd = [IntPtr]::Zero
                }
            }
            if ($b64) {
                [Console]::Out.WriteLine('{"ok":true,"b64":"' + $b64 + '"}')
            } else {
                [Console]::Out.WriteLine('{"ok":false,"error":"Jendela Remote Live View di EOS Utility 3 belum dibuka."}')
            }
            [Console]::Out.Flush()
            continue
        }

        $req = $line | ConvertFrom-Json
        $cmd = $req.cmd

        if ($cmd -eq "liveview_b64") {
            $mw = if ($req.maxWidth) { [int]$req.maxWidth } else { 520 }
            $q = if ($req.quality) { [long]$req.quality } else { 56 }
            $b64 = $null
            if ($cachedCanvasHwnd -ne [IntPtr]::Zero) {
                $b64 = [EosWinHelper]::CaptureWindowToJpegBase64($cachedCanvasHwnd, $mw, $q)
            }
            if (-not $b64) {
                $state = Get-EosState
                if ($state.liveViewOpen) {
                    $cachedCanvasHwnd = $state.win.LiveViewCanvas
                    $b64 = [EosWinHelper]::CaptureWindowToJpegBase64($cachedCanvasHwnd, $mw, $q)
                } else {
                    $cachedCanvasHwnd = [IntPtr]::Zero
                }
            }
            if ($b64) {
                [Console]::Out.WriteLine('{"ok":true,"b64":"' + $b64 + '"}')
            } else {
                [Console]::Out.WriteLine('{"ok":false,"error":"Jendela Remote Live View di EOS Utility 3 belum dibuka."}')
            }
            [Console]::Out.Flush()
            continue
        }

        $state = Get-EosState
        if ($state.liveViewOpen) { $cachedCanvasHwnd = $state.win.LiveViewCanvas }

        if ($cmd -eq "status") {
            $resp = @{
                ok = $true
                running = $state.running
                liveViewOpen = $state.liveViewOpen
                remoteShootingOpen = $state.remoteShootingOpen
                shutterReady = $state.shutterReady
                cameraName = $state.cameraName
                canvasW = $state.canvasW
                canvasH = $state.canvasH
            }
            [Console]::Out.WriteLine(($resp | ConvertTo-Json -Compress))
        }
        elseif ($cmd -eq "liveview") {
            if (-not $state.liveViewOpen) {
                [Console]::Out.WriteLine('{"ok":false,"error":"Jendela Remote Live View di EOS Utility 3 belum dibuka."}')
            } else {
                $out = [string]$req.out
                $q = if ($req.quality) { [long]$req.quality } else { 78 }
                $captured = [EosWinHelper]::CaptureWindowToJpeg($state.win.LiveViewCanvas, $out, $q)
                if ($captured) {
                    [Console]::Out.WriteLine('{"ok":true}')
                } else {
                    [Console]::Out.WriteLine('{"ok":false,"error":"Gagal menangkap Live View. Jangan minimize jendela Remote Live View."}')
                }
            }
        }
        elseif ($cmd -eq "shoot") {
            if (-not $state.shutterReady) {
                [Console]::Out.WriteLine('{"ok":false,"error":"Jendela Remote Shooting EOS Utility 3 belum terbuka."}')
            } else {
                $ok = [EosWinHelper]::TriggerShutter($state.win)
                [Console]::Out.WriteLine((@{ ok = $ok } | ConvertTo-Json -Compress))
            }
        }
        else {
            [Console]::Out.WriteLine('{"ok":false,"error":"Unknown command"}')
        }
    } catch {
        $errMsg = ($_.Exception.Message -replace '"', "'")
        [Console]::Out.WriteLine('{"ok":false,"error":"' + $errMsg + '"}')
    }
    [Console]::Out.Flush()
}
