"use client";

import { useEffect, useRef, useState } from "react";

interface DslrLiveViewCanvasProps {
  streamUrl: string;
  mirrored?: boolean;
  paused?: boolean;
  className?: string;
  style?: React.CSSProperties;
  cameraName?: string | null;
}

const JPEG_SOI_0 = 0xff;
const JPEG_SOI_1 = 0xd8;
const JPEG_EOI_0 = 0xff;
const JPEG_EOI_1 = 0xd9;
const MAX_BUFFER_BYTES = 512 * 1024;

function findMarker(buf: Uint8Array, b0: number, b1: number, start = 0): number {
  for (let i = start; i < buf.length - 1; i++) {
    if (buf[i] === b0 && buf[i + 1] === b1) return i;
  }
  return -1;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  canvasW: number,
  canvasH: number,
  mirrored: boolean
) {
  const srcRatio = srcW / srcH;
  const dstRatio = canvasW / canvasH;
  let drawW = canvasW;
  let drawH = canvasH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > dstRatio) {
    drawH = canvasH;
    drawW = canvasH * srcRatio;
    offsetX = (canvasW - drawW) / 2;
  } else {
    drawW = canvasW;
    drawH = canvasW / srcRatio;
    offsetY = (canvasH - drawH) / 2;
  }

  ctx.save();
  if (mirrored) {
    ctx.translate(canvasW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

/**
 * Renders an MJPEG stream directly onto an HTML5 Canvas via fetch() ReadableStream.
 * Avoids iPadOS WebKit's cross-origin <img src=".../liveview.mjpg"> broken-icon [?] bug,
 * drops stale buffered frames so latency never piles up, and keeps the last frame visible
 * while the DSLR shutter fires.
 */
export function DslrLiveViewCanvas({
  streamUrl,
  mirrored = true,
  paused = false,
  className = "",
  style,
  cameraName,
}: DslrLiveViewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mirroredRef = useRef(mirrored);
  const pausedRef = useRef(paused);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!streamUrl) return;

    let cancelled = false;
    let currentController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let decoding = false;
    let pendingJpeg: Uint8Array | null = null;

    const renderJpeg = async (jpegBytes: Uint8Array) => {
      if (cancelled || pausedRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const copy = new Uint8Array(jpegBytes.byteLength);
      copy.set(jpegBytes);
      const blob = new Blob([copy], { type: "image/jpeg" });
      try {
        if (typeof createImageBitmap === "function") {
          const bitmap = await createImageBitmap(blob);
          if (cancelled) {
            bitmap.close();
            return;
          }
          const rect = canvas.getBoundingClientRect();
          const targetW = Math.max(240, Math.round(rect.width * Math.min(window.devicePixelRatio || 1, 2)));
          const targetH = Math.max(180, Math.round(rect.height * Math.min(window.devicePixelRatio || 1, 2)));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            drawCover(ctx, bitmap, bitmap.width, bitmap.height, canvas.width, canvas.height, mirroredRef.current);
            setHasFrame(true);
          }
          bitmap.close();
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            if (!cancelled && canvasRef.current) {
              const c = canvasRef.current;
              const rect = c.getBoundingClientRect();
              const targetW = Math.max(240, Math.round(rect.width));
              const targetH = Math.max(180, Math.round(rect.height));
              if (c.width !== targetW || c.height !== targetH) {
                c.width = targetW;
                c.height = targetH;
              }
              const ctx = c.getContext("2d");
              if (ctx) {
                drawCover(ctx, img, img.naturalWidth, img.naturalHeight, c.width, c.height, mirroredRef.current);
                setHasFrame(true);
              }
            }
            URL.revokeObjectURL(objectUrl);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve();
          };
          img.src = objectUrl;
        });
      } catch {
        // Skip malformed frame silently
      }
    };

    const scheduleDecode = (jpegBytes: Uint8Array) => {
      pendingJpeg = jpegBytes;
      if (decoding) return;
      decoding = true;
      const drain = async () => {
        while (pendingJpeg && !cancelled) {
          const next = pendingJpeg;
          pendingJpeg = null;
          await renderJpeg(next);
        }
        decoding = false;
      };
      void drain();
    };

    const connect = async () => {
      if (cancelled) return;
      currentController = new AbortController();
      const separator = streamUrl.includes("?") ? "&" : "?";
      const urlWithNonce = `${streamUrl}${separator}r=${Date.now()}`;

      try {
        const res = await fetch(urlWithNonce, {
          method: "GET",
          cache: "no-store",
          signal: currentController.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        let buffer: Uint8Array = new Uint8Array(0);

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.length === 0) continue;

          buffer = concatBytes(buffer, value);
          if (buffer.length > MAX_BUFFER_BYTES) {
            // Keep only the tail to avoid unbounded memory growth on hiccups
            buffer = buffer.slice(buffer.length - MAX_BUFFER_BYTES);
          }

          // Extract ALL complete JPEG frames in buffer, but only render the newest one (zero lag buildup!)
          let latestFrame: Uint8Array | null = null;
          let searchFrom = 0;

          while (true) {
            const soi = findMarker(buffer, JPEG_SOI_0, JPEG_SOI_1, searchFrom);
            if (soi === -1) {
              // Discard bytes before any SOI marker
              buffer = buffer.slice(Math.max(0, buffer.length - 1));
              break;
            }
            const eoi = findMarker(buffer, JPEG_EOI_0, JPEG_EOI_1, soi + 2);
            if (eoi === -1) {
              // Incomplete frame — keep from SOI onward
              buffer = buffer.slice(soi);
              break;
            }
            latestFrame = buffer.slice(soi, eoi + 2);
            searchFrom = eoi + 2;
          }

          if (latestFrame) {
            scheduleDecode(latestFrame);
          }
        }
      } catch {
        // Reconnect silently below
      }

      if (!cancelled) {
        reconnectTimer = setTimeout(() => {
          void connect();
        }, 900);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        currentController?.abort();
      } catch {
        // ignore
      }
    };
  }, [streamUrl]);

  return (
    <div className={className} style={style}>
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        aria-label={cameraName ? `Live View ${cameraName}` : "DSLR Live View"}
      />
      {!hasFrame && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0B1229] text-white/85 px-3 text-center">
          <div className="w-7 h-7 border-3 border-white/25 border-t-[#CCFF00] rounded-full animate-spin" />
          <span className="text-[11px] font-black uppercase tracking-wide text-[#CCFF00]">
            Memuat Live View {cameraName || "DSLR"}...
          </span>
        </div>
      )}
    </div>
  );
}
