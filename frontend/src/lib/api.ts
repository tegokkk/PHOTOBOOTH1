// Empty string uses same-origin `/api/*` routes (unified Vercel deployment & local LAN kiosk).
// If NEXT_PUBLIC_API_URL points to localhost during local dev, automatically fall back to
// same-origin `/api/*` when opened from another device over LAN (e.g. iPad -> http://192.168.x.x:3000).
function resolveApiUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  if (!raw) return "";
  if (
    typeof window !== "undefined" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw) &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return "";
  }
  return raw;
}

export const API_URL = resolveApiUrl();
