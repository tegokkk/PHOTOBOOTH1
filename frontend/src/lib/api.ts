// Empty string uses same-origin `/api/*` routes (unified Vercel deployment).
// Set NEXT_PUBLIC_API_URL only if pointing to a separate external backend origin.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
