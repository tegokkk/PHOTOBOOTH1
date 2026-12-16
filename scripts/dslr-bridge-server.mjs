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
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { execFile, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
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
const EOS_OUTPUT_DIR =
  process.env.EOS_OUTPUT_DIR || path.join(os.homedir(), "Pictures");
const DIGICAM_URL = (process.env.DIGICAM_URL || "http://127.0.0.1:5513").replace(/\/+$/, "");
const DIGICAM_OUTPUT_DIR =
  process.env.DIGICAM_OUTPUT_DIR ||
  path.join(os.homedir(), "Pictures", "digiCamControl", "Session1");
const LOCAL_MODE = process.env.LOCAL_MODE === "1" || process.env.LOCAL_MODE === "true";
const BRIDGE_VERSION = "2.2.0";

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

// ── CANON EOS UTILITY 3 DRIVER (Windows — Native EOS R100 / R-Series / EOS) ─

let eosHelperProc = null;
let eosHelperReady = false;
let eosHelperQueue = Promise.resolve();
let eosPendingResolve = null;
let eosLineBuffer = "";
const EOS_LV_TMP_FILE = path.join(os.tmpdir(), "pointer-eos-liveview.jpg");

function startEosHelper() {
  if (eosHelperProc && !eosHelperProc.killed) return eosHelperProc;

  eosHelperReady = false;
  eosLineBuffer = "";
  const helperScript = path.join(__dirname, "eos-utility-helper.ps1");
  const proc = spawn(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", helperScript],
    {
      cwd: ROOT_DIR,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    }
  );

  proc.stdout.on("data", (chunk) => {
    eosLineBuffer += chunk.toString("utf8");
    let nl;
    while ((nl = eosLineBuffer.indexOf("\n")) !== -1) {
      const line = eosLineBuffer.slice(0, nl).trim();
      eosLineBuffer = eosLineBuffer.slice(nl + 1);
      if (!line) continue;
      let parsed = null;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      if (parsed.ready) {
        eosHelperReady = true;
        continue;
      }
      if (eosPendingResolve) {
        const resolve = eosPendingResolve;
        eosPendingResolve = null;
        resolve(parsed);
      }
    }
  });

  proc.stderr.on("data", (chunk) => {
    const msg = chunk.toString("utf8").trim();
    if (msg) console.error("[EOS Helper]", msg);
  });

  proc.on("exit", () => {
    eosHelperProc = null;
    eosHelperReady = false;
    if (eosPendingResolve) {
      const resolve = eosPendingResolve;
      eosPendingResolve = null;
      resolve({ ok: false, error: "EOS helper berhenti." });
    }
  });

  eosHelperProc = proc;
  return proc;
}

function sendEosCommand(payload, timeoutMs = 6000) {
  const run = async () => {
    const proc = startEosHelper();
    const waitStart = Date.now();
    while (!eosHelperReady && Date.now() - waitStart < 8000) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!eosHelperReady || !proc.stdin.writable) {
      return { ok: false, error: "EOS Utility helper belum siap." };
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (eosPendingResolve === done) {
          eosPendingResolve = null;
          resolve({ ok: false, error: "Timeout berkomunikasi dengan EOS Utility 3." });
        }
      }, timeoutMs);

      const done = (result) => {
        clearTimeout(timer);
        resolve(result);
      };

      eosPendingResolve = done;
      proc.stdin.write(
        (typeof payload === "string" ? payload : JSON.stringify(payload)) + "\n"
      );
    });
  };

  eosHelperQueue = eosHelperQueue.then(run, run);
  return eosHelperQueue;
}

function listJpegFilesRecursive(rootDir, maxDepth = 2) {
  const map = new Map();
  if (!rootDir || !fs.existsSync(rootDir)) return map;

  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxDepth) walk(full, depth + 1);
      } else if (entry.isFile() && /\.(jpe?g)$/i.test(entry.name)) {
        try {
          const stat = fs.statSync(full);
          map.set(full, { mtimeMs: stat.mtimeMs, size: stat.size });
        } catch {
          // ignore transient files
        }
      }
    }
  };

  walk(rootDir, 0);
  return map;
}

async function waitForNewFileRecursive(rootDir, beforeMap, timeoutMs = 15000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const afterMap = listJpegFilesRecursive(rootDir, 2);
    let newest = null;
    for (const [filePath, meta] of afterMap.entries()) {
      const prev = beforeMap.get(filePath);
      if (!prev || meta.mtimeMs > prev.mtimeMs || meta.size !== prev.size) {
        if (!newest || meta.mtimeMs > newest.mtimeMs) {
          newest = { filePath, mtimeMs: meta.mtimeMs, size: meta.size };
        }
      }
    }
    if (newest && newest.size > 10_000) {
      let lastSize = newest.size;
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 220));
        try {
          const st = fs.statSync(newest.filePath);
          if (st.size === lastSize && st.size > 10_000) {
            return newest.filePath;
          }
          lastSize = st.size;
        } catch {
          // keep waiting
        }
      }
      return newest.filePath;
    }
    await new Promise((r) => setTimeout(r, 220));
  }
  return null;
}

