"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useUIStore } from "@/store/useUIStore";
import { API_URL } from "@/lib/api";
import {
  checkDslrBridgeHealth,
  fetchAutoRegisteredBridge,
  getEnvDslrBridgeUrl,
  hasMixedContentRisk,
  normalizeBridgeUrl,
  resolveEffectiveBridgeUrl,
  type AutoRegisteredBridge,
  type CameraMode,
  type DslrBridgeHealth,
} from "@/lib/dslrBridge";

interface OperatorCameraModalProps {
  open: boolean;
  onClose: () => void;
}

const CAMERA_MODE_OPTIONS: Array<{
  value: CameraMode;
  title: string;
  desc: string;
  icon: string;
}> = [
  {
    value: "auto",
    title: "Otomatis (Direkomendasikan)",
    desc: "Pakai DSLR jika bridge aktif; otomatis kembali ke kamera iPad jika DSLR tidak terhubung.",
    icon: "auto_awesome",
  },
  {
    value: "browser",
    title: "Kamera Perangkat (iPad / Webcam)",
    desc: "Selalu memakai kamera bawaan perangkat tanpa menghubungi laptop bridge.",
    icon: "tablet_mac",
  },
  {
    value: "dslr",
    title: "Wajib DSLR Bridge",
    desc: "Selalu menghubungkan ke kamera DSLR di laptop (tetap ada tombol darurat ke kamera iPad).",
    icon: "photo_camera",
  },
];

export function OperatorCameraModal({ open, onClose }: OperatorCameraModalProps) {
  if (!open) return null;
  return <OperatorCameraModalContent onClose={onClose} />;
}

