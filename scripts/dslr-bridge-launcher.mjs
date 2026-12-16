#!/usr/bin/env node
/**
 * One-Click Auto-Connect DSLR Bridge Launcher
 *
 * 1. Starts the local DSLR bridge server (port 4123).
 * 2. Starts Cloudflare Quick Tunnel to expose it over HTTPS.
 * 3. Automatically registers the HTTPS tunnel URL with the deployed Photobooth web app
 *    so the iPad connects automatically with ZERO copy-pasting.
 * 4. Sends a heartbeat every 90s and unregisters cleanly on exit.
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const PORT = Number(process.env.PORT || 4123);
const DEFAULT_WEB_URL = "https://photobooth1-swart.vercel.app";
const HEARTBEAT_INTERVAL_MS = 90_000;

function loadEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line
      .slice(eqIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    result[key] = val;
  }
  return result;
}

const frontendEnv = loadEnvFile(path.join(ROOT_DIR, "frontend", ".env"));
const BOOTH_WEB_URL = (
  process.env.BOOTH_WEB_URL ||
  frontendEnv.BOOTH_WEB_URL ||
  DEFAULT_WEB_URL
).replace(/\/+$/, "");

let operatorPin =
  process.env.OPERATOR_PIN ||
  process.env.NEXT_PUBLIC_OPERATOR_PIN ||
  frontendEnv.NEXT_PUBLIC_OPERATOR_PIN ||
  "0606";

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function findCloudflaredBinary() {
  const candidates = [
    process.env.CLOUDFLARED_PATH,
    "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
    "C:\\Program Files\\cloudflared\\cloudflared.exe",
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Links", "cloudflared.exe")
      : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return "cloudflared";
}

async function waitForLocalBridge(timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/health`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        return await res.json().catch(() => ({ ok: true }));
      }
    } catch {
      // keep waiting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server DSLR Bridge lokal gagal berjalan di port " + PORT);
}

async function registerWithWeb({ bridgeUrl, driver, cameraName }) {
  const res = await fetch(`${BOOTH_WEB_URL}/api/bridge/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pin: operatorPin,
      bridgeUrl,
      driver,
      cameraName,
      ttlSeconds: 300,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok && data.success !== false, data };
}

async function unregisterWithWeb() {
  try {
    await fetch(`${BOOTH_WEB_URL}/api/bridge/register`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: operatorPin }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // best-effort cleanup
  }
}

async function main() {
  console.log("=========================================================");
  console.log("  POINTER BOOTH - UNIFIED BRIDGE (DSLR + AUTO-PRINT 4R)");
  console.log("=========================================================");
  console.log("");

  let driver = (process.env.DSLR_DRIVER || "").toLowerCase();
  if (!driver) {
    console.log("1. Pilih mode KAMERA:");
    console.log("   [1] Canon EOS Utility 3 (Canon EOS R100 / R50 / R-Series & DSLR Canon)");
    console.log("   [2] digiCamControl (Nikon / Sony / DSLR Canon lama)");
    console.log("   [3] Mode Simulasi DSLR (Tes tanpa kamera)");
    console.log("   [4] Tanpa DSLR (Kamera pakai iPad, Laptop khusus Printer)");
    console.log("");
    const choice = await ask("   Ketik 1, 2, 3, atau 4 lalu Enter [default 1]: ");
    driver =
      choice === "2"
        ? "digicamcontrol"
        : choice === "3"
        ? "mock"
        : choice === "4"
        ? "none"
        : "eosutility";
  }

  let printDriver = (process.env.PRINT_DRIVER || "").toLowerCase();
  if (!printDriver) {
    console.log("");
    console.log("2. Pilih mode PRINTER 4R:");
    console.log("   [1] Auto-Print ke Printer Default Windows (USB)");
    console.log("   [2] Mode Simulasi Print (Simpan file 4R ke folder prints/)");
    console.log("");
    const printChoice = await ask("   Ketik 1 atau 2 lalu Enter [default 1]: ");
    printDriver = printChoice === "2" ? "mock" : process.platform === "win32" ? "windows" : "cups";
  }

  console.log("");
  console.log(`> Menjalankan Unified Bridge lokal (kamera: ${driver}, printer: ${printDriver})...`);

  const bridgeProc = spawn(
    process.execPath,
    [path.join(ROOT_DIR, "scripts", "dslr-bridge-server.mjs")],
    {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        DSLR_DRIVER: driver,
        PRINT_DRIVER: printDriver,
        PORT: String(PORT),
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  bridgeProc.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error("[Bridge]", msg);
  });

  const localHealth = await waitForLocalBridge();
  const cameraName =
    driver === "none"
      ? "Kamera iPad (Laptop Khusus Printer)"
      : localHealth?.cameraName ||
        (driver === "mock" ? "DSLR Mock Simulator" : "DSLR Bridge");
  const printerName = localHealth?.printerName || "Printer Default Laptop";
  console.log(`> Bridge lokal aktif (Kamera: ${cameraName} | Printer: ${printerName}).`);
  console.log("> Membuka HTTPS Tunnel (tunggu 3-5 detik)...");

  const cfBin = findCloudflaredBinary();
  const tunnelProc = spawn(
    cfBin,
    ["tunnel", "--url", `http://localhost:${PORT}`, "--no-autoupdate"],
    {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let registeredUrl = null;
  let heartbeatTimer = null;
  let shuttingDown = false;

  const cleanup = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log("\n> Menutup DSLR Bridge dan memutus Auto-Connect...");
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (registeredUrl) {
      await unregisterWithWeb();
    }
    try {
      tunnelProc.kill();
    } catch {
      // ignore
    }
    try {
      bridgeProc.kill();
    } catch {
      // ignore
    }
    process.exit(0);
  };

  process.on("SIGINT", () => void cleanup());
  process.on("SIGTERM", () => void cleanup());

  const handleTunnelOutput = async (chunk) => {
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (!match || registeredUrl) return;

    const tunnelUrl = match[0];
    registeredUrl = tunnelUrl;

    console.log(`> Tunnel HTTPS siap: ${tunnelUrl}`);
    console.log(`> Mendaftarkan otomatis ke ${BOOTH_WEB_URL}...`);

    try {
      let reg = await registerWithWeb({ bridgeUrl: tunnelUrl, driver, cameraName });

      if (reg.status === 401) {
        console.log("\n[!] PIN operator di server web berbeda dari default lokal.");
        const manualPin = await ask("Masukkan PIN operator yang dipakai di web Vercel: ");
        if (manualPin) {
          operatorPin = manualPin;
          reg = await registerWithWeb({ bridgeUrl: tunnelUrl, driver, cameraName });
        }
      }

      if (reg.ok) {
        console.log("");
        console.log("=========================================================");
        console.log("  SIAP DIPAKAI! iPad OTOMATIS TERHUBUNG KE LAPTOP BOOTH");
        console.log("---------------------------------------------------------");
        console.log(`  Web iPad : ${BOOTH_WEB_URL}`);
        console.log(`  Kamera   : ${cameraName}`);
        console.log(`  Printer  : ${printerName}`);
        console.log("  Status   : AUTO-CONNECT AKTIF (TIDAK PERLU COPAS LINK)");
        console.log("=========================================================");
        console.log("  Biarkan jendela ini terbuka selama acara berlangsung.");
        console.log("  Tekan Ctrl+C atau tutup jendela jika sudah selesai.");
        console.log("");

        heartbeatTimer = setInterval(async () => {
          try {
            const latestHealth = await waitForLocalBridge(3000).catch(() => localHealth);
            await registerWithWeb({
              bridgeUrl: tunnelUrl,
              driver,
              cameraName: latestHealth?.cameraName || cameraName,
            });
          } catch {
            // retry on next interval
          }
        }, HEARTBEAT_INTERVAL_MS);
      } else {
        console.error(
          `[!] Gagal mendaftar otomatis (${reg.status}): ${reg.data?.message || "cek koneksi internet"}`
        );
        console.log(`    Kamu masih bisa tempel manual link ini di iPad: ${tunnelUrl}`);
      }
    } catch (err) {
      console.error("[!] Gagal menghubungi server web:", err instanceof Error ? err.message : err);
      console.log(`    Kamu masih bisa tempel manual link ini di iPad: ${tunnelUrl}`);
    }
  };

  tunnelProc.stdout.on("data", (c) => void handleTunnelOutput(c));
  tunnelProc.stderr.on("data", (c) => void handleTunnelOutput(c));

  tunnelProc.on("error", (err) => {
    console.error("[ERROR] Gagal menjalankan cloudflared:", err.message);
    console.error("Pastikan cloudflared sudah terpasang di laptop ini.");
    void cleanup();
  });

  tunnelProc.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[!] Cloudflare Tunnel berhenti (code ${code}).`);
      void cleanup();
    }
  });
}

main().catch((err) => {
  console.error("[ERROR]", err instanceof Error ? err.message : err);
  process.exit(1);
});
