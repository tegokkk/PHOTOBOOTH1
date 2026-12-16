"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCamera } from "@/hooks/useCamera";
import { useAppStore } from "@/store/useAppStore";
import { API_URL } from "@/lib/api";
import {
  buildLiveViewUrl,
  captureDslrPhoto,
  checkDslrBridgeHealth,
  fetchAutoRegisteredBridge,
  getSameHostLocalBridgeUrl,
  mirrorImageDataUrl,
  resolveEffectiveBridgeUrl,
  type DslrBridgeHealth,
  type LiveViewMode,
} from "@/lib/dslrBridge";

export type ActiveCameraEngine = "browser" | "dslr";

export interface CapturePhotoResult {
  dataUrl: string;
  mirrored: boolean;
}

const SNAPSHOT_POLL_INTERVAL_MS = 180;

export function useBoothCamera() {
  const {
    cameraMode,
    dslrBridgeUrl,
    dslrMirrorPreview,
    dslrMirrorCapture,
  } = useAppStore();

  const browserCamera = useCamera();
  const manualBridgeUrl = resolveEffectiveBridgeUrl(dslrBridgeUrl);

  // Start in browser mode immediately when forced to browser; otherwise wait for quick auto-check.
  const startInBrowser = cameraMode === "browser";
  const [activeEngine, setActiveEngine] = useState<ActiveCameraEngine>(
    startInBrowser ? "browser" : "dslr"
  );
  const [resolvedBridgeUrl, setResolvedBridgeUrl] = useState<string>(manualBridgeUrl);
  const [dslrReady, setDslrReady] = useState<boolean | null>(
    startInBrowser ? false : null
  );
  const [dslrError, setDslrError] = useState<string | null>(null);
  const [dslrHealth, setDslrHealth] = useState<DslrBridgeHealth | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [liveViewUrl, setLiveViewUrl] = useState<string>("");
  const [liveViewError, setLiveViewError] = useState<boolean>(false);

  const isPausedLiveViewRef = useRef(false);
  const snapshotInFlightRef = useRef(false);
  const probeIdRef = useRef(0);
  const forcedBrowserFallbackRef = useRef(false);
  const mjpegReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearMjpegReconnectTimer = useCallback(() => {
    if (mjpegReconnectTimerRef.current) {
      clearTimeout(mjpegReconnectTimerRef.current);
      mjpegReconnectTimerRef.current = null;
    }
  }, []);

  const refreshMjpegStream = useCallback(
    (delayMs = 0) => {
      if (
        activeEngine !== "dslr" ||
        !resolvedBridgeUrl ||
        !dslrHealth?.liveViewSupported ||
        dslrHealth.liveViewMode !== "mjpeg"
      ) {
        return;
      }
      clearMjpegReconnectTimer();
      const apply = () => {
        setLiveViewError(false);
        setLiveViewUrl(
          buildLiveViewUrl(
            resolvedBridgeUrl,
            "mjpeg",
            dslrHealth.liveViewPath,
            Date.now()
          )
        );
      };
      if (delayMs > 0) {
        mjpegReconnectTimerRef.current = setTimeout(apply, delayMs);
      } else {
        apply();
      }
    },
    [activeEngine, resolvedBridgeUrl, dslrHealth, clearMjpegReconnectTimer]
  );

  const stopBrowserCamera = browserCamera.stopCamera;
  const requestBrowserPermission = browserCamera.requestPermission;

  const activateBrowserEngine = useCallback(
    (notice: string | null = null) => {
      setActiveEngine("browser");
      setResolvedBridgeUrl("");
      setDslrReady(false);
      setDslrError(null);
      setLiveViewUrl("");
      setFallbackNotice(notice);
      void requestBrowserPermission();
    },
    [requestBrowserPermission]
  );

  const probeAndInitialize = useCallback(async () => {
    const currentProbeId = ++probeIdRef.current;
    forcedBrowserFallbackRef.current = false;
    isPausedLiveViewRef.current = false;

    if (cameraMode === "browser") {
      activateBrowserEngine(null);
      return;
    }

    // Stop any running webcam stream while checking for DSLR bridge
    stopBrowserCamera();
    setActiveEngine("dslr");
    setDslrReady(null);
    setDslrError(null);
    setFallbackNotice(null);
    setLiveViewError(false);

    // 1. Prefer manual/env URL if set; then direct same-host LAN bridge (when opened via http://<laptop-ip>:3000 for 25 FPS zero-lag);
    //    otherwise auto-discover from server registry (/api/bridge/current).
    let targetBridgeUrl = manualBridgeUrl;
    let isAutoDiscovered = false;

    if (!targetBridgeUrl) {
      const sameHostUrl = getSameHostLocalBridgeUrl(4123);
      if (sameHostUrl) {
        const localProbe = await checkDslrBridgeHealth(sameHostUrl, 1200);
        if (currentProbeId !== probeIdRef.current) return;
        if (localProbe.ok && localProbe.connected) {
          targetBridgeUrl = sameHostUrl;
          isAutoDiscovered = true;
        }
      }
    }

    if (!targetBridgeUrl) {
      const discovered = await fetchAutoRegisteredBridge(API_URL);
      if (currentProbeId !== probeIdRef.current) return;
      if (discovered.active && discovered.bridgeUrl) {
        targetBridgeUrl = discovered.bridgeUrl;
        isAutoDiscovered = true;
      }
    }

    // No manual URL and no active laptop bridge registered: silently use iPad/device camera!
    if (!targetBridgeUrl) {
      if (cameraMode === "auto") {
        activateBrowserEngine(null);
        return;
      }
      setDslrReady(false);
      setDslrError(
        "Belum ada laptop DSLR Bridge yang aktif. Jalankan start-dslr-bridge.bat di laptop atau pakai kamera perangkat."
      );
      return;
    }

    const health = await checkDslrBridgeHealth(targetBridgeUrl);
    if (currentProbeId !== probeIdRef.current) return;

    setDslrHealth(health);

    if (health.ok && health.connected) {
      setActiveEngine("dslr");
      setResolvedBridgeUrl(targetBridgeUrl);
      setDslrReady(true);
      setDslrError(null);
      setLiveViewError(false);
      if (health.liveViewSupported) {
        setLiveViewUrl(
          buildLiveViewUrl(
            targetBridgeUrl,
            health.liveViewMode,
            health.liveViewPath,
            Date.now()
          )
        );
      } else {
        setLiveViewUrl("");
      }
      return;
    }

    // In auto mode, seamlessly fall back to the device/iPad camera so the booth never stops.
    if (cameraMode === "auto") {
      activateBrowserEngine(
        isAutoDiscovered
          ? null
          : "DSLR Bridge tidak terdeteksi — otomatis menggunakan kamera perangkat."
      );
      return;
    }

    // In forced DSLR mode, keep error visible with retry + emergency fallback to iPad camera.
    setActiveEngine("dslr");
    setResolvedBridgeUrl(targetBridgeUrl);
    setDslrReady(false);
    setDslrError(
      health.error || "Kamera DSLR belum terhubung ke laptop bridge."
    );
  }, [cameraMode, manualBridgeUrl, activateBrowserEngine, stopBrowserCamera]);

  const switchToBrowserFallback = useCallback(() => {
    forcedBrowserFallbackRef.current = true;
    probeIdRef.current++;
    activateBrowserEngine("Menggunakan kamera perangkat sebagai cadangan.");
  }, [activateBrowserEngine]);

  const stopCamera = useCallback(() => {
    probeIdRef.current++;
    isPausedLiveViewRef.current = true;
    clearMjpegReconnectTimer();
    setLiveViewUrl("");
    stopBrowserCamera();
  }, [stopBrowserCamera, clearMjpegReconnectTimer]);

  useEffect(() => {
    const probeCounter = probeIdRef;
    const pauseFlag = isPausedLiveViewRef;
    return () => {
      probeCounter.current++;
      pauseFlag.current = true;
      clearMjpegReconnectTimer();
    };
  }, [clearMjpegReconnectTimer]);

  // Snapshot polling loop when DSLR bridge uses snapshot live view mode
  useEffect(() => {
    if (
      activeEngine !== "dslr" ||
      !dslrReady ||
      !resolvedBridgeUrl ||
      !dslrHealth?.liveViewSupported
    ) {
      return;
    }

    const mode: LiveViewMode = dslrHealth.liveViewMode;
    const path = dslrHealth.liveViewPath;

    if (mode === "mjpeg") {
      return;
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      timerId = setTimeout(tick, SNAPSHOT_POLL_INTERVAL_MS);
    };

    const tick = () => {
      if (cancelled) return;
      if (isPausedLiveViewRef.current || snapshotInFlightRef.current) {
        scheduleNext();
        return;
      }

      snapshotInFlightRef.current = true;
      const nextUrl = buildLiveViewUrl(resolvedBridgeUrl, "snapshot", path, Date.now());
      const loader = new Image();
      loader.onload = () => {
        snapshotInFlightRef.current = false;
        if (!cancelled) {
          setLiveViewError(false);
          setLiveViewUrl(nextUrl);
          scheduleNext();
        }
      };
      loader.onerror = () => {
        snapshotInFlightRef.current = false;
        if (!cancelled) {
          setLiveViewError(true);
          timerId = setTimeout(tick, 1000);
        }
      };
      loader.src = nextUrl;
    };

    tick();

    return () => {
      cancelled = true;
      snapshotInFlightRef.current = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [activeEngine, dslrReady, resolvedBridgeUrl, dslrHealth]);

  const capturePhoto = useCallback(
    async (options?: { slotIndex?: number; totalSlots?: number }): Promise<CapturePhotoResult | null> => {
      if (activeEngine === "browser") {
        const dataUrl = browserCamera.capturePhoto();
        if (!dataUrl) return null;
        return {
          dataUrl,
          mirrored: browserCamera.facingMode === "user",
        };
      }

      if (!resolvedBridgeUrl) {
        throw new Error("DSLR Bridge belum terhubung.");
      }

      isPausedLiveViewRef.current = true;
      try {
        const result = await captureDslrPhoto(
          resolvedBridgeUrl,
          {
            slotIndex: options?.slotIndex,
            totalSlots: options?.totalSlots,
          },
          dslrHealth?.capturePath || "/capture"
        );
        const finalDataUrl = dslrMirrorCapture
          ? await mirrorImageDataUrl(result.dataUrl)
          : result.dataUrl;
        return {
          dataUrl: finalDataUrl,
          mirrored: dslrMirrorCapture,
        };
      } finally {
        isPausedLiveViewRef.current = false;
      }
    },
    [
      activeEngine,
      browserCamera,
      resolvedBridgeUrl,
      dslrHealth?.capturePath,
      dslrMirrorCapture,
    ]
  );

  const handleDslrLiveViewError = useCallback(() => {
    setLiveViewError(true);
    if (dslrHealth?.liveViewMode === "mjpeg") {
      refreshMjpegStream(1200);
    }
  }, [dslrHealth?.liveViewMode, refreshMjpegStream]);

  const handleDslrLiveViewLoad = useCallback(() => {
    clearMjpegReconnectTimer();
    setLiveViewError(false);
  }, [clearMjpegReconnectTimer]);

  const isDslrActive = activeEngine === "dslr";
  const hasPermission = isDslrActive ? dslrReady : browserCamera.hasPermission;
  const error = isDslrActive ? dslrError : browserCamera.error;

  return {
    // Shared unified interface
    activeEngine,
    isDslrActive,
    hasPermission,
    error,
    fallbackNotice,
    cameraName: isDslrActive ? dslrHealth?.cameraName || "DSLR Bridge" : null,
    dslrMirrorPreview,
    dslrLiveViewUrl: liveViewUrl,
    dslrLiveViewMode: dslrHealth?.liveViewMode ?? "snapshot",
    dslrLiveViewSupported: isDslrActive ? Boolean(dslrHealth?.liveViewSupported) : false,
    dslrLiveViewError: liveViewError,
    onDslrLiveViewError: handleDslrLiveViewError,
    onDslrLiveViewLoad: handleDslrLiveViewLoad,

    // Browser camera pass-through
    videoRef: browserCamera.videoRef,
    facingMode: browserCamera.facingMode,
    hasMultipleCameras: isDslrActive ? false : browserCamera.hasMultipleCameras,
    switchCamera: browserCamera.switchCamera,

    // Lifecycle & actions
    requestPermission: probeAndInitialize,
    switchToBrowserFallback,
    stopCamera,
    capturePhoto,
  };
}
