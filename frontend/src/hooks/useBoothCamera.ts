"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCamera } from "@/hooks/useCamera";
import { useAppStore } from "@/store/useAppStore";
import {
  buildLiveViewUrl,
  captureDslrPhoto,
  checkDslrBridgeHealth,
  mirrorImageDataUrl,
  resolveEffectiveBridgeUrl,
  shouldProbeDslrBridge,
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
  const effectiveBridgeUrl = resolveEffectiveBridgeUrl(dslrBridgeUrl);

  // Immediately start in browser mode unless DSLR bridge should be probed.
  const initialShouldProbe = shouldProbeDslrBridge(cameraMode, effectiveBridgeUrl);
  const [activeEngine, setActiveEngine] = useState<ActiveCameraEngine>(
    initialShouldProbe ? "dslr" : "browser"
  );
  const [dslrReady, setDslrReady] = useState<boolean | null>(
    initialShouldProbe ? null : false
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

  const stopBrowserCamera = browserCamera.stopCamera;
  const requestBrowserPermission = browserCamera.requestPermission;

  const activateBrowserEngine = useCallback(
    (notice: string | null = null) => {
      setActiveEngine("browser");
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

    const shouldProbe = shouldProbeDslrBridge(cameraMode, effectiveBridgeUrl);
    if (!shouldProbe) {
      activateBrowserEngine(null);
      return;
    }

    // Stop any running webcam stream while probing DSLR bridge
    stopBrowserCamera();
    setActiveEngine("dslr");
    setDslrReady(null);
    setDslrError(null);
    setFallbackNotice(null);
    setLiveViewError(false);

    if (!effectiveBridgeUrl) {
      if (cameraMode === "auto") {
        activateBrowserEngine(null);
        return;
      }
      setDslrReady(false);
      setDslrError(
        "URL DSLR Bridge belum diatur. Buka Pengaturan Kamera di layar awal atau pakai kamera perangkat."
      );
      return;
    }

    const health = await checkDslrBridgeHealth(effectiveBridgeUrl);
    if (currentProbeId !== probeIdRef.current) return;

    setDslrHealth(health);

    if (health.ok && health.connected) {
      setActiveEngine("dslr");
      setDslrReady(true);
      setDslrError(null);
      setLiveViewError(false);
      if (health.liveViewSupported) {
        setLiveViewUrl(
          buildLiveViewUrl(
            effectiveBridgeUrl,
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

    // In auto mode, seamlessly fall back to the device/iPad camera so booth never stops.
    if (cameraMode === "auto") {
      activateBrowserEngine(
        "DSLR Bridge tidak terdeteksi — otomatis menggunakan kamera perangkat."
      );
      return;
    }

    // In forced DSLR mode, keep error visible with retry + emergency fallback to iPad camera.
    setActiveEngine("dslr");
    setDslrReady(false);
    setDslrError(
      health.error || "Kamera DSLR belum terhubung ke laptop bridge."
    );
  }, [cameraMode, effectiveBridgeUrl, activateBrowserEngine, stopBrowserCamera]);

  const switchToBrowserFallback = useCallback(() => {
    forcedBrowserFallbackRef.current = true;
    probeIdRef.current++;
    activateBrowserEngine("Menggunakan kamera perangkat sebagai cadangan.");
  }, [activateBrowserEngine]);

  const stopCamera = useCallback(() => {
    probeIdRef.current++;
    isPausedLiveViewRef.current = true;
    setLiveViewUrl("");
    stopBrowserCamera();
  }, [stopBrowserCamera]);

  useEffect(() => {
    const probeCounter = probeIdRef;
    const pauseFlag = isPausedLiveViewRef;
    return () => {
      probeCounter.current++;
      pauseFlag.current = true;
    };
  }, []);

  // Snapshot polling loop when DSLR bridge uses snapshot live view mode
  useEffect(() => {
    if (
      activeEngine !== "dslr" ||
      !dslrReady ||
      !effectiveBridgeUrl ||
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
      const nextUrl = buildLiveViewUrl(effectiveBridgeUrl, "snapshot", path, Date.now());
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
  }, [activeEngine, dslrReady, effectiveBridgeUrl, dslrHealth]);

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

      if (!effectiveBridgeUrl) {
        throw new Error("URL DSLR Bridge belum diatur.");
      }

      isPausedLiveViewRef.current = true;
      try {
        const result = await captureDslrPhoto(
          effectiveBridgeUrl,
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
      effectiveBridgeUrl,
      dslrHealth?.capturePath,
      dslrMirrorCapture,
    ]
  );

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
    dslrLiveViewSupported: isDslrActive ? Boolean(dslrHealth?.liveViewSupported) : false,
    dslrLiveViewError: liveViewError,
    onDslrLiveViewError: () => setLiveViewError(true),
    onDslrLiveViewLoad: () => setLiveViewError(false),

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
