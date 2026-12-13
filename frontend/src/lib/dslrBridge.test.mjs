import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("./dslrBridge.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

function loadDslrBridge({ envUrl = "", fetchImpl } = {}) {
  const exports = {};
  const sandbox = {
    exports,
    process: { env: { NEXT_PUBLIC_DSLR_BRIDGE_URL: envUrl } },
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    btoa,
    fetch: fetchImpl || globalThis.fetch,
  };
  vm.runInNewContext(code, sandbox);
  return exports;
}

test("without bridge URL configured, auto mode does not probe DSLR and keeps browser camera default", () => {
  const mod = loadDslrBridge({ envUrl: "" });
  assert.equal(mod.resolveEffectiveBridgeUrl(""), "");
  assert.equal(mod.shouldProbeDslrBridge("auto", ""), false);
  assert.equal(mod.shouldProbeDslrBridge("browser", "http://192.168.1.50:4123"), false);
  assert.equal(mod.shouldProbeDslrBridge("auto", "http://192.168.1.50:4123"), true);
  assert.equal(mod.shouldProbeDslrBridge("dslr", ""), true);
});

test("normalizes URLs, strips trailing slashes, and detects HTTPS->HTTP mixed content risk", () => {
  const mod = loadDslrBridge({ envUrl: "http://192.168.1.10:4123/" });
  assert.equal(mod.normalizeBridgeUrl("192.168.1.50:4123/"), "http://192.168.1.50:4123");
  assert.equal(mod.normalizeBridgeUrl("https://bridge.local///"), "https://bridge.local");
  assert.equal(mod.resolveEffectiveBridgeUrl(""), "http://192.168.1.10:4123");
  assert.equal(mod.resolveEffectiveBridgeUrl("http://10.0.0.5:4123"), "http://10.0.0.5:4123");
  assert.equal(mod.hasMixedContentRisk("http://192.168.1.50:4123", "https:"), true);
  assert.equal(mod.hasMixedContentRisk("https://bridge.example.com", "https:"), false);
  assert.equal(mod.hasMixedContentRisk("http://192.168.1.50:4123", "http:"), false);
});

test("checkDslrBridgeHealth parses connected camera and gracefully reports unreachable bridge", async () => {
  const onlineMod = loadDslrBridge({
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          ok: true,
          connected: true,
          cameraName: "Canon EOS 700D",
          liveViewSupported: true,
          liveViewMode: "snapshot",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      ),
  });

  const healthy = await onlineMod.checkDslrBridgeHealth("http://192.168.1.50:4123");
  assert.equal(healthy.ok, true);
  assert.equal(healthy.connected, true);
  assert.equal(healthy.cameraName, "Canon EOS 700D");
  assert.equal(healthy.liveViewPath, "/liveview.jpg");

  const offlineMod = loadDslrBridge({
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });

  const offline = await offlineMod.checkDslrBridgeHealth("http://192.168.1.50:4123");
  assert.equal(offline.ok, false);
  assert.equal(offline.connected, false);
  assert.ok(offline.error);
});

test("captureDslrPhoto supports JSON imageDataUrl and raw binary image responses", async () => {
  const jsonMod = loadDslrBridge({
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          success: true,
          imageDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
          cameraName: "Canon EOS M50",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      ),
  });

  const jsonResult = await jsonMod.captureDslrPhoto("http://192.168.1.50:4123", {
    slotIndex: 0,
    totalSlots: 4,
  });
  assert.equal(jsonResult.dataUrl, "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
  assert.equal(jsonResult.cameraName, "Canon EOS M50");

  const binaryMod = loadDslrBridge({
    fetchImpl: async () =>
      new Response(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]), {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      }),
  });

  const binResult = await binaryMod.captureDslrPhoto("http://192.168.1.50:4123");
  assert.equal(binResult.dataUrl, "data:image/jpeg;base64,/9j/2Q==");
});

test("fetchAutoRegisteredBridge returns active URL when registered and safely returns inactive when offline", async () => {
  const activeMod = loadDslrBridge({
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          success: true,
          active: true,
          bridgeUrl: "https://demo-booth.trycloudflare.com/",
          driver: "digicamcontrol",
          cameraName: "Canon EOS 700D",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      ),
  });

  const found = await activeMod.fetchAutoRegisteredBridge("https://photobooth1-swart.vercel.app");
  assert.equal(found.active, true);
  assert.equal(found.bridgeUrl, "https://demo-booth.trycloudflare.com");
  assert.equal(found.cameraName, "Canon EOS 700D");

  const offlineMod = loadDslrBridge({
    fetchImpl: async () => {
      throw new Error("Network down");
    },
  });

  const inactive = await offlineMod.fetchAutoRegisteredBridge("https://photobooth1-swart.vercel.app");
  assert.equal(inactive.active, false);
  assert.equal(inactive.bridgeUrl, "");
});
