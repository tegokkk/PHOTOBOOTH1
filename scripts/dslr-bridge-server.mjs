#!/usr/bin/env node
/**
 * Unified Booth Bridge Server (DSLR Camera + USB 4R Print Bridge — Zero Dependencies)
 *
 * Bridges a laptop (DSLR via USB + Photo Printer via USB) with the iPad/Web Photobooth UI.
 *
 * Camera Drivers (DSLR_DRIVER):
 *   - mock            : Simulates DSLR live view & capture (testing without DSLR)
 *   - digicamcontrol  : Windows — proxies to digiCamControl built-in Webserver (default http://127.0.0.1:5513)
 *   - gphoto2         : Linux / macOS — captures via gphoto2 CLI
 *   - none            : Camera disabled on laptop (iPad uses its own camera; laptop handles printing only)
 *
 * Print Drivers (PRINT_DRIVER):
 *   - windows         : Direct 4R borderless printing to Windows Printer via built-in .NET PrintDocument
 *   - cups            : Linux / macOS printing via `lp`
 *   - mock            : Saves 4R JPEG to ./prints/ without sending to physical printer
 *   - none            : Disables remote printing (iPad uses Browser/AirPrint dialog)
 */

import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const PORT = Number(process.env.PORT || 4123);
const HOST = process.env.HOST || "0.0.0.0";
const DRIVER = (process.env.DSLR_DRIVER || "mock").toLowerCase();
const PRINT_DRIVER = (
  process.env.PRINT_DRIVER || (process.platform === "win32" ? "windows" : "mock")
).toLowerCase();
const PRINTER_NAME = (process.env.PRINTER_NAME || "").trim();
const PRINT_ARCHIVE_DIR =
  process.env.PRINT_ARCHIVE_DIR || path.join(ROOT_DIR, "prints");
const DIGICAM_URL = (process.env.DIGICAM_URL || "http://127.0.0.1:5513").replace(/\/+$/, "");
const DIGICAM_OUTPUT_DIR = process.env.DIGICAM_OUTPUT_DIR || "";
const BRIDGE_VERSION = "2.0.0";

const MAX_PRINT_BODY_BYTES = 25 * 1024 * 1024;
const completedPrintJobs = new Set();

let captureInFlight = false;
let mockShotCount = 0;

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let exceeded = false;

    req.on("data", (chunk) => {
      if (exceeded) return;
      total += chunk.length;
      if (total > maxBytes) {
        exceeded = true;
        reject(Object.assign(new Error("Payload terlalu besar."), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (exceeded) return;
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Format JSON tidak valid."), { statusCode: 400 }));
      }
    });

    req.on("error", () => resolve({}));
  });
}

function getLocalLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      if (net.family === "IPv4" && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function getPrintCapabilities() {
  const printSupported = PRINT_DRIVER !== "none";
  return {
    printSupported,
    printDriver: PRINT_DRIVER,
    printPath: "/print",
    printerName: !printSupported
      ? null
      : PRINT_DRIVER === "mock"
      ? "Printer Simulasi (Arsip prints/)"
      : PRINTER_NAME || "Printer Default Laptop",
  };
}

// ── MOCK CAMERA DRIVER ──────────────────────────────────────────────────────

function buildMockSvg(label, subtitle, accent = "#CCFF00") {
  const now = new Date().toLocaleTimeString("id-ID", { hour12: false });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#001A99"/>
      <stop offset="100%" stop-color="#0038FF"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="1200" fill="url(#bg)"/>
  <circle cx="800" cy="540" r="240" fill="none" stroke="${accent}" stroke-width="10" stroke-dasharray="22 14"/>
  <circle cx="800" cy="540" r="140" fill="rgba(255,255,255,0.12)"/>
  <text x="800" y="525" text-anchor="middle" fill="#FFFFFF" font-family="Arial, sans-serif" font-weight="900" font-size="64">${label}</text>
  <text x="800" y="600" text-anchor="middle" fill="${accent}" font-family="monospace" font-weight="700" font-size="38">${subtitle}</text>
  <text x="800" y="1090" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-family="monospace" font-size="32">DSLR BRIDGE MOCK · ${now}</text>
</svg>`;
}

// ── DIGICAMCONTROL CAMERA DRIVER (Windows) ──────────────────────────────────

async function checkDigiCamHealth() {
  try {
    const res = await fetch(`${DIGICAM_URL}/`, { signal: AbortSignal.timeout(2000) });
    return {
      ok: true,
      connected: res.ok,
      cameraName: res.ok ? "DSLR (digiCamControl)" : null,
      liveViewSupported: res.ok,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
      ...getPrintCapabilities(),
    };
  } catch {
    return {
      ok: true,
      connected: false,
      cameraName: null,
      liveViewSupported: false,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
      message: `digiCamControl Webserver tidak merespons di ${DIGICAM_URL}. Aktifkan Settings -> Webserver di digiCamControl.`,
      ...getPrintCapabilities(),
    };
  }
}

function listJpegFiles(dir) {
  if (!dir || !fs.existsSync(dir)) return new Map();
  const entries = fs.readdirSync(dir);
  const map = new Map();
  for (const name of entries) {
    if (!/\.(jpe?g)$/i.test(name)) continue;
    const full = path.join(dir, name);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile()) map.set(full, stat.mtimeMs);
    } catch {
      // ignore transient files
    }
  }
  return map;
}

async function waitForNewFile(dir, beforeMap, timeoutMs = 12000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const afterMap = listJpegFiles(dir);
    let newest = null;
    for (const [filePath, mtimeMs] of afterMap.entries()) {
      const prevMtime = beforeMap.get(filePath);
      if (prevMtime === undefined || mtimeMs > prevMtime) {
        if (!newest || mtimeMs > newest.mtimeMs) {
          newest = { filePath, mtimeMs };
        }
      }
    }
    if (newest) {
      await new Promise((r) => setTimeout(r, 350));
      return newest.filePath;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

async function captureDigiCam() {
  const beforeFiles = DIGICAM_OUTPUT_DIR ? listJpegFiles(DIGICAM_OUTPUT_DIR) : null;

  const triggerRes = await fetch(`${DIGICAM_URL}/?CMD=Capture`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!triggerRes.ok) {
    throw new Error(`digiCamControl gagal memicu shutter (HTTP ${triggerRes.status}).`);
  }

  if (DIGICAM_OUTPUT_DIR && beforeFiles) {
    const newFile = await waitForNewFile(DIGICAM_OUTPUT_DIR, beforeFiles);
    if (newFile) {
      const buffer = fs.readFileSync(newFile);
      return { mimeType: "image/jpeg", buffer };
    }
  }

  await new Promise((r) => setTimeout(r, 1200));
  const previewRes = await fetch(`${DIGICAM_URL}/preview.jpg?t=${Date.now()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!previewRes.ok) {
    throw new Error("Foto terjepret, tetapi preview gagal diambil dari digiCamControl.");
  }
  const arrayBuffer = await previewRes.arrayBuffer();
  return {
    mimeType: previewRes.headers.get("content-type") || "image/jpeg",
    buffer: Buffer.from(arrayBuffer),
  };
}

// ── GPHOTO2 CAMERA DRIVER (Linux / macOS) ───────────────────────────────────

async function checkGphotoHealth() {
  try {
    const { stdout } = await execFileAsync("gphoto2", ["--auto-detect"], { timeout: 3000 });
    const lines = stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("Model") && !l.startsWith("---"));
    const detected = lines[0]?.split(/\s{2,}/)[0] || null;
    return {
      ok: true,
      connected: Boolean(detected),
      cameraName: detected,
      liveViewSupported: Boolean(detected),
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
      message: detected ? undefined : "Tidak ada kamera DSLR yang terdeteksi oleh gphoto2.",
      ...getPrintCapabilities(),
    };
  } catch {
    return {
      ok: true,
      connected: false,
      cameraName: null,
      liveViewSupported: false,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
      message: "gphoto2 belum terpasang atau kamera belum terhubung.",
      ...getPrintCapabilities(),
    };
  }
}

