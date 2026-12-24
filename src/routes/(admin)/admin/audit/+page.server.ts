import { desc, eq } from "drizzle-orm";

import { likeContains } from "#lib/server/escape-like.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { auditLog, user } from "#lib/server/db/tables/index.ts";

import type { PageServerLoad } from "./$types";

const PAGE_SIZE = 50;

export const load: PageServerLoad = async ({ locals, url }) => {
  const { db } = locals.deps;
  const action = url.searchParams.get("action");
  const requested = Number(url.searchParams.get("page") ?? "1");
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const filter = action ? likeContains(auditLog.action, action) : undefined;

  const logs = await db
    .select({
      action: auditLog.action,
      createdAt: auditLog.createdAt,
      entityId: auditLog.entityId,
      entityType: auditLog.entityType,
      id: auditLog.id,
      metadata: auditLog.metadata,
      userEmail: user.email,
    })
    .from(auditLog)
    .leftJoin(user, eq(auditLog.userId, user.id))
    .where(filter)
    .orderBy(desc(auditLog.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return { logs, page, pageSize: PAGE_SIZE, total: await dbCount(db, auditLog, filter) };
};
