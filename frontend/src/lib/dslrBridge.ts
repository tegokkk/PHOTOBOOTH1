export type CameraMode = "auto" | "browser" | "dslr";
export type LiveViewMode = "mjpeg" | "snapshot";

export interface DslrBridgeHealth {
  ok: boolean;
  connected: boolean;
  cameraName: string | null;
  liveViewSupported: boolean;
  liveViewMode: LiveViewMode;
  liveViewPath: string;
  capturePath: string;
  printSupported: boolean;
  printPath: string;
  printerName: string | null;
  bridgeVersion: string | null;
  error?: string;
}

export interface DslrCaptureOptions {
  slotIndex?: number;
  totalSlots?: number;
  timeoutMs?: number;
}

export interface DslrCaptureResponse {
  dataUrl: string;
  width?: number;
  height?: number;
  cameraName?: string;
}

export interface AutoRegisteredBridge {
  active: boolean;
  bridgeUrl: string;
  driver: string | null;
  cameraName: string | null;
  updatedAt: string | null;
}

const DEFAULT_HEALTH_TIMEOUT_MS = 2500;
const DEFAULT_DISCOVERY_TIMEOUT_MS = 2500;
const DEFAULT_CAPTURE_TIMEOUT_MS = 20000;

export function getEnvDslrBridgeUrl(): string {
  return normalizeBridgeUrl(process.env.NEXT_PUBLIC_DSLR_BRIDGE_URL || "");
}

export function normalizeBridgeUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function getSameHostLocalBridgeUrl(port = 4123): string {
  if (typeof window === "undefined") return "";
  if (window.location.protocol !== "http:") return "";
  const host = window.location.hostname;
  if (!host) return "";
  return `http://${host}:${port}`;
}

export function resolveEffectiveBridgeUrl(overrideUrl?: string | null): string {
  const normalizedOverride = normalizeBridgeUrl(overrideUrl || "");
  if (normalizedOverride) return normalizedOverride;
  return getEnvDslrBridgeUrl();
}

export function hasMixedContentRisk(bridgeUrl: string, pageProtocol?: string): boolean {
  const normalized = normalizeBridgeUrl(bridgeUrl);
  if (!normalized) return false;
  const protocol =
    pageProtocol ?? (typeof window !== "undefined" ? window.location.protocol : "");
  return protocol === "https:" && normalized.startsWith("http://");
}

