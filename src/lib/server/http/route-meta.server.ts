export const DEFAULT_BODY_LIMIT_BYTES = 1_048_576;
export const UPLOAD_BODY_LIMIT_BYTES = 54_525_952;
export const READ_TIMEOUT_MS = 10_000;
export const WRITE_TIMEOUT_MS = 15_000;
export const LONG_TIMEOUT_MS = 25_000;

const ACCESS_KINDS = ["public", "session", "session-or-key", "admin", "signed:stripe", "signed:unsubscribe"] as const;

export type Access = (typeof ACCESS_KINDS)[number];

export interface RateLimitRule {
  name: string;
  limit: number;
  windowMs: number;
}

export interface RouteSecurity {
  access: Access;
  bodyLimitBytes: number;
  timeoutMs: number;
  rateLimit: RateLimitRule | null;
  rawBody: boolean;
  cookieAuth: boolean;
}

export type RouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export function rateLimitRule(name: string, limit = 20, windowMs = 60_000): RateLimitRule {
  return { name, limit, windowMs };
}

export function routeSecurity(
  method: RouteMethod,
  options: Partial<RouteSecurity> & { access: Access },
): RouteSecurity {
  return {
    bodyLimitBytes: DEFAULT_BODY_LIMIT_BYTES,
    timeoutMs: method === "GET" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS,
    rateLimit: null,
    rawBody: false,
    cookieAuth: !options.access.startsWith("signed:"),
    ...options,
  };
}

function isRateLimit(value: unknown): value is RateLimitRule | null {
  if (value === null) return true;
  if (typeof value !== "object") return false;
  const rule = value as Partial<RateLimitRule>;
  return typeof rule.name === "string" && typeof rule.limit === "number" && typeof rule.windowMs === "number";
}

export function isRouteSecurity(value: unknown): value is RouteSecurity {
  if (typeof value !== "object" || value === null) return false;
  const security = value as Partial<RouteSecurity>;
  return (
    (ACCESS_KINDS as readonly unknown[]).includes(security.access) &&
    typeof security.bodyLimitBytes === "number" &&
    typeof security.timeoutMs === "number" &&
    typeof security.rawBody === "boolean" &&
    typeof security.cookieAuth === "boolean" &&
    isRateLimit(security.rateLimit)
  );
}