async function optimizeCaptureBuffer(filePath) {
  const rawBuf = fs.readFileSync(filePath);
  try {
    const sharp = require(path.join(ROOT_DIR, "backend", "node_modules", "sharp"));
    return await sharp(rawBuf)
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    return rawBuf;
  }
}

async function checkEosUtilityHealth() {
  const status = await sendEosCommand({ cmd: "status" }, 5000);
  if (!status?.ok || !status.running) {
    return {
      ok: true,
      connected: false,
      cameraName: null,
      liveViewSupported: false,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
      message:
        "Canon EOS Utility 3 belum terbuka. Buka EOS Utility 3 -> Remote Shooting -> Live View shoot.",
      ...getPrintCapabilities(),
    };
  }

  const ready = Boolean(status.liveViewOpen || status.remoteShootingOpen);
  return {
    ok: true,
    connected: ready,
    cameraName: status.cameraName || "Canon EOS (EOS Utility 3)",
    liveViewSupported: Boolean(status.liveViewOpen),
    liveViewMode: "mjpeg",
    liveViewPath: "/liveview.mjpg",
    capturePath: "/capture",
    bridgeVersion: BRIDGE_VERSION,
    message: ready
      ? undefined
      : "EOS Utility 3 terbuka, klik 'Remote Shooting' lalu 'Live View shoot.' agar siap memotret.",
    ...getPrintCapabilities(),
  };
}

async function liveViewEosUtility() {
  const res = await sendEosCommand(LOCAL_MODE ? "LV_HD" : "LV", 3000);
  if (!res?.ok || !res.b64) {
    throw new Error(res?.error || "Live View EOS Utility 3 tidak tersedia.");
  }
  return Buffer.from(res.b64, "base64");
}