async function captureGphoto() {
  const tmpFile = path.join(os.tmpdir(), `dslr-capture-${Date.now()}.jpg`);
  try {
    await execFileAsync(
      "gphoto2",
      ["--capture-image-and-download", "--force-overwrite", "--filename", tmpFile],
      { timeout: 18000 }
    );
    const buffer = fs.readFileSync(tmpFile);
    return { mimeType: "image/jpeg", buffer };
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

async function liveViewGphoto() {
  const tmpFile = path.join(os.tmpdir(), `dslr-preview-${Date.now()}.jpg`);
  try {
    await execFileAsync(
      "gphoto2",
      ["--capture-preview", "--force-overwrite", "--filename", tmpFile],
      { timeout: 5000 }
    );
    return fs.readFileSync(tmpFile);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

// ── PRINT ENGINE (4R Borderless: Windows / CUPS / Mock) ─────────────────────

function decodeDataUrl(dataUrl) {
  const match = String(dataUrl || "").match(/^data:(image\/(jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) {
    throw Object.assign(new Error("Format gambar cetak harus berupa data URL JPEG/PNG."), {
      statusCode: 400,
    });
  }
  const subtype = match[2].toLowerCase();
  const ext = subtype === "png" ? "png" : subtype === "webp" ? "webp" : "jpg";
  return {
    ext,
    buffer: Buffer.from(match[3], "base64"),
  };
}

function savePrintArchive(jobId, ext, buffer) {
  fs.mkdirSync(PRINT_ARCHIVE_DIR, { recursive: true });
  const safeId = String(jobId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(PRINT_ARCHIVE_DIR, `4R-${stamp}-${safeId}.${ext}`);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

async function printFileWindows(filePath, copies, printerName) {
  const psScript = `
param([string]$FilePath, [int]$Copies, [string]$PrinterName)
Add-Type -AssemblyName System.Drawing
$doc = New-Object System.Drawing.Printing.PrintDocument
if ($PrinterName) {
  $doc.PrinterSettings.PrinterName = $PrinterName
}
if (-not $doc.PrinterSettings.IsValid) {
  throw ("Printer tidak ditemukan atau tidak valid: " + $doc.PrinterSettings.PrinterName)
}
$doc.PrinterSettings.Copies = [int16][Math]::Max(1, [Math]::Min(10, $Copies))
$doc.DefaultPageSettings.Landscape = $false
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$paper4R = $null
foreach ($ps in $doc.PrinterSettings.PaperSizes) {
  if (($ps.Width -ge 390 -and $ps.Width -le 415 -and $ps.Height -ge 590 -and $ps.Height -le 615) -or ($ps.PaperName -match '4x6|4R|10x15|102x152')) {
    $paper4R = $ps
    break
  }
}
if ($null -ne $paper4R) {
  $doc.DefaultPageSettings.PaperSize = $paper4R
} else {
  $doc.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize('4R', 400, 600)
}
$img = [System.Drawing.Image]::FromFile($FilePath)
try {
  $doc.add_PrintPage({
    param($sender, $e)
    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $bounds = $e.PageBounds
    $e.Graphics.DrawImage($img, $bounds)
    $e.HasMorePages = $false
  })
  $doc.Print()
  Write-Output ("PRINTED:" + $doc.PrinterSettings.PrinterName)
} finally {
  $img.Dispose()
  $doc.Dispose()
}
`;

  const scriptFile = path.join(os.tmpdir(), `pointer-print-${Date.now()}.ps1`);
  fs.writeFileSync(scriptFile, psScript, "utf8");
  try {
    const { stdout, stderr } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptFile,
        "-FilePath",
        filePath,
        "-Copies",
        String(copies),
        "-PrinterName",
        printerName || "",
      ],
      { timeout: 30_000 }
    );
    if (stderr && stderr.trim()) {
      console.warn("[Print stderr]", stderr.trim());
    }
    const match = stdout.match(/PRINTED:(.+)/);
    return match ? match[1].trim() : printerName || "Printer Default Windows";
  } catch (err) {
    const detail =
      err?.stderr?.toString().trim() ||
      err?.message ||
      "Gagal mengirim dokumen ke printer Windows.";
    throw new Error(detail);
  } finally {
    if (fs.existsSync(scriptFile)) {
      fs.unlinkSync(scriptFile);
    }
  }
}

async function printFileCups(filePath, copies, printerName) {
  const args = ["-n", String(copies), "-o", "media=4x6", "-o", "fit-to-page"];
  if (printerName) {
    args.push("-d", printerName);
  }
  args.push(filePath);
  await execFileAsync("lp", args, { timeout: 25_000 });
  return printerName || "Default CUPS Printer";
}

async function handlePrintJob(body) {
  if (PRINT_DRIVER === "none") {
    throw Object.assign(new Error("Print Bridge dinonaktifkan pada laptop ini."), {
      statusCode: 503,
    });
  }

  const jobId = String(body.jobId || `job-${Date.now()}`).trim();
  if (completedPrintJobs.has(jobId)) {
    return {
      success: true,
      duplicate: true,
      jobId,
      message: "Pekerjaan cetak sudah diproses sebelumnya.",
    };
  }

  const copies = Math.max(1, Math.min(10, Number(body.copies) || 1));
  const { ext, buffer } = decodeDataUrl(body.imageDataUrl);
  const archivedPath = savePrintArchive(jobId, ext, buffer);

  let usedPrinter = getPrintCapabilities().printerName;
  if (PRINT_DRIVER === "mock") {
    console.log(`[Print Mock] Saved ${copies}x 4R (${body.frameName || "Frame"}) -> ${archivedPath}`);
  } else if (PRINT_DRIVER === "windows") {
    usedPrinter = await printFileWindows(archivedPath, copies, PRINTER_NAME);
    console.log(`[Print Windows] Sent ${copies}x 4R to "${usedPrinter}" (${archivedPath})`);
  } else if (PRINT_DRIVER === "cups") {
    usedPrinter = await printFileCups(archivedPath, copies, PRINTER_NAME);
    console.log(`[Print CUPS] Sent ${copies}x 4R to "${usedPrinter}" (${archivedPath})`);
  } else {
    throw new Error(`Print driver tidak dikenal: ${PRINT_DRIVER}`);
  }

  completedPrintJobs.add(jobId);
  if (completedPrintJobs.size > 200) {
    const oldest = completedPrintJobs.values().next().value;
    completedPrintJobs.delete(oldest);
  }

  return {
    success: true,
    jobId,
    copies,
    printerName: usedPrinter,
    archivedPath,
  };
}

// ── HTTP SERVER ─────────────────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    sendJson(res, 400, { success: false, message: "Bad request" });
    return;
  }

  if (req.method === "OPTIONS") {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = parsedUrl.pathname;

  try {
    if (req.method === "GET" && pathname === "/") {
      sendJson(res, 200, {
        ok: true,
        service: "Pointer Booth Unified Bridge (DSLR + Print 4R)",
        driver: DRIVER,
        ...getPrintCapabilities(),
        version: BRIDGE_VERSION,
        endpoints: {
          health: "/health",
          liveView: "/liveview.jpg",
          capture: "POST /capture",
          print: "POST /print",
        },
      });
      return;
    }

    if (req.method === "GET" && pathname === "/health") {
      if (DRIVER === "none") {
        sendJson(res, 200, {
          ok: true,
          connected: false,
          cameraName: null,
          liveViewSupported: false,
          liveViewMode: "snapshot",
          liveViewPath: "/liveview.jpg",
          capturePath: "/capture",
          bridgeVersion: BRIDGE_VERSION,
          message: "Mode Print-Only aktif (kamera menggunakan kamera bawaan iPad).",
          ...getPrintCapabilities(),
        });
        return;
      }

      if (DRIVER === "mock") {
        sendJson(res, 200, {
          ok: true,
          connected: true,
          cameraName: "DSLR Mock Simulator",
          liveViewSupported: true,
          liveViewMode: "snapshot",
          liveViewPath: "/liveview.jpg",
          capturePath: "/capture",
          bridgeVersion: BRIDGE_VERSION,
          ...getPrintCapabilities(),
        });
        return;
      }

      if (DRIVER === "digicamcontrol") {
        const health = await checkDigiCamHealth();
        sendJson(res, 200, health);
        return;
      }

      if (DRIVER === "gphoto2") {
        const health = await checkGphotoHealth();
        sendJson(res, 200, health);
        return;
      }

      sendJson(res, 400, {
        ok: false,
        connected: false,
        message: `Driver DSLR tidak dikenal: ${DRIVER}`,
        ...getPrintCapabilities(),
      });
      return;
    }

    if (req.method === "GET" && pathname === "/liveview.jpg") {
      if (captureInFlight) {
        sendJson(res, 503, { success: false, message: "Kamera sedang memotret..." });
        return;
      }

      if (DRIVER === "mock") {
        const svg = buildMockSvg("LIVE VIEW DSLR", "Siap memotret pose terbaik!");
        setCorsHeaders(res);
        res.writeHead(200, { "Content-Type": "image/svg+xml; charset=utf-8" });
        res.end(svg);
        return;
      }

      if (DRIVER === "digicamcontrol") {
        const lvRes = await fetch(`${DIGICAM_URL}/liveview.jpg?t=${Date.now()}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (!lvRes.ok) {
          sendJson(res, 502, { success: false, message: "Live view digiCamControl tidak aktif." });
          return;
        }
        const buf = Buffer.from(await lvRes.arrayBuffer());
        setCorsHeaders(res);
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(buf);
        return;
      }

      if (DRIVER === "gphoto2") {
        const buf = await liveViewGphoto();
        setCorsHeaders(res);
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(buf);
        return;
      }

      sendJson(res, 404, { success: false, message: "Live view tidak aktif." });
      return;
    }

    if (req.method === "POST" && pathname === "/capture") {
      if (captureInFlight) {
        sendJson(res, 409, { success: false, message: "DSLR sedang memproses foto sebelumnya." });
        return;
      }

      captureInFlight = true;
      try {
        const body = await readJsonBody(req);
        const slotLabel =
          typeof body.slotIndex === "number" ? `POSE ${body.slotIndex + 1}` : "HASIL FOTO";

        if (DRIVER === "mock") {
          mockShotCount += 1;
          await new Promise((r) => setTimeout(r, 650));
          const svg = buildMockSvg(
            `DSLR SHOT #${mockShotCount}`,
            `${slotLabel} · FULL RESOLUTION`,
            "#CCFF00"
          );
          const base64 = Buffer.from(svg, "utf8").toString("base64");
          sendJson(res, 200, {
            success: true,
            cameraName: "DSLR Mock Simulator",
            imageDataUrl: `data:image/svg+xml;base64,${base64}`,
            width: 1600,
            height: 1200,
          });
          return;
        }

        if (DRIVER === "digicamcontrol") {
          const { mimeType, buffer } = await captureDigiCam();
          sendJson(res, 200, {
            success: true,
            cameraName: "DSLR (digiCamControl)",
            imageDataUrl: `data:${mimeType};base64,${buffer.toString("base64")}`,
          });
          return;
        }

        if (DRIVER === "gphoto2") {
          const { mimeType, buffer } = await captureGphoto();
          sendJson(res, 200, {
            success: true,
            cameraName: "DSLR (gphoto2)",
            imageDataUrl: `data:${mimeType};base64,${buffer.toString("base64")}`,
          });
          return;
        }

        sendJson(res, 400, { success: false, message: `Driver kamera tidak mendukung capture: ${DRIVER}` });
      } finally {
        captureInFlight = false;
      }
      return;
    }

    if (req.method === "POST" && pathname === "/print") {
      const body = await readJsonBody(req, MAX_PRINT_BODY_BYTES);
      const result = await handlePrintJob(body);
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { success: false, message: "Endpoint tidak ditemukan." });
  } catch (err) {
    console.error("[Booth Bridge Error]", err);
    const statusCode =
      err && typeof err === "object" && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    sendJson(res, statusCode, {
      success: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan di Booth Bridge.",
    });
  }
});

server.listen(PORT, HOST, () => {
  const ips = getLocalLanIps();
  const printInfo = getPrintCapabilities();
  console.log("");
  console.log("=======================================================");
  console.log(`  POINTER BOOTH — Unified Bridge v${BRIDGE_VERSION}`);
  console.log(`  Kamera : ${DRIVER}`);
  console.log(`  Printer: ${printInfo.printerName || "Nonaktif"} (${printInfo.printDriver})`);
  if (DRIVER === "digicamcontrol") {
    console.log(`  digiCam: ${DIGICAM_URL}`);
    if (DIGICAM_OUTPUT_DIR) {
      console.log(`  Folder : ${DIGICAM_OUTPUT_DIR}`);
    }
  }
  console.log("-------------------------------------------------------");
  console.log(`  Local  : http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`  LAN    : http://${ip}:${PORT}`);
  }
  console.log("=======================================================");
  console.log("");
});
