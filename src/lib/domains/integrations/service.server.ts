import type { Db } from "#lib/server/db/client.server.ts";
import type { Env } from "#lib/server/env.server.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { emitEvent } from "#lib/server/events.ts";
import { ApiError, errorResponse } from "#lib/server/http/errors.server.ts";
import {
  consumeOAuthState,
  exchangeCodeForTokens,
  generateOAuthParams,
  generateOAuthState,
  getAuthorizationUrl,
} from "#lib/server/integrations/oauth.ts";
import { getAvailableProviders, getProvider } from "#lib/server/integrations/providers.ts";
import {
  checkIntegrationHealth,
  createIntegration,
  disconnectIntegration,
  getIntegration,
  listAllIntegrations,
  listIntegrations,
} from "#lib/server/integrations/service.ts";
import { createLogger } from "#lib/server/logger.ts";

export { dispatchToIntegrations } from "#lib/server/integrations/dispatch.ts";

const logger = createLogger("integrations");
const MASK = "••••••••";
const SETTINGS_PAGE = "/app/settings/integrations";

export interface IntegrationContext {
  db: Db;
  env: Pick<Env, "origin" | "providerEnv">;
}

function announce(db: Db, userId: string, action: string, entityId: string) {
  return emitEvent(db, { action, entityId, entityType: "integration", userId });
}

export const providersFor = ({ env }: IntegrationContext) => ({ providers: getAvailableProviders(env.providerEnv) });

export async function ownIntegrations(db: Db, userId: string) {
  const rows = await listIntegrations(db, userId);
  return {
    integrations: rows.map((row) => ({ ...row, accessToken: MASK, refreshToken: row.refreshToken ? MASK : null })),
  };
}

export async function allIntegrations(db: Db, options: { limit: number; provider?: string; status?: string }) {
  const rows = await listAllIntegrations(db, options);
  return {
    integrations: rows.map((row) => ({
      ...row,
      accessToken: row.accessToken ? MASK : null,
      refreshToken: row.refreshToken ? MASK : null,
    })),
  };
}

export async function connect({ db, env }: IntegrationContext, userId: string, provider: string) {
  const known = getProvider(provider);
  if (!known) throw new NotFoundError();
  if (!env.providerEnv[known.clientIdEnvKey] || !env.providerEnv[known.clientSecretEnvKey]) {
    throw new ApiError(503, "unavailable", "Provider not configured");
  }
  const { codeVerifier } = generateOAuthParams();
  const state = await generateOAuthState(db, { codeVerifier, provider, userId });
  return { url: getAuthorizationUrl(provider, state, codeVerifier, env.providerEnv, env.origin).toString() };
}

export async function disconnect(db: Db, userId: string, id: string) {
  if (!(await disconnectIntegration(db, id, userId))) throw new NotFoundError();
  await announce(db, userId, "integration.disconnected", id);
  return { success: true };
}

async function healthOf(db: Db, id: string) {
  const result = await checkIntegrationHealth(db, id);
  if (!result) throw new NotFoundError();
  return result;
}

export async function ownHealth(db: Db, userId: string, id: string) {
  if (!(await getIntegration(db, id, userId))) throw new NotFoundError();
  const result = await healthOf(db, id);
  await announce(db, userId, result.status === "error" ? "integration.error" : "integration.health_check", id);
  return result;
}

export async function adminHealth(db: Db, adminId: string, id: string) {
  const result = await healthOf(db, id);
  await announce(db, adminId, "integration.health_check", id);
  return result;
}

function refused(message: string): Response {
  return errorResponse(400, "bad_request", message);
}

export async function completeOAuth(
  { db, env }: IntegrationContext,
  provider: string,
  { code, state }: { code: string | undefined; state: string | undefined },
): Promise<Response> {
  if (!code || !state) return refused("Missing code or state");
  const stored = await consumeOAuthState(db, state);
  if (!stored) return refused("Invalid or expired state");
  if (stored.provider !== provider) return refused("Provider mismatch");
  const { codeVerifier } = stored;
  if (!codeVerifier) return refused("Missing code verifier");

  try {
    const tokens = await exchangeCodeForTokens(provider, code, codeVerifier, env.providerEnv, env.origin);
    const created = await createIntegration(db, {
      accessToken: tokens.accessToken,
      ...(tokens.expiresIn ? { expiresAt: new Date(Date.now() + tokens.expiresIn * 1000) } : {}),
      provider,
      ...(tokens.refreshToken ? { refreshToken: tokens.refreshToken } : {}),
      scopes: tokens.scope ? tokens.scope.split(" ") : [],
      userId: stored.userId,
    });
    await announce(db, stored.userId, "integration.connected", created.id);
    const target = stored.redirectUrl ?? SETTINGS_PAGE;
    const location = target.startsWith("/") && !target.startsWith("//") ? target : SETTINGS_PAGE;
    return new Response(null, { status: 302, headers: { location } });
  } catch (error) {
    logger.error("OAuth token exchange failed", { error });
    return errorResponse(500, "internal", "Token exchange failed");
  }
}