export function buildBridgeEndpoint(bridgeUrl: string, path: string): string {
  const base = normalizeBridgeUrl(bridgeUrl);
  if (!base) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export function buildLiveViewUrl(
  bridgeUrl: string,
  mode: LiveViewMode = "mjpeg",
  customPath?: string,
  cacheBuster?: number
): string {
  const defaultPath = mode === "snapshot" ? "/liveview.jpg" : "/liveview.mjpg";
  const endpoint = buildBridgeEndpoint(bridgeUrl, customPath || defaultPath);
  if (!endpoint) return "";
  if (cacheBuster === undefined) return endpoint;
  const separator = endpoint.includes("?") ? "&" : "?";
  return `${endpoint}${separator}t=${cacheBuster}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== "undefined") {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Gagal membaca gambar dari DSLR Bridge."));
        }
      };
      reader.onerror = () => reject(new Error("Gagal membaca data gambar DSLR."));
      reader.readAsDataURL(blob);
      return;
    }

    blob
      .arrayBuffer()
      .then((buffer) => {
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const mime = blob.type || "image/jpeg";
        resolve(`data:${mime};base64,${btoa(binary)}`);
      })
      .catch(reject);
  });
}

export async function checkDslrBridgeHealth(
  bridgeUrl: string,
  timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS
): Promise<DslrBridgeHealth> {
  const normalized = normalizeBridgeUrl(bridgeUrl);
  if (!normalized) {
    return {
      ok: false,
      connected: false,
      cameraName: null,
      liveViewSupported: false,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      printSupported: false,
      printPath: "/print",
      printerName: null,
      bridgeVersion: null,
      error: "URL DSLR Bridge belum diisi.",
    };
  }

  try {
    const res = await fetchWithTimeout(
      buildBridgeEndpoint(normalized, "/health"),
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      },
      timeoutMs
    );

    if (!res.ok) {
      return {
        ok: false,
        connected: false,
        cameraName: null,
        liveViewSupported: false,
        liveViewMode: "snapshot",
        liveViewPath: "/liveview.jpg",
        capturePath: "/capture",
        printSupported: false,
        printPath: "/print",
        printerName: null,
        bridgeVersion: null,
        error: `DSLR Bridge merespons HTTP ${res.status}.`,
      };
    }

    const data = await res.json().catch(() => ({}));
    const liveViewMode: LiveViewMode =
      data.liveViewMode === "mjpeg" ? "mjpeg" : "snapshot";
    const connected = Boolean(data.connected ?? data.cameraConnected ?? data.ok ?? true);

    return {
      ok: Boolean(data.ok ?? true),
      connected,
      cameraName: typeof data.cameraName === "string" && data.cameraName.trim()
        ? data.cameraName.trim()
        : null,
      liveViewSupported: data.liveViewSupported !== false,
      liveViewMode,
      liveViewPath:
        typeof data.liveViewPath === "string" && data.liveViewPath.trim()
          ? data.liveViewPath.trim()
          : liveViewMode === "mjpeg"
          ? "/liveview.mjpg"
          : "/liveview.jpg",
      capturePath:
        typeof data.capturePath === "string" && data.capturePath.trim()
          ? data.capturePath.trim()
          : "/capture",
      printSupported: Boolean(data.printSupported),
      printPath:
        typeof data.printPath === "string" && data.printPath.trim()
          ? data.printPath.trim()
          : "/print",
      printerName:
        typeof data.printerName === "string" && data.printerName.trim()
          ? data.printerName.trim()
          : null,
      bridgeVersion:
        typeof data.bridgeVersion === "string" ? data.bridgeVersion : null,
      error: connected
        ? undefined
        : data.message || "Laptop bridge aktif, tetapi kamera DSLR belum terdeteksi.",
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      connected: false,
      cameraName: null,
      liveViewSupported: false,
      liveViewMode: "snapshot",
      liveViewPath: "/liveview.jpg",
      capturePath: "/capture",
      printSupported: false,
      printPath: "/print",
      printerName: null,
      bridgeVersion: null,
      error: isAbort
        ? "Koneksi ke DSLR Bridge timeout. Pastikan laptop dan iPad di Wi-Fi yang sama."
        : "Tidak dapat terhubung ke DSLR Bridge. Pastikan server bridge di laptop aktif.",
    };
  }
}

export async function captureDslrPhoto(
  bridgeUrl: string,
  options: DslrCaptureOptions = {},
  capturePath = "/capture"
): Promise<DslrCaptureResponse> {
  const endpoint = buildBridgeEndpoint(bridgeUrl, capturePath);
  if (!endpoint) {
    throw new Error("URL DSLR Bridge tidak valid.");
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_CAPTURE_TIMEOUT_MS;
  let res: Response;
  try {
    res = await fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, image/jpeg, image/png, image/webp",
        },
        body: JSON.stringify({
          slotIndex: options.slotIndex,
          totalSlots: options.totalSlots,
        }),
      },
      timeoutMs
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Kamera DSLR terlalu lama merespons. Periksa fokus/kabel USB DSLR.");
    }
    throw new Error("Gagal mengirim perintah foto ke DSLR Bridge.");
  }

  if (!res.ok) {
    const errPayload = await res.json().catch(() => null);
    throw new Error(
      errPayload?.message || errPayload?.error || `DSLR gagal mengambil foto (HTTP ${res.status}).`
    );
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();

  if (contentType.startsWith("image/")) {
    const blob = await res.blob();
    const dataUrl = await blobToDataUrl(blob);
    return { dataUrl };
  }

  const payload = await res.json().catch(() => null);
  if (!payload || payload.success === false) {
    throw new Error(payload?.message || payload?.error || "Respon DSLR Bridge tidak valid.");
  }

  if (typeof payload.imageDataUrl === "string" && payload.imageDataUrl.startsWith("data:image/")) {
    return {
      dataUrl: payload.imageDataUrl,
      width: typeof payload.width === "number" ? payload.width : undefined,
      height: typeof payload.height === "number" ? payload.height : undefined,
      cameraName: typeof payload.cameraName === "string" ? payload.cameraName : undefined,
    };
  }

  if (typeof payload.imageBase64 === "string" && payload.imageBase64.length > 0) {
    const mime = typeof payload.mimeType === "string" ? payload.mimeType : "image/jpeg";
    return {
      dataUrl: `data:${mime};base64,${payload.imageBase64}`,
      width: typeof payload.width === "number" ? payload.width : undefined,
      height: typeof payload.height === "number" ? payload.height : undefined,
      cameraName: typeof payload.cameraName === "string" ? payload.cameraName : undefined,
    };
  }

  if (typeof payload.imageUrl === "string" && payload.imageUrl.trim()) {
    const photoUrl = buildBridgeEndpoint(bridgeUrl, payload.imageUrl.trim());
    const imgRes = await fetchWithTimeout(photoUrl, { method: "GET", cache: "no-store" }, timeoutMs);
    if (!imgRes.ok) {
      throw new Error(`Gagal mengunduh hasil foto dari DSLR Bridge (HTTP ${imgRes.status}).`);
    }
    const blob = await imgRes.blob();
    const dataUrl = await blobToDataUrl(blob);
    return {
      dataUrl,
      width: typeof payload.width === "number" ? payload.width : undefined,
      height: typeof payload.height === "number" ? payload.height : undefined,
      cameraName: typeof payload.cameraName === "string" ? payload.cameraName : undefined,
    };
  }

  throw new Error("DSLR Bridge tidak mengembalikan gambar foto.");
}

export async function mirrorImageDataUrl(dataUrl: string): Promise<string> {
  if (typeof document === "undefined") return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.96));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function shouldProbeDslrBridge(mode: CameraMode, effectiveBridgeUrl: string): boolean {
  if (mode === "browser") return false;
  if (mode === "dslr") return true;
  return Boolean(normalizeBridgeUrl(effectiveBridgeUrl));
}

export async function fetchAutoRegisteredBridge(
  apiBaseUrl = "",
  timeoutMs = DEFAULT_DISCOVERY_TIMEOUT_MS
): Promise<AutoRegisteredBridge> {
  const base = (apiBaseUrl || "").replace(/\/+$/, "");
  const endpoint = `${base}/api/bridge/current`;
  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      },
      timeoutMs
    );
    if (!res.ok) {
      return { active: false, bridgeUrl: "", driver: null, cameraName: null, updatedAt: null };
    }
    const data = await res.json().catch(() => null);
    const normalized = data?.active && data?.bridgeUrl ? normalizeBridgeUrl(data.bridgeUrl) : "";
    if (!normalized) {
      return { active: false, bridgeUrl: "", driver: null, cameraName: null, updatedAt: null };
    }
    return {
      active: true,
      bridgeUrl: normalized,
      driver: typeof data.driver === "string" ? data.driver : null,
      cameraName: typeof data.cameraName === "string" ? data.cameraName : null,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null,
    };
  } catch {
    return { active: false, bridgeUrl: "", driver: null, cameraName: null, updatedAt: null };
  }
}
