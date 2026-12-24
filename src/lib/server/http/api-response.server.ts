import { FRAME_OPTIONS, STRICT_TRANSPORT_SECURITY } from "#lib/server/http/security-headers.server.ts";
import { createLogger } from "#lib/server/logger.ts";

const logger = createLogger("api");

const API_HEADERS: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Origin-Agent-Cluster": "?1",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": STRICT_TRANSPORT_SECURITY,
  "X-Content-Type-Options": "nosniff",
  "X-DNS-Prefetch-Control": "off",
  "X-Download-Options": "noopen",
  "X-Frame-Options": FRAME_OPTIONS,
  "X-Permitted-Cross-Domain-Policies": "none",
  "X-XSS-Protection": "0",
};

const REQUEST_ERROR_CODES = new Set([
  "invalid_json",
  "method_override_rejected",
  "proto_pollution",
  "prototype_pollution_rejected",
  "validation_failed",
]);

const malformed = new WeakSet<Request>();

export function markMalformed(request: Request): void {
  malformed.add(request);
}

export function withHeaders(response: Response, headers: Record<string, string>): Response {
  const merged = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) merged.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
}

interface ErrorEnvelope {
  code: string;
  message: string;
  status: number;
  details?: unknown;
}

interface HyperIssue {
  message: string;
  path: string[];
}

function platformError(status: number): ErrorEnvelope {
  if (status === 404 || status === 405) return { code: "not_found", message: "Not found", status: 404 };
  if (status === 413) return { code: "payload_too_large", message: "Payload too large", status };
  if (status === 504) return { code: "timeout", message: "Request timed out", status };
  return { code: "internal", message: "Internal Server Error", status: 500 };
}

function validationDetails(details: unknown): unknown {
  const issues = (details as { issues?: HyperIssue[] } | undefined)?.issues;
  if (!issues) return details;
  return issues.map(({ message, path }) => ({ message, path: path.join(".") }));
}

function envelope(status: number, error: Partial<ErrorEnvelope> | undefined): ErrorEnvelope {
  if (status === 500 || typeof error?.code !== "string") return platformError(status);
  const { code, message = "", details } = error;
  if (code === "validation_failed") {
    return { code: "bad_request", message: "Validation failed", status, details: validationDetails(details) };
  }
  if (REQUEST_ERROR_CODES.has(code)) return { code: "bad_request", message, status };
  if (code === "payload_too_large" || status === 504) return platformError(status);
  return { code, message, status, ...(details === undefined ? {} : { details }) };
}

async function readError(response: Response): Promise<{ error?: Partial<ErrorEnvelope>; text: string }> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { error?: Partial<ErrorEnvelope>; message?: unknown } | null;
    return { text, ...(typeof body?.error === "object" ? { error: body.error } : {}) };
  } catch {
    return { text };
  }
}

function isRewriteNeeded(text: string, next: ErrorEnvelope, status: number): boolean {
  return text !== JSON.stringify({ error: next }) || next.status !== status;
}

function withApiHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  headers.delete("permissions-policy");
  for (const [name, value] of Object.entries(API_HEADERS)) headers.set(name, value);
  return headers;
}

export async function finalizeApiResponse(response: Response, request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  const { status } = response;
  const passThrough =
    status < 400 ||
    (status < 500 && pathname.startsWith("/api/auth/")) ||
    (status === 503 && pathname === "/api/health");
  if (passThrough) {
    const headers = withApiHeaders(response.headers);
    return new Response(response.body, { status, statusText: response.statusText, headers });
  }
  const { error, text } = await readError(response);
  const next = malformed.has(request)
    ? { code: "bad_request", message: "Request body is malformed.", status: 400 }
    : envelope(status, error);
  if (next.code === "internal") logger.error("Request failed", { path: pathname, status, reason: error?.message });
  const headers = withApiHeaders(response.headers);
  if (!isRewriteNeeded(text, next, status)) return new Response(text, { status, headers });
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify({ error: next }), { status: next.status, headers });
}

export function internalError(error: unknown, request: Request): Response {
  logger.error("Unexpected error", { error, path: new URL(request.url).pathname });
  return Response.json({ error: platformError(500) }, { status: 500 });
}
