#!/usr/bin/env node
/**
 * POINTER BOOTH — Ultra-Fast Local LAN Launcher (20-25 FPS Zero-Delay!)
 *
 * Runs BOTH the Photobooth Web App (port 3000) AND the Unified DSLR + Auto-Print 4R Bridge
 * (port 4123) directly on the laptop over local Wi-Fi (no internet tunnel lag!).
 *
 * Wiring:
 *   [ iPad Safari ] <-- Local Wi-Fi (5ms, 20-25 FPS) --> [ Laptop ]
 *                                                           ├── USB -> Canon EOS R100 (EOS Utility 3)
 *                                                           └── USB -> EPSON L3210 / Photo Printer
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

const WEB_PORT = Number(process.env.WEB_PORT || 3000);
const BRIDGE_PORT = Number(process.env.BRIDGE_PORT || 4123);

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

function getLocalLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      if (net.family === "IPv4" && !net.internal && !net.address.startsWith("169.254.")) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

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

async function waitForHttp(url, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return res;
    } catch {
      // keep waiting
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timeout menunggu layanan di ${url}`);
}

function runCommand(cmd, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Perintah gagal (code ${code})`));
    });
    child.on("error", reject);
  });
}

async function main() {
  console.log("=============================================================");
  console.log("   POINTER BOOTH — MODE LAN LOKAL (20-25 FPS TANPA DELAY!)");
  console.log("=============================================================");
  console.log("");

  let driver = (process.env.DSLR_DRIVER || "").toLowerCase();
  if (!driver) {
    console.log("1. Pilih mode KAMERA:");
    console.log("   [1] Canon EOS Utility 3 (Canon EOS R100 / R50 / R-Series)");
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
    console.log("2. Pilih mode PRINTER 4R (USB di Laptop):");
    console.log("   [1] Auto-Print ke Printer Default Windows (EPSON L3210 / USB)");
    console.log("   [2] Mode Simulasi Print (Simpan file 4R ke folder prints/)");
    console.log("");
    const printChoice = await ask("   Ketik 1 atau 2 lalu Enter [default 1]: ");
    printDriver = printChoice === "2" ? "mock" : process.platform === "win32" ? "windows" : "cups";
  }

  // Merge backend/.env (Supabase DB + R2 storage) with frontend/.env for unified local Next.js server
  const backendEnv = loadEnvFile(path.join(ROOT_DIR, "backend", ".env"));
  const frontendEnv = loadEnvFile(path.join(FRONTEND_DIR, ".env"));
  const mergedEnv = {
    ...process.env,
    ...backendEnv,
    ...frontendEnv,
    NEXT_PUBLIC_API_URL: "",
    PRISMA_PGBOUNCER: "true",
    NODE_ENV: "production",
  };

  // Ensure production Next.js build exists
  const buildIdPath = path.join(FRONTEND_DIR, ".next", "BUILD_ID");
  if (!fs.existsSync(buildIdPath)) {
    console.log("");
    console.log("> Build produksi belum ada — menjalankan npm run build sekali (tunggu ±30 detik)...");
    await runCommand("npm", ["run", "build"], FRONTEND_DIR, mergedEnv);
  }

  console.log("");
  console.log(`> Menjalankan DSLR + Print Bridge Lokal HD (port ${BRIDGE_PORT})...`);
  const bridgeProc = spawn(
    process.execPath,
    [path.join(ROOT_DIR, "scripts", "dslr-bridge-server.mjs")],
    {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        DSLR_DRIVER: driver,
        PRINT_DRIVER: printDriver,
        LOCAL_MODE: "1",
        PORT: String(BRIDGE_PORT),
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  bridgeProc.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error("[Bridge]", msg);
  });

  const bridgeRes = await waitForHttp(`http://127.0.0.1:${BRIDGE_PORT}/health`, 12_000);
  const bridgeHealth = await bridgeRes.json().catch(() => ({}));
  const cameraName =
    driver === "none"
      ? "Kamera iPad (Laptop Khusus Printer)"
      : bridgeHealth.cameraName || "DSLR Bridge";
  const printerName = bridgeHealth.printerName || "Printer Default Laptop";
  console.log(`> Bridge aktif: ${cameraName} | ${printerName}`);

  console.log(`> Menjalankan Web Photobooth Lokal (port ${WEB_PORT})...`);
  const nextBin =
    process.platform === "win32"
      ? path.join(FRONTEND_DIR, "node_modules", ".bin", "next.cmd")
      : path.join(FRONTEND_DIR, "node_modules", ".bin", "next");

  const webProc = spawn(nextBin, ["start", "-H", "0.0.0.0", "-p", String(WEB_PORT)], {
    cwd: FRONTEND_DIR,
    env: mergedEnv,
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });

  webProc.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    if (msg && !msg.includes("ExperimentalWarning")) {
      console.error("[Web]", msg);
    }
  });

  await waitForHttp(`http://127.0.0.1:${WEB_PORT}/api/health`, 25_000);

  const lanIps = getLocalLanIps();
  const primaryUrl = lanIps[0]
    ? `http://${lanIps[0]}:${WEB_PORT}`
    : `http://localhost:${WEB_PORT}`;

  console.log("");
  console.log("=============================================================");
  console.log("   SIAP DIPAKAI! MODE LAN LOKAL — 20-25 FPS TANPA DELAY");
  console.log("-------------------------------------------------------------");
  console.log(`   BUKA DI SAFARI iPAD : ${primaryUrl}`);
  if (lanIps.length > 1) {
    for (const ip of lanIps.slice(1)) {
      console.log(`   IP Alternatif       : http://${ip}:${WEB_PORT}`);
    }
  }
  console.log(`   Kamera              : ${cameraName}`);
  console.log(`   Printer USB         : ${printerName}`);
  console.log("   Koneksi             : Wi-Fi Lokal Langsung (Tanpa Tunnel!)");
  console.log("=============================================================");
  console.log("   Tips: Biarkan jendela Remote Live View terlihat di layar");
  console.log("   laptop (jangan minimize). Tekan Ctrl+C jika sudah selesai.");
  console.log("");

  let shuttingDown = false;
  const cleanup = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log("\n> Menutup Web Photobooth & Booth Bridge...");
    try {
      webProc.kill();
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

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  webProc.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[!] Web server berhenti (code ${code}).`);
      cleanup();
    }
  });
}

main().catch((err) => {
  console.error("[ERROR]", err instanceof Error ? err.message : err);
  process.exit(1);
});
