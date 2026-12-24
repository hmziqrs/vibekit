import { ApiError } from "#lib/server/http/errors.server.ts";

export type Role = "user" | "admin";

export interface AnonymousPrincipal {
  kind: "anonymous";
  rejectedKey?: boolean;
}

export interface SessionPrincipal {
  kind: "session";
  userId: string;
  role: Role;
  sessionId: string;
  impersonatorId: string | null;
  twoFactorEnabled: boolean;
}

export interface ApiKeyPrincipal {
  kind: "api-key";
  userId: string;
  role: Role;
  keyId: string;
  scopes: string[];
  rateLimit: number | null;
}

export type Principal = AnonymousPrincipal | SessionPrincipal | ApiKeyPrincipal;

export interface Identity {
  principal: Principal;
  clientAddress: string;
}

const identities = new WeakMap<Request, Identity>();

export function setIdentity(request: Request, identity: Identity): void {
  identities.set(request, identity);
}

export function principalOf(request: Request): Principal {
  return identities.get(request)?.principal ?? { kind: "anonymous" };
}

export function clientAddressOf(request: Request): string {
  return identities.get(request)?.clientAddress ?? "unknown";
}

export function requirePrincipal(request: Request): SessionPrincipal | ApiKeyPrincipal {
  const principal = principalOf(request);
  if (principal.kind === "anonymous") throw new ApiError(401, "unauthorized", "Unauthorized");
  return principal;
}
