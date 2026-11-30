"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { useUIStore } from "@/store/useUIStore";
import { Button } from "@/components/ui/Button";

export interface SessionTokenItem {
  id: string;
  code: string;
  durationSeconds: number;
  status: "unused" | "active" | "completed" | "expired" | "revoked" | string;
  note: string | null;
  createdAt: string;
  activatedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
}

interface AdminSessionTokensProps {
  operatorPin: string;
  tokens: SessionTokenItem[];
  onRefresh: () => Promise<void> | void;
}

function formatCode(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  return code;
}

function formatRemaining(expiresAt: string | null, nowMs: number): string | null {
  if (!expiresAt) return null;
  const diff = Math.ceil((new Date(expiresAt).getTime() - nowMs) / 1000);
  if (diff <= 0) return "00:00";
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getStatusBadge(status: string, remaining: string | null) {
  switch (status) {
    case "unused":
      return {
        label: "Belum Dipakai",
        cls: "bg-[#0038FF]/10 text-[#0038FF] border-[#0038FF]/20",
      };
    case "active":
      return {
        label: remaining ? `Aktif · ${remaining}` : "Aktif",
        cls: "bg-[#CCFF00] text-black border-black/15",
      };
    case "completed":
      return {
        label: "Selesai",
        cls: "bg-gray-100 text-gray-700 border-gray-200",
      };
    case "expired":
      return {
        label: "Waktu Habis",
        cls: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "revoked":
      return {
        label: "Dibatalkan",
        cls: "bg-red-100 text-red-700 border-red-200",
      };
    default:
      return {
        label: status,
        cls: "bg-gray-100 text-gray-700 border-gray-200",
      };
  }
}

export function AdminSessionTokens({
  operatorPin,
  tokens,
  onRefresh,
}: AdminSessionTokensProps) {
  const { showToast } = useUIStore();
  const [note, setNote] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [latestToken, setLatestToken] = useState<SessionTokenItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreating) return;
    setIsCreating(true);
    try {
      const response = await fetch(`${API_URL}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-operator-pin": operatorPin,
        },
        body: JSON.stringify({
          durationSeconds: 360,
          note: note.trim() || undefined,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data) {
        showToast(payload?.message || "Gagal membuat token sesi.", "error");
        return;
      }

      setLatestToken(payload.data);
      setNote("");
      showToast(`Token ${payload.data.code} siap diberikan ke pelanggan!`, "success");
      await onRefresh();
    } catch {
      showToast("Gagal menghubungi server saat membuat token.", "error");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Token ${code} disalin.`, "success");
    } catch {
      showToast(`Kode token: ${code}`, "info");
    }
  };

  const handleRevoke = async (token: SessionTokenItem) => {
    try {
      const response = await fetch(`${API_URL}/api/sessions/${token.id}`, {
        method: "DELETE",
        headers: { "x-operator-pin": operatorPin },
      });
      if (!response.ok) {
        showToast("Gagal membatalkan token.", "error");
        return;
      }
      if (latestToken?.id === token.id) setLatestToken(null);
      showToast(`Token ${token.code} dibatalkan.`, "info");
      await onRefresh();
    } catch {
      showToast("Gagal menghubungi server.", "error");
    }
  };

  return (
    <section className="bg-white rounded-[2rem] shadow-2xl p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0038FF] text-[#CCFF00] flex items-center justify-center shrink-0 shadow-sm">
            <span
              className="material-symbols-outlined text-2xl"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              confirmation_number
            </span>
          </div>
          <div>
            <h2 className="text-lg font-black uppercase text-black">
              Token Sesi Kasir (6 Menit)
            </h2>
            <p className="text-xs font-semibold text-black/60">
              Buat token setelah pembayaran di kasir. Waktu 6 menit baru mulai berjalan saat token dimasukkan di booth.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <input
            type="text"
            placeholder="Catatan opsional (mis. QRIS / Nama)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            className="rounded-full bg-[#F8F9FA] border border-gray-200 px-4 py-2.5 text-xs font-semibold text-black placeholder:text-black/40 focus:outline-none focus:border-[#0038FF] sm:w-56"
          />
          <Button type="submit" variant="primary" size="sm" disabled={isCreating}>
            <span className="material-symbols-outlined mr-1.5 text-lg">
              {isCreating ? "hourglass_top" : "add_circle"}
            </span>
            {isCreating ? "Membuat..." : "Buat Token (6 Menit)"}
          </Button>
        </form>
      </div>

      {latestToken && (
        <div className="rounded-2xl bg-[#0038FF] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-[#CCFF00]">
              Token Terbaru — Berikan ke Pelanggan
            </span>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-4xl font-black tracking-[0.2em] text-white">
                {formatCode(latestToken.code)}
              </span>
              <span className="text-xs font-bold text-white/80">
                Durasi 6 menit
              </span>
            </div>
            {latestToken.note && (
              <p className="text-xs font-semibold text-white/75 mt-1">
                Catatan: {latestToken.note}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleCopy(latestToken.code)}
            className="px-5 py-3 rounded-full bg-[#CCFF00] hover:bg-white text-black font-black text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-lg">content_copy</span>
            Salin Token
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        {tokens.length === 0 ? (
          <p className="text-xs font-semibold text-black/50 text-center py-6 bg-[#F8F9FA] rounded-2xl border border-dashed border-gray-200">
            Belum ada token sesi. Klik &quot;Buat Token (6 Menit)&quot; setelah pelanggan membayar di kasir.
          </p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-black uppercase tracking-wider text-black/50">
                <th className="py-2.5 pr-3">Kode Token</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Catatan</th>
                <th className="py-2.5 px-3">Dibuat</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {tokens.map((token) => {
                const remaining =
                  token.status === "active" ? formatRemaining(token.expiresAt, nowMs) : null;
                const effectiveStatus =
                  token.status === "active" && remaining === "00:00" ? "expired" : token.status;
                const badge = getStatusBadge(effectiveStatus, remaining);
                const canRevoke = effectiveStatus === "unused" || effectiveStatus === "active";

                return (
                  <tr key={token.id} className="hover:bg-[#F8F9FA]/70">
                    <td className="py-3 pr-3 font-mono text-sm font-black tracking-widest text-black">
                      {formatCode(token.code)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-black border ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-black/70">
                      {token.note || "—"}
                    </td>
                    <td className="py-3 px-3 font-semibold text-black/55 whitespace-nowrap">
                      {new Date(token.createdAt).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(token.code)}
                        className="px-2.5 py-1.5 rounded-full bg-[#F8F9FA] hover:bg-gray-200 text-black font-bold text-[11px] border border-gray-200 cursor-pointer"
                      >
                        Salin
                      </button>
                      {canRevoke && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(token)}
                          className="px-2.5 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px] border border-red-200 cursor-pointer"
                        >
                          Batalkan
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
