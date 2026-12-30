import { and, desc, eq, inArray } from "drizzle-orm";

import { storeSubmission } from "#lib/domains/contact/service.server.ts";
import type { CreateReportInput, UpdateReportInput } from "#lib/domains/moderation/contract.ts";
import { REPORT_ENTITY_TYPES, REPORT_STATUSES } from "#lib/domains/moderation/contract.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount, findByIdOrThrow } from "#lib/server/db/helpers.server.ts";
import { contentReport, user } from "#lib/server/db/tables/index.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import type { EmailClient } from "#lib/server/services/types.ts";
import { uuid } from "#lib/server/uuid.ts";

export async function createReport(db: Db, reporterId: string, input: CreateReportInput): Promise<{ id: string }> {
  const id = uuid();
  await db.insert(contentReport).values({
    description: input.description ?? null,
    entityId: input.entityId,
    entityType: input.entityType,
    id,
    reason: input.reason,
    reporterId,
  });
  await writeAuditLog(db, {
    action: "content.report",
    entityId: id,
    entityType: "content_report",
    metadata: { reason: input.reason, reportedEntityId: input.entityId, reportedEntityType: input.entityType },
    userId: reporterId,
  });
  return { id };
}

export async function listReports(
  db: Db,
  query: { status: string | null; entityType: string | null; limit: number; offset: number },
) {
  const status = REPORT_STATUSES.find((value) => value === query.status);
  const entityType = REPORT_ENTITY_TYPES.find((value) => value === query.entityType);
  const where = and(
    status ? eq(contentReport.status, status) : undefined,
    entityType ? eq(contentReport.entityType, entityType) : undefined,
  );

  const rows = await db
    .select({
      createdAt: contentReport.createdAt,
      description: contentReport.description,
      entityId: contentReport.entityId,
      entityType: contentReport.entityType,
      id: contentReport.id,
      reason: contentReport.reason,
      reporterEmail: user.email,
      reporterName: user.name,
      resolutionNote: contentReport.resolutionNote,
      resolvedAt: contentReport.resolvedAt,
      resolvedBy: contentReport.resolvedBy,
      status: contentReport.status,
    })
    .from(contentReport)
    .leftJoin(user, eq(contentReport.reporterId, user.id))
    .where(where)
    .orderBy(desc(contentReport.createdAt))
    .limit(query.limit)
    .offset(query.offset);

  const resolverIds = [...new Set(rows.flatMap((row) => row.resolvedBy ?? []))];
  const resolvers = resolverIds.length
    ? await db
        .select({ email: user.email, id: user.id, name: user.name })
        .from(user)
        .where(inArray(user.id, resolverIds))
    : [];
  const resolverById = new Map(resolvers.map((resolver) => [resolver.id, resolver]));

  return {
    reports: rows.map(({ resolvedBy, ...row }) => {
      const resolver = resolvedBy ? resolverById.get(resolvedBy) : undefined;
      return { ...row, resolverEmail: resolver?.email ?? null, resolverName: resolver?.name ?? null };
    }),
    total: await dbCount(db, contentReport, where),
  };
}

export async function reportStats(db: Db) {
  const count = (status: (typeof REPORT_STATUSES)[number]) =>
    dbCount(db, contentReport, eq(contentReport.status, status));
  const [dismissed, pending, resolved, reviewing, total] = await Promise.all([
    count("dismissed"),
    count("pending"),
    count("resolved"),
    count("reviewing"),
    dbCount(db, contentReport),
  ]);
  return { dismissed, pending, resolved, reviewing, total };
}

export async function updateReport(db: Db, moderatorId: string, id: string, input: UpdateReportInput): Promise<void> {
  const existing = await findByIdOrThrow(db, contentReport, id, { message: "Report not found" });
  if (existing.status === "resolved" || existing.status === "dismissed") {
    throw new BadRequestError("Report is already resolved");
  }
  const closed = input.status !== "reviewing";
  await db
    .update(contentReport)
    .set({
      resolutionNote: input.resolutionNote ?? null,
      resolvedAt: closed ? new Date() : null,
      resolvedBy: closed ? moderatorId : null,
      status: input.status,
    })
    .where(eq(contentReport.id, id));
  await writeAuditLog(db, {
    action: `content.report_${input.status}`,
    entityId: id,
    entityType: "content_report",
    metadata: {
      reportedEntityId: existing.entityId,
      reportedEntityType: existing.entityType,
      resolutionNote: input.resolutionNote,
      status: input.status,
    },
    userId: moderatorId,
  });
}

export async function submitAppeal(
  db: Db,
  mailing: { email: EmailClient; origin: string; inbox: string | undefined },
  appeal: { email: string; message: string; name: string },
): Promise<void> {
  const subject = "Ban Appeal";
  storeSubmission(db, { ...appeal, subject, type: "ban_appeal" });
  if (!mailing.inbox) return;
  const service = createEmailService(mailing.email, mailing.origin);
  await service.sendContactNotification({ ...appeal, subject }, mailing.inbox);
}