function OperatorCameraModalContent({ onClose }: { onClose: () => void }) {
  const {
    cameraMode,
    setCameraMode,
    dslrBridgeUrl,
    setDslrBridgeUrl,
    dslrMirrorPreview,
    setDslrMirrorPreview,
    dslrMirrorCapture,
    setDslrMirrorCapture,
    resetCameraSettings,
  } = useAppStore();
  const { showToast } = useUIStore();

  const [draftMode, setDraftMode] = useState<CameraMode>(cameraMode);
  const [draftUrl, setDraftUrl] = useState(dslrBridgeUrl);
  const [draftMirrorPreview, setDraftMirrorPreview] = useState(dslrMirrorPreview);
  const [draftMirrorCapture, setDraftMirrorCapture] = useState(dslrMirrorCapture);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<DslrBridgeHealth | null>(null);
  const [autoBridge, setAutoBridge] = useState<AutoRegisteredBridge | null>(null);

  const envBridgeUrl = getEnvDslrBridgeUrl();
  const effectiveUrl = resolveEffectiveBridgeUrl(draftUrl) || autoBridge?.bridgeUrl || "";
  const mixedContentWarning = hasMixedContentRisk(effectiveUrl);

  useEffect(() => {
    let active = true;
    void fetchAutoRegisteredBridge(API_URL).then((info) => {
      if (active) setAutoBridge(info);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    let targetUrl = resolveEffectiveBridgeUrl(draftUrl);
    if (!targetUrl) {
      const latestAuto = await fetchAutoRegisteredBridge(API_URL);
      setAutoBridge(latestAuto);
      if (latestAuto.active && latestAuto.bridgeUrl) {
        targetUrl = latestAuto.bridgeUrl;
      }
    }

    if (!targetUrl) {
      setIsTesting(false);
      setTestResult({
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
        error: "Belum ada laptop DSLR Bridge aktif. Jalankan start-dslr-bridge.bat di laptop atau isi URL manual.",
      });
      return;
    }

    const result = await checkDslrBridgeHealth(targetUrl, 5000);
    setTestResult(result);
    setIsTesting(false);
  };

  const handleSave = () => {
    const cleanedUrl = draftUrl.trim() ? normalizeBridgeUrl(draftUrl) : "";
    if (draftUrl.trim() && !cleanedUrl) {
      showToast("Format URL DSLR Bridge tidak valid.", "error");
      return;
    }
    setCameraMode(draftMode);
    setDslrBridgeUrl(cleanedUrl);
    setDslrMirrorPreview(draftMirrorPreview);
    setDslrMirrorCapture(draftMirrorCapture);
    showToast("Pengaturan kamera booth berhasil disimpan.", "success");
    onClose();
  };

  const handleReset = () => {
    resetCameraSettings();
    setDraftMode("auto");
    setDraftUrl("");
    setDraftMirrorPreview(true);
    setDraftMirrorCapture(true);
    setTestResult(null);
    showToast("Pengaturan kamera dikembalikan ke default.", "info");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="operator-camera-title"
    >
      <div className="w-full max-w-lg rounded-[2rem] bg-white p-5 sm:p-6 text-left text-black shadow-2xl border-2 border-[#0038FF]/15 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0038FF] text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-2xl">
                settings_input_hdmi
              </span>
            </div>
            <div>
              <h2
                id="operator-camera-title"
                className="text-base font-black uppercase tracking-tight text-black"
              >
                Pengaturan Kamera & DSLR Bridge
              </h2>
              <p className="text-xs font-semibold text-black/60 mt-0.5">
                Khusus operator · Tersimpan otomatis di perangkat ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 shrink-0 rounded-full bg-[#F8F9FA] hover:bg-gray-200 text-black flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup pengaturan kamera"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Camera mode selector */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-black/70">
              Mode Sumber Kamera
            </label>
            <div className="grid grid-cols-1 gap-2">
              {CAMERA_MODE_OPTIONS.map((option) => {
                const selected = draftMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDraftMode(option.value)}
                    className={`w-full text-left rounded-2xl border-2 p-3 transition-all flex items-start gap-3 cursor-pointer ${
                      selected
                        ? "border-[#0038FF] bg-[#0038FF]/5 shadow-xs"
                        : "border-gray-200 bg-[#F8F9FA] hover:border-gray-300"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        selected
                          ? "bg-[#0038FF] text-white"
                          : "bg-white text-black/70 border border-gray-200"
                      }`}
                    >
                      <span className="material-symbols-outlined text-lg">
                        {option.icon}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black uppercase text-black">
                        {option.title}
                      </div>
                      <p className="text-[11px] font-semibold text-black/60 leading-snug mt-0.5">
                        {option.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* DSLR Bridge URL */}
          <div className="space-y-2 rounded-2xl bg-[#F8F9FA] border border-gray-200 p-3.5">
            {autoBridge?.active && !draftUrl.trim() && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-base shrink-0">
                  wifi_tethering
                </span>
                <div className="min-w-0">
                  <div>Auto-Connect Laptop Aktif</div>
                  <div className="text-[11px] font-mono font-semibold truncate opacity-80">
                    {autoBridge.cameraName || autoBridge.driver || "DSLR Bridge"} · {autoBridge.bridgeUrl}
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="dslr-bridge-url-input"
                className="text-xs font-black uppercase tracking-wider text-black/80"
              >
                Alamat Manual DSLR Bridge (Opsional)
              </label>
              {envBridgeUrl && !draftUrl.trim() && (
                <span className="text-[10px] font-bold text-[#0038FF] bg-[#0038FF]/10 px-2 py-0.5 rounded-full">
                  Default ENV aktif
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="dslr-bridge-url-input"
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder={
                  autoBridge?.bridgeUrl || envBridgeUrl || "Kosongkan untuk Auto-Connect"
                }
                className="flex-1 min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-xs font-mono font-bold text-black focus:outline-none focus:border-[#0038FF]"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className="shrink-0 min-h-[42px] px-4 rounded-xl bg-[#0038FF] hover:bg-[#002db3] text-white font-black text-xs uppercase transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isTesting ? "Tes..." : "Tes Koneksi"}
              </button>
            </div>
            <p className="text-[11px] font-medium text-black/55 leading-relaxed">
              Biarkan kosong — saat <strong>start-dslr-bridge.bat</strong> dijalankan di laptop, iPad otomatis terhubung tanpa perlu copas link.
            </p>

            {mixedContentWarning && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] font-semibold text-amber-900">
                Website dibuka via <strong>HTTPS</strong>, sedangkan bridge memakai <strong>HTTP</strong>. Safari iPad bisa memblokir koneksi ini — gunakan URL bridge HTTPS (tunnel/sertifikat lokal) atau buka web di jaringan lokal HTTP.
              </div>
            )}

            {testResult && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-bold flex items-start gap-2 ${
                  testResult.ok && testResult.connected
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                <span className="material-symbols-outlined text-base shrink-0 mt-0.5">
                  {testResult.ok && testResult.connected ? "check_circle" : "error"}
                </span>
                <div>
                  {testResult.ok && testResult.connected ? (
                    <>
                      <div>
                        Terhubung ke {testResult.cameraName || "DSLR Bridge"}
                      </div>
                      <div className="text-[11px] font-semibold opacity-80">
                        Live View: {testResult.liveViewSupported ? testResult.liveViewMode.toUpperCase() : "Tidak aktif"}
                        {testResult.printSupported
                          ? ` · Auto-Print: ${testResult.printerName || "Aktif"}`
                          : ""}
                      </div>
                    </>
                  ) : (
                    <div>{testResult.error || "Gagal terhubung ke DSLR Bridge."}</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mirror options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8F9FA] border border-gray-200 px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="text-xs font-black text-black">Mirror Live View</div>
                <div className="text-[10px] font-semibold text-black/55">
                  Tampilan layar seperti cermin
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftMirrorPreview}
                onChange={(e) => setDraftMirrorPreview(e.target.checked)}
                className="w-5 h-5 accent-[#0038FF]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8F9FA] border border-gray-200 px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="text-xs font-black text-black">Mirror Hasil Foto</div>
                <div className="text-[10px] font-semibold text-black/55">
                  Samakan arah hasil foto dengan layar cermin
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftMirrorCapture}
                onChange={(e) => setDraftMirrorCapture(e.target.checked)}
                className="w-5 h-5 accent-[#0038FF]"
              />
            </label>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-5 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[42px] px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-black/75 font-black text-xs uppercase transition-colors cursor-pointer"
          >
            Reset Default
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-full bg-[#F8F9FA] hover:bg-gray-200 text-black font-black text-xs uppercase border border-gray-200 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[42px] px-5 rounded-full bg-[#CCFF00] hover:bg-[#b8e600] text-black font-black text-xs uppercase border-2 border-black/10 shadow-md transition-all cursor-pointer"
            >
              Simpan Pengaturan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
