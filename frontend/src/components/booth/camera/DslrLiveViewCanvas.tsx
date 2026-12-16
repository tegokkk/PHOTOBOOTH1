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

function deriveEndpoints(streamUrl: string): { wsUrl: string; snapshotUrl: string } {
  try {
    const parsed = new URL(streamUrl);
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    const origin = parsed.origin;
    return {
      wsUrl: `${wsProtocol}//${parsed.host}/liveview.ws`,
      snapshotUrl: `${origin}/liveview.jpg`,
    };
  } catch {
    return { wsUrl: "", snapshotUrl: streamUrl };
  }
}

/**
 * Safari-native DSLR Live View renderer on HTML5 Canvas:
 * 1. Primary: ACK-paced binary WebSocket (`wss://.../liveview.ws`) — works natively on iPadOS
 *    Safari & Chrome with zero multipart buffering, zero [?] icon, and zero bufferbloat delay.
 * 2. Automatic Fallback: if WebSocket cannot connect within 3.5s, seamlessly switches to
 *    `/liveview.jpg` canvas polling so the camera preview NEVER gets stuck on loading.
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
    const { wsUrl, snapshotUrl } = deriveEndpoints(streamUrl);

    let cancelled = false;
    let ws: WebSocket | null = null;
    let fallbackActive = false;
    let wsWatchdog: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingBlob: Blob | null = null;
    let drawing = false;

    const drawBlobToCanvas = async (blob: Blob) => {
      if (cancelled || pausedRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        if (typeof createImageBitmap === "function") {
          const bitmap = await createImageBitmap(blob);
          if (cancelled) {
            bitmap.close();
            return;
          }
          const rect = canvas.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.max(240, Math.round(rect.width * dpr));
          const targetH = Math.max(180, Math.round(rect.height * dpr));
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
      } catch {
        // Fall through to HTMLImageElement decoder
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
    };

    const enqueueFrame = (blob: Blob) => {
      pendingBlob = blob;
      if (drawing) return;
      drawing = true;
      const drain = async () => {
        while (pendingBlob && !cancelled) {
          const next = pendingBlob;
          pendingBlob = null;
          await drawBlobToCanvas(next);
        }
        drawing = false;
      };
      void drain();
    };

    const startSnapshotFallback = () => {
      if (cancelled || fallbackActive) return;
      fallbackActive = true;
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }

      const poll = async () => {
        while (!cancelled && fallbackActive) {
          if (pausedRef.current) {
            await new Promise((r) => setTimeout(r, 150));
            continue;
          }
          try {
            const res = await fetch(`${snapshotUrl}?t=${Date.now()}`, {
              cache: "no-store",
            });
            if (res.ok) {
              const blob = await res.blob();
              if (!cancelled && blob.size > 100) {
                enqueueFrame(blob);
              }
            }
          } catch {
            await new Promise((r) => setTimeout(r, 400));
          }
          await new Promise((r) => setTimeout(r, 60));
        }
      };

      void poll();
    };

    const connectWs = () => {
      if (cancelled || fallbackActive) return;
      if (!wsUrl || typeof WebSocket === "undefined") {
        startSnapshotFallback();
        return;
      }

      let gotFirstFrame = false;
      wsWatchdog = setTimeout(() => {
        if (!gotFirstFrame && !cancelled) {
          startSnapshotFallback();
        }
      }, 3500);

      try {
        const socket = new WebSocket(wsUrl);
        socket.binaryType = "blob";
        ws = socket;

        socket.onopen = () => {
          if (cancelled || socket.readyState !== WebSocket.OPEN) return;
          // 3-frame in-flight pipeline: smooth ~6-8 FPS over tunnel with minimal latency
          socket.send("next");
          socket.send("next");
          socket.send("next");
        };

        socket.onmessage = (event) => {
          if (cancelled) return;
          if (event.data instanceof Blob && event.data.size > 100) {
            gotFirstFrame = true;
            if (wsWatchdog) {
              clearTimeout(wsWatchdog);
              wsWatchdog = null;
            }
            enqueueFrame(event.data);
          }
          if (socket.readyState === WebSocket.OPEN) {
            if (pausedRef.current) {
              setTimeout(() => {
                if (!cancelled && socket.readyState === WebSocket.OPEN) {
                  socket.send("next");
                }
              }, 200);
            } else {
              socket.send("next");
            }
          }
        };

        socket.onerror = () => {
          if (!gotFirstFrame) {
            startSnapshotFallback();
          }
        };

        socket.onclose = () => {
          if (cancelled || fallbackActive) return;
          if (!gotFirstFrame) {
            startSnapshotFallback();
          } else {
            retryTimer = setTimeout(connectWs, 1000);
          }
        };
      } catch {
        startSnapshotFallback();
      }
    };

    connectWs();

    return () => {
      cancelled = true;
      if (wsWatchdog) clearTimeout(wsWatchdog);
      if (retryTimer) clearTimeout(retryTimer);
      try {
        ws?.close();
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
