export const FRAME_OPTIONS = "DENY";
export const STRICT_TRANSPORT_SECURITY = "max-age=63072000; includeSubDomains; preload";

export const PAGE_HEADERS: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": FRAME_OPTIONS,
};
