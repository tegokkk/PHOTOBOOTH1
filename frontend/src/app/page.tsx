"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useUIStore } from "@/store/useUIStore";
import { FrameSelectionScreen } from "@/components/booth/FrameSelectionScreen";
import { CameraScreen } from "@/components/booth/CameraScreen";
import { PhotoPreviewScreen } from "@/components/booth/PhotoPreviewScreen";
import { LandingScreen } from "@/components/booth/LandingScreen";
import { PhotoReviewScreen } from "@/components/booth/PhotoReviewScreen";
import { AnimatePresence, motion } from "framer-motion";

export default function Home() {
  const { currentStep, isSessionOpen, sessionExpiresAt, endSession } = useAppStore();
  const { showToast } = useUIStore();

  useEffect(() => {
    if (!isSessionOpen || !sessionExpiresAt) return;

    const expiresAtMs = new Date(sessionExpiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) return;

    let warnedOneMinute = false;

    const checkExpiry = () => {
      const remainingMs = expiresAtMs - Date.now();
      if (remainingMs <= 0) {
        showToast("Waktu sesi 6 menit telah habis. Terima kasih!", "info");
        void endSession("expired");
        return;
      }
      if (!warnedOneMinute && remainingMs <= 60_000) {
        warnedOneMinute = true;
        showToast("Sisa waktu sesi kurang dari 1 menit!", "info");
      }
    };

    checkExpiry();
    const timer = window.setInterval(checkExpiry, 1000);
    return () => window.clearInterval(timer);
  }, [isSessionOpen, sessionExpiresAt, endSession, showToast]);

  if (currentStep !== "landing" && !isSessionOpen) {
    return <LandingScreen />;
  }

  const renderStep = () => {
    switch (currentStep) {
      case "landing":
        return <LandingScreen />;
      case "frame-selection":
        return <FrameSelectionScreen />;
      case "camera":
        return <CameraScreen />;
      case "review":
        return <PhotoReviewScreen />;
      case "preview":
        return <PhotoPreviewScreen />;
      default:
        return <LandingScreen />;
    }
  };

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={currentStep}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="w-full flex-grow flex flex-col"
      >
        {renderStep()}
      </motion.div>
    </AnimatePresence>
  );
}