async function captureEosUtility() {
  const beforeFiles = listJpegFilesRecursive(EOS_OUTPUT_DIR, 2);
  const trigger = await sendEosCommand({ cmd: "shoot" }, 5000);
  if (!trigger?.ok) {
    throw new Error(trigger?.error || "Gagal memicu shutter Canon EOS Utility 3.");
  }

  const newFile = await waitForNewFileRecursive(EOS_OUTPUT_DIR, beforeFiles, 15000);
  if (!newFile) {
    throw new Error(
      `Shutter terpicu, tetapi foto baru tidak muncul di ${EOS_OUTPUT_DIR}. Pastikan 'Save to computer' aktif di EOS Utility 3.`
    );
  }

  const buffer = await optimizeCaptureBuffer(newFile);
  return { mimeType: "image/jpeg", buffer, savedPath: newFile };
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
$doc.PrinterSettings.DefaultPageSettings.Landscape = $false
$doc.PrinterSettings.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$doc.DefaultPageSettings.Landscape = $false
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$currentPaper = $doc.DefaultPageSettings.PaperSize
$paper4R = $null
if ($null -ne $currentPaper -and $currentPaper.Width -ge 380 -and $currentPaper.Width -le 430 -and $currentPaper.Height -ge 560 -and $currentPaper.Height -le 630) {
  # Respect user's configured photo paper size in Printing Preferences (e.g. 4R 10x15cm, A6 105x148mm, or 100x148mm)
  $paper4R = $currentPaper
}
if ($null -eq $paper4R) {
  foreach ($ps in $doc.PrinterSettings.PaperSizes) {
    if ($ps.Width -ge 390 -and $ps.Width -le 415 -and $ps.Height -ge 590 -and $ps.Height -le 615) {
      $paper4R = $ps
      break
    }
  }
}
if ($null -eq $paper4R) {
  foreach ($ps in $doc.PrinterSettings.PaperSizes) {
    if ($ps.PaperName -match '4\s*x\s*6|4R|10\s*x\s*15|102\s*x\s*152|100\s*x\s*150') {
      $paper4R = $ps
      break
    }
  }
}
if ($null -eq $paper4R) {
  $paper4R = New-Object System.Drawing.Printing.PaperSize('4R', 400, 600)
}
$doc.PrinterSettings.DefaultPageSettings.PaperSize = $paper4R
$doc.DefaultPageSettings.PaperSize = $paper4R
$doc.add_QueryPageSettings({
  param($sender, $qe)
  $qe.PageSettings.Landscape = $false
  $qe.PageSettings.PaperSize = $paper4R
  $qe.PageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
})
$img = [System.Drawing.Image]::FromFile($FilePath)
try {
  $doc.add_PrintPage({
    param($sender, $e)
    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $e.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    # Use PrintableArea so non-borderless printers (HardMargin ~3mm) never clip edges,
    # while borderless 4R printers/drivers (HardMargin = 0) fill 100% edge-to-edge.
    $area = $e.PageSettings.PrintableArea
    $availW = [double]$area.Width
    $availH = [double]$area.Height
    $imgRatio = [double]$img.Width / [double]$img.Height
    $areaRatio = $availW / $availH

    if ($imgRatio -gt $areaRatio) {
      $drawW = $availW
      $drawH = $availW / $imgRatio
    } else {
      $drawH = $availH
      $drawW = $availH * $imgRatio
    }
    $drawX = [double]$area.X + (($availW - $drawW) / 2.0)
    $drawY = [double]$area.Y + (($availH - $drawH) / 2.0)

    Write-Output ("PAGE_INFO: Paper=" + $e.PageSettings.PaperSize.PaperName + " Bounds=" + $e.PageBounds + " Printable=" + $area + " Draw=" + [Math]::Round($drawX,1) + "," + [Math]::Round($drawY,1) + "," + [Math]::Round($drawW,1) + "x" + [Math]::Round($drawH,1))
    $destRect = New-Object System.Drawing.RectangleF([single]$drawX, [single]$drawY, [single]$drawW, [single]$drawH)
    $e.Graphics.DrawImage($img, $destRect)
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
    const pageInfo = stdout.match(/PAGE_INFO:(.+)/);
    if (pageInfo) {
      console.log("[Print]", pageInfo[1].trim());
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

// ── MJPEG LIVE VIEW STREAMER (Low-Latency, Backpressure-Aware) ──────────────

const mjpegClients = new Set();
let mjpegLoopRunning = false;
let lastGoodLiveViewJpeg = null;
const MJPEG_FRAME_INTERVAL_MS = LOCAL_MODE ? 40 : 120; // 25 FPS on local Wi-Fi, ~8 FPS over internet tunnel

function pushFrameToClient(client, jpegBuf) {
  if (client.res.writableEnded || client.res.destroyed) {
    mjpegClients.delete(client);
    return;
  }
  if (client.busy) return;
  client.busy = true;
  const header = Buffer.from(
    `--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegBuf.length}\r\n\r\n`,
    "ascii"
  );
  const footer = Buffer.from("\r\n", "ascii");
  const ok1 = client.res.write(header);
  const ok2 = client.res.write(jpegBuf);
  const ok3 = client.res.write(footer);
  if (ok1 && ok2 && ok3) {
    client.busy = false;
  } else {
    client.res.once("drain", () => {
      client.busy = false;
    });
  }
}

async function grabCurrentLiveViewJpeg() {
  if (DRIVER === "eosutility") {
    return liveViewEosUtility();
  }
  if (DRIVER === "digicamcontrol") {
    const lvRes = await fetch(`${DIGICAM_URL}/liveview.jpg?t=${Date.now()}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!lvRes.ok) throw new Error("Live view digiCamControl tidak aktif.");
    return Buffer.from(await lvRes.arrayBuffer());
  }
  if (DRIVER === "gphoto2") {
    return liveViewGphoto();
  }
  return null;
}

async function runMjpegPump() {
  if (mjpegLoopRunning) return;
  mjpegLoopRunning = true;

  try {
    let lastKeepAliveAt = Date.now();
    while (mjpegClients.size > 0) {
      const started = Date.now();
      if (!captureInFlight) {
        try {
          const jpegBuf = await grabCurrentLiveViewJpeg();
          if (jpegBuf && jpegBuf.length > 0) {
            lastGoodLiveViewJpeg = jpegBuf;
            lastKeepAliveAt = Date.now();
            for (const client of Array.from(mjpegClients)) {
              pushFrameToClient(client, jpegBuf);
            }
          }
        } catch {
          // Transient live view hiccup; wait briefly before next frame
          await new Promise((r) => setTimeout(r, 250));
        }
      } else if (lastGoodLiveViewJpeg && Date.now() - lastKeepAliveAt > 1200) {
        // Keep the tunnel MJPEG stream alive while the DSLR shutter is firing
        lastKeepAliveAt = Date.now();
        for (const client of Array.from(mjpegClients)) {
          pushFrameToClient(client, lastGoodLiveViewJpeg);
        }
      }

      const elapsed = Date.now() - started;
      const waitMs = Math.max(15, MJPEG_FRAME_INTERVAL_MS - elapsed);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  } finally {
    mjpegLoopRunning = false;
  }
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

      if (DRIVER === "eosutility") {
        const health = await checkEosUtilityHealth();
        sendJson(res, 200, health);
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

    if (req.method === "GET" && pathname === "/liveview.mjpg") {
      setCorsHeaders(res);
      res.writeHead(200, {
        "Content-Type": "multipart/x-mixed-replace; boundary=frame",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });

      const client = { res, busy: false };
      mjpegClients.add(client);

      // Immediately flush the last valid frame so Safari never shows a [?] placeholder while connecting
      if (lastGoodLiveViewJpeg) {
        pushFrameToClient(client, lastGoodLiveViewJpeg);
      }

      req.on("close", () => {
        mjpegClients.delete(client);
      });
      res.on("error", () => {
        mjpegClients.delete(client);
      });

      void runMjpegPump();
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

      if (DRIVER === "eosutility") {
        const buf = await liveViewEosUtility();
        setCorsHeaders(res);
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        res.end(buf);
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

        if (DRIVER === "eosutility") {
          const { mimeType, buffer, savedPath } = await captureEosUtility();
          console.log(`[EOS Capture] Sent ${Math.round(buffer.length / 1024)} KB from ${savedPath}`);
          setCorsHeaders(res);
          res.writeHead(200, { "Content-Type": mimeType });
          res.end(buffer);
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

// ── WEBSOCKET BINARY LIVE VIEW (RFC 6455, Zero Dependencies, iPad Safari Native) ─

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function parseWsClientFrames(buf, onMessage) {
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buf.length) break;
      payloadLen = buf.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buf.length) break;
      payloadLen = Number(buf.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buf.length) break;

    const mask = masked ? buf.subarray(cursor, cursor + 4) : null;
    cursor += maskLen;
    const payload = Buffer.from(buf.subarray(cursor, cursor + payloadLen));
    if (mask) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= mask[i % 4];
      }
    }
    offset = cursor + payloadLen;
    onMessage(opcode, payload);
  }
  return buf.subarray(offset);
}

server.on("upgrade", (req, socket) => {
  try {
    const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (parsed.pathname !== "/liveview.ws") {
      socket.destroy();
      return;
    }

    const key = req.headers["sec-websocket-key"];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash("sha1")
      .update(key + WS_MAGIC)
      .digest("base64");

    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        "",
      ].join("\r\n")
    );

    let closed = false;
    let credits = 0;
    let sending = false;
    let rxBuf = Buffer.alloc(0);

    const pumpWs = async () => {
      if (sending || closed) return;
      sending = true;
      try {
        while (!closed && credits > 0) {
          if (captureInFlight) {
            await new Promise((r) => setTimeout(r, 150));
            continue;
          }
          credits--;
          try {
            const jpegBuf = await grabCurrentLiveViewJpeg();
            if (closed || socket.destroyed) break;
            if (jpegBuf && jpegBuf.length > 0) {
              lastGoodLiveViewJpeg = jpegBuf;
              socket.write(encodeWsFrame(0x02, jpegBuf));
            }
          } catch {
            await new Promise((r) => setTimeout(r, 200));
          }
          await new Promise((r) => setTimeout(r, LOCAL_MODE ? 8 : 25));
        }
      } finally {
        sending = false;
      }
    };

    socket.on("data", (chunk) => {
      rxBuf = Buffer.concat([rxBuf, chunk]);
      rxBuf = parseWsClientFrames(rxBuf, (opcode, payload) => {
        if (opcode === 0x08) {
          closed = true;
          try {
            socket.write(encodeWsFrame(0x08, Buffer.alloc(0)));
          } catch {
            // ignore
          }
          socket.end();
        } else if (opcode === 0x09) {
          // Ping -> Pong
          try {
            socket.write(encodeWsFrame(0x0a, payload));
          } catch {
            // ignore
          }
        } else if (opcode === 0x01) {
          const text = payload.toString("utf8").trim();
          if (text === "next") {
            credits = Math.min(credits + 1, 4);
            void pumpWs();
          }
        }
      });
    });

    const onClose = () => {
      closed = true;
    };
    socket.on("close", onClose);
    socket.on("error", onClose);
  } catch {
    socket.destroy();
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
  if (DRIVER === "eosutility") {
    startEosHelper();
  }
});

process.on("exit", () => {
  if (eosHelperProc && !eosHelperProc.killed) {
    try {
      eosHelperProc.kill();
    } catch {
      // ignore
    }
  }
});
