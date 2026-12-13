#!/usr/bin/env node
/**
 * Universal DSLR Camera Bridge Server (Zero Dependencies)
 *
 * Bridges a DSLR connected to a laptop (USB) with the iPad/Web Photobooth UI.
 *
 * Drivers (set via DSLR_DRIVER env var):
 *   - mock            : Simulates DSLR live view & capture (great for testing iPad <-> Laptop without DSLR yet)
 *   - digicamcontrol  : Windows — proxies to digiCamControl built-in Webserver (default http://127.0.0.1:5513)
 *   - gphoto2         : Linux / macOS — captures via gphoto2 CLI
 *
 * Usage examples:
 *   DSLR_DRIVER=mock node scripts/dslr-bridge-server.mjs
 *   DSLR_DRIVER=digicamcontrol DIGICAM_OUTPUT_DIR="C:\Users\user\Pictures\digiCamControl\Session1" node scripts/dslr-bridge-server.mjs
 *   DSLR_DRIVER=gphoto2 node scripts/dslr-bridge-server.mjs
 */

import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 4123);
const HOST = process.env.HOST || "0.0.0.0";
const DRIVER = (process.env.DSLR_DRIVER || "mock").toLowerCase();
const DIGICAM_URL = (process.env.DIGICAM_URL || "http://127.0.0.1:5513").replace(/\/+$/, "");
const DIGICAM_OUTPUT_DIR = process.env.DIGICAM_OUTPUT_DIR || "";
const BRIDGE_VERSION = "1.0.0";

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

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) raw = raw.slice(0, 1024 * 64);
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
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

// ── MOCK DRIVER (for testing without physical DSLR) ─────────────────────────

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

// ── DIGICAMCONTROL DRIVER (Windows) ─────────────────────────────────────────

async function checkDigiCamHealth() {
  try {
    const res = await fetch(`${DIGICAM_URL}/`, { signal: AbortSignal.timeout(2000) });
    return {
      ok: res.ok,
      connected: res.ok,
      cameraName: "DSLR (digiCamControl)",
      liveViewSupported: true,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      bridgeVersion: BRIDGE_VERSION,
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
      // Wait briefly for camera write flush to finish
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
      return {
        mimeType: "image/jpeg",
        buffer,
      };
    }
  }

  // Fallback: fetch latest preview image from digiCamControl webserver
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

// ── GPHOTO2 DRIVER (Linux / macOS) ──────────────────────────────────────────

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
        service: "Pointer Booth DSLR Camera Bridge",
        driver: DRIVER,
        version: BRIDGE_VERSION,
        hint: "Masukkan alamat ini ke menu 'Pengaturan Kamera & DSLR Bridge' pada website photobooth.",
        endpoints: {
          health: "/health",
          liveView: "/liveview.jpg",
          capture: "POST /capture",
        },
      });
      return;
    }

    if (req.method === "GET" && pathname === "/health") {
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

        sendJson(res, 400, { success: false, message: `Driver tidak dikenal: ${DRIVER}` });
      } finally {
        captureInFlight = false;
      }
      return;
    }

    sendJson(res, 404, { success: false, message: "Endpoint tidak ditemukan." });
  } catch (err) {
    console.error("[DSLR Bridge Error]", err);
    sendJson(res, 500, {
      success: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan di DSLR Bridge.",
    });
  }
});

server.listen(PORT, HOST, () => {
  const ips = getLocalLanIps();
  console.log("");
  console.log("=======================================================");
  console.log(`  POINTER BOOTH — DSLR Camera Bridge v${BRIDGE_VERSION}`);
  console.log(`  Driver : ${DRIVER}`);
  if (DRIVER === "digicamcontrol") {
    console.log(`  digiCam: ${DIGICAM_URL}`);
    if (DIGICAM_OUTPUT_DIR) {
      console.log(`  Folder : ${DIGICAM_OUTPUT_DIR}`);
    }
  }
  console.log("-------------------------------------------------------");
  console.log(`  Local  : http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`  LAN    : http://${ip}:${PORT}   <-- masukkan ini di iPad`);
  }
  console.log("=======================================================");
  console.log("");
});
