import { decryptToken, encryptToken } from "#lib/server/crypto.ts";
import { integration } from "#lib/server/db/tables/index.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq, or } from "drizzle-orm";

import { getProvider, type IntegrationStatus } from "./providers";

const logger = createLogger("integrations");

export async function listIntegrations(db: Db, userId: string, organizationId?: string) {
  const conditions = organizationId
    ? and(
        or(eq(integration.userId, userId), eq(integration.organizationId, organizationId)),
        eq(integration.status, "active"),
      )
    : and(eq(integration.userId, userId), eq(integration.status, "active"));

  return db.select().from(integration).where(conditions).orderBy(desc(integration.createdAt));
}

export async function createIntegration(
  db: Db,
  input: {
    accessToken: string;
    expiresAt?: Date;
    externalAccountId?: string;
    metadata?: Record<string, unknown>;
    organizationId?: string;
    provider: string;
    refreshToken?: string;
    scopes: string[];
    userId: string;
  },
) {
  const id = uuid();

  const encryptedAccess = await encryptToken(input.accessToken);
  const encryptedRefresh = input.refreshToken ? await encryptToken(input.refreshToken) : null;

  await db.insert(integration).values({
    accessToken: encryptedAccess,
    createdAt: new Date(),
    externalAccountId: input.externalAccountId ?? null,
    id,
    lastError: null,
    lastSyncedAt: null,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId ?? null,
    provider: input.provider,
    refreshToken: encryptedRefresh,
    scopes: input.scopes,
    status: "active",
    tokenExpiresAt: input.expiresAt ?? null,
    updatedAt: new Date(),
    userId: input.userId,
  });

  return { id, provider: input.provider };
}

export async function updateIntegrationTokens(
  db: Db,
  integrationId: string,
  input: {
    accessToken: string;
    expiresAt?: Date;
    refreshToken?: string;
  },
) {
  const encryptedAccess = await encryptToken(input.accessToken);
  const encryptedRefresh = input.refreshToken ? await encryptToken(input.refreshToken) : undefined;

  await db
    .update(integration)
    .set({
      accessToken: encryptedAccess,
      lastSyncedAt: new Date(),
      refreshToken: encryptedRefresh,
      status: "active",
      tokenExpiresAt: input.expiresAt ?? null,
      updatedAt: new Date(),
    })
    .where(eq(integration.id, integrationId));
}

export async function disconnectIntegration(db: Db, integrationId: string, userId: string) {
  const rows = await db
    .select()
    .from(integration)
    .where(and(eq(integration.id, integrationId), eq(integration.userId, userId)));

  const existing = rows[0] as { id: string } | undefined;
  if (!existing) return null;

  await db
    .update(integration)
    .set({
      accessToken: await encryptToken(""),
      lastSyncedAt: new Date(),
      refreshToken: null,
      status: "disconnected",
      updatedAt: new Date(),
    })
    .where(eq(integration.id, integrationId));

  return { id: integrationId };
}

export async function getIntegration(db: Db, integrationId: string, userId: string) {
  const rows = await db
    .select()
    .from(integration)
    .where(and(eq(integration.id, integrationId), eq(integration.userId, userId)));

  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

async function answers(record: { accessToken: string; provider: string }): Promise<boolean> {
  if (!getProvider(record.provider) || !record.accessToken) return true;
  try {
    return await pingProvider(record.provider, await decryptToken(record.accessToken));
  } catch (error) {
    logger.error("Integration health check failed", { error, provider: record.provider });
    return false;
  }
}

export async function checkIntegrationHealth(db: Db, integrationId: string) {
  const rows = await db.select().from(integration).where(eq(integration.id, integrationId));

  const record = rows[0] as
    | {
        accessToken: string;
        id: string;
        provider: string;
        status: string;
        tokenExpiresAt: Date | null;
      }
    | undefined;

  if (!record) return null;

  let newStatus: IntegrationStatus = "active";

  if (record.tokenExpiresAt && new Date(record.tokenExpiresAt) < new Date()) {
    newStatus = "expired";
  }

  if (newStatus !== "expired" && !(await answers(record))) newStatus = "error";

  await db
    .update(integration)
    .set({
      lastSyncedAt: new Date(),
      status: newStatus,
      updatedAt: new Date(),
    })
    .where(eq(integration.id, integrationId));

  return { id: integrationId, provider: record.provider, status: newStatus };
}

async function pingProvider(provider: string, accessToken: string): Promise<boolean> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  try {
    switch (provider) {
      case "github": {
        const res = await fetch("https://api.github.com/user", {
          headers: { ...headers, "User-Agent": "Vibekit" },
          signal: AbortSignal.timeout(5000),
        });
        return res.ok;
      }
      case "slack": {
        const res = await fetch("https://slack.com/api/auth.test", {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as { ok?: boolean };
        return data.ok === true;
      }
      case "discord": {
        const res = await fetch("https://discord.com/api/v10/users/@me", {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        return res.ok;
      }
      case "notion": {
        const res = await fetch("https://api.notion.com/v1/users/me", {
          headers: { ...headers, "Notion-Version": "2022-06-28" },
          signal: AbortSignal.timeout(5000),
        });
        return res.ok;
      }
      case "linear": {
        const res = await fetch("https://api.linear.app/graphql", {
          body: JSON.stringify({ query: "{ viewer { id } }" }),
          headers: { ...headers, "Content-Type": "application/json" },
          method: "POST",
          signal: AbortSignal.timeout(5000),
        });
        return res.ok;
      }
      default: {
        return false;
      }
    }
  } catch {
    return false;
  }
}

export async function listAllIntegrations(db: Db, options?: { limit?: number; provider?: string; status?: string }) {
  const limit = options?.limit ?? 50;

  const conditions = [];
  if (options?.provider) {
    conditions.push(eq(integration.provider, options.provider));
  }
  if (options?.status) {
    conditions.push(eq(integration.status, options.status));
  }

  if (conditions.length > 0) {
    return db
      .select()
      .from(integration)
      .where(and(...conditions))
      .orderBy(desc(integration.createdAt))
      .limit(limit);
  }

  return db.select().from(integration).orderBy(desc(integration.createdAt)).limit(limit);
}
