#!/usr/bin/env node
/**
 * One-Click Auto-Connect Unified Booth Bridge Launcher
 * (Canon EOS Utility 3 / digiCamControl / Mock + Windows USB 4R Auto-Print)
 *
 * 1. Starts the local bridge server (port 4123).
 * 2. Opens an HTTPS tunnel with automatic live health verification & fallback:
 *      Cloudflare Quick Tunnel (HTTP/2) -> Serveo SSH -> localhost.run SSH
 *    Only registers a URL AFTER confirming `GET <tunnelUrl>/health` returns 200 OK!
 * 3. Automatically registers the verified HTTPS URL with the deployed Photobooth web app
 *    so the iPad connects automatically with ZERO copy-pasting.
 * 4. Sends a heartbeat every 90s and unregisters cleanly on exit.
 */

import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Prefer IPv4 first so Node fetch() never stalls on ISP IPv6 blackholes
dns.setDefaultResultOrder("ipv4first");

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
  throw new Error("Server Bridge lokal gagal berjalan di port " + PORT);
}

async function verifyPublicTunnelHealth(tunnelUrl, attempts = 4, delayMs = 2000) {
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, delayMs));
    try {
      const res = await fetch(`${tunnelUrl}/health`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.ok) return true;
      }
    } catch {
      // retry
    }
  }
  return false;
}

function startTunnelProvider({ name, command, args, urlRegex, initialDelayMs = 2000, verifyAttempts = 4 }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let detectedUrl = null;
    const proc = spawn(command, args, {
      cwd: ROOT_DIR,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const fail = (reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        proc.kill();
      } catch {
        // ignore
      }
      reject(new Error(`${name}: ${reason}`));
    };

    const timeout = setTimeout(() => fail("timeout membuat tunnel"), 30_000);

    const onOutput = async (chunk) => {
      if (settled || detectedUrl) return;
      const text = chunk.toString("utf8");
      const match = text.match(urlRegex);
      if (!match) return;

      detectedUrl = match[0].replace(/\/+$/, "");
      console.log(`> [${name}] URL didapat: ${detectedUrl} — memverifikasi koneksi...`);
      await new Promise((r) => setTimeout(r, initialDelayMs));

      const reachable = await verifyPublicTunnelHealth(detectedUrl, verifyAttempts, 2000);
      if (settled) return;
      if (reachable) {
        settled = true;
        clearTimeout(timeout);
        resolve({ proc, tunnelUrl: detectedUrl, providerName: name });
      } else {
        fail("URL tidak dapat dijangkau (DNS/firewall)");
      }
    };

    proc.stdout.on("data", (c) => void onOutput(c));
    proc.stderr.on("data", (c) => void onOutput(c));
    proc.on("error", (err) => fail(err.message));
    proc.on("exit", (code) => {
      if (!settled) fail(`berhenti dengan kode ${code}`);
    });
  });
}

async function openVerifiedHttpsTunnel() {
  const cfBin = findCloudflaredBinary();
  const providers = [
    {
      name: "Serveo HTTPS",
      command: "ssh",
      args: [
        "-o",
        "StrictHostKeyChecking=no",
        "-o",
        "ServerAliveInterval=30",
        "-o",
        "ExitOnForwardFailure=yes",
        "-R",
        `80:127.0.0.1:${PORT}`,
        "serveo.net",
      ],
      urlRegex: /https:\/\/[a-z0-9.-]+\.serveousercontent\.com/i,
      initialDelayMs: 1200,
      verifyAttempts: 3,
    },
    {
      name: "Cloudflare Tunnel",
      command: cfBin,
      args: ["tunnel", "--protocol", "http2", "--url", `http://127.0.0.1:${PORT}`, "--no-autoupdate"],
      urlRegex: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
      initialDelayMs: 4000,
      verifyAttempts: 3,
    },
    {
      name: "localhost.run HTTPS",
      command: "ssh",
      args: [
        "-o",
        "StrictHostKeyChecking=no",
        "-o",
        "ServerAliveInterval=30",
        "-R",
        `80:127.0.0.1:${PORT}`,
        "nokey@localhost.run",
      ],
      urlRegex: /https:\/\/[a-z0-9.-]+\.lhr\.life/i,
      initialDelayMs: 2500,
      verifyAttempts: 3,
    },
  ];

  // Allow forcing Cloudflare first if user prefers via TUNNEL_PROVIDER=cloudflare
  if ((process.env.TUNNEL_PROVIDER || "").toLowerCase() === "cloudflare") {
    const cf = providers.splice(1, 1)[0];
    providers.unshift(cf);
  }

  let lastErr = null;
  for (const provider of providers) {
    console.log(`> Mencoba tunnel ${provider.name}...`);
    try {
      return await startTunnelProvider(provider);
    } catch (err) {
      lastErr = err;
      console.log(`  [!] ${err instanceof Error ? err.message : err} — beralih ke cadangan...`);
    }
  }
  throw lastErr || new Error("Semua penyedia HTTPS Tunnel gagal terhubung.");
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

  let tunnelProc = null;
  let registeredUrl = null;
  let heartbeatTimer = null;
  let shuttingDown = false;

  const cleanup = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log("\n> Menutup Booth Bridge dan memutus Auto-Connect...");
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (registeredUrl) {
      await unregisterWithWeb();
    }
    try {
      tunnelProc?.kill();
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

  const { proc, tunnelUrl, providerName } = await openVerifiedHttpsTunnel();
  tunnelProc = proc;
  registeredUrl = tunnelUrl;

  tunnelProc.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[!] Tunnel ${providerName} terputus (code ${code}). Silakan jalankan ulang start-dslr-bridge.bat.`);
      void cleanup();
    }
  });

  console.log(`> Tunnel TERVERIFIKASI AKTIF (${providerName}): ${tunnelUrl}`);
  console.log(`> Mendaftarkan otomatis ke ${BOOTH_WEB_URL}...`);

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
    console.log(`  Tunnel   : ${providerName} (Terverifikasi 200 OK)`);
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
}

main().catch((err) => {
  console.error("[ERROR]", err instanceof Error ? err.message : err);
  process.exit(1);
});
