import { and, desc, eq, gte, isNull, lte, or, isNotNull } from "drizzle-orm";
import type { z } from "zod/v4";

import { writeAuditLog } from "#lib/server/audit.ts";
import { type Db, transact } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { announcement } from "#lib/server/db/tables/mail.ts";
import { BadRequestError, NotFoundError } from "#lib/server/errors.ts";
import { uuid } from "#lib/server/uuid.ts";

import type { createAnnouncementSchema, updateAnnouncementSchema } from "./contract.ts";

const ENTITY = "announcement";

const publicColumns = {
  createdAt: announcement.createdAt,
  endsAt: announcement.endsAt,
  id: announcement.id,
  message: announcement.message,
  startsAt: announcement.startsAt,
  type: announcement.type,
};

export async function activeAnnouncements(db: Db) {
  const now = new Date();
  return db
    .select(publicColumns)
    .from(announcement)
    .where(
      and(
        eq(announcement.isActive, true),
        or(isNull(announcement.startsAt), lte(announcement.startsAt, now)),
        or(isNull(announcement.endsAt), gte(announcement.endsAt, now)),
      ),
    )
    .orderBy(desc(announcement.createdAt));
}

export async function listAnnouncements(db: Db, options: { limit: number; offset: number }) {
  const [total, announcements] = await Promise.all([
    dbCount(db, announcement),
    db
      .select({
        ...publicColumns,
        createdBy: announcement.createdBy,
        isActive: announcement.isActive,
        updatedAt: announcement.updatedAt,
      })
      .from(announcement)
      .orderBy(desc(announcement.createdAt))
      .limit(options.limit)
      .offset(options.offset),
  ]);
  return { announcements, total };
}

export async function createAnnouncement(
  db: Db,
  actorId: string,
  input: z.infer<typeof createAnnouncementSchema>,
): Promise<string> {
  const id = uuid();
  db.insert(announcement)
    .values({
      createdBy: actorId,
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      id,
      isActive: input.isActive ?? true,
      message: input.message,
      startsAt: input.startsAt ? new Date(input.startsAt) : null,
      type: input.type,
    })
    .run();
  await writeAuditLog(db, {
    action: "announcement.create",
    entityId: id,
    entityType: ENTITY,
    metadata: { message: input.message.slice(0, 100), type: input.type },
    userId: actorId,
  });
  return id;
}

function changesOf({ startsAt, endsAt, ...rest }: z.infer<typeof updateAnnouncementSchema>) {
  const toDate = (value: string | null) => (value ? new Date(value) : null);
  return {
    ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined)),
    ...(startsAt === undefined ? {} : { startsAt: toDate(startsAt) }),
    ...(endsAt === undefined ? {} : { endsAt: toDate(endsAt) }),
  };
}

export async function updateAnnouncement(
  db: Db,
  input: { actorId: string; id: string; changes: z.infer<typeof updateAnnouncementSchema> },
): Promise<void> {
  const { actorId, id } = input;
  const updates = changesOf(input.changes);
  if (Object.keys(updates).length === 0) throw new BadRequestError("No fields to update");
  const row = db
    .update(announcement)
    .set(updates)
    .where(eq(announcement.id, id))
    .returning({ id: announcement.id })
    .get();
  if (!row) throw new NotFoundError("Announcement not found");
  await writeAuditLog(db, {
    action: "announcement.update",
    entityId: id,
    entityType: ENTITY,
    metadata: { isActive: input.changes.isActive, updates: Object.keys(updates) },
    userId: actorId,
  });
}

export async function deleteAnnouncement(db: Db, actorId: string, id: string): Promise<void> {
  const row = db.delete(announcement).where(eq(announcement.id, id)).returning({ id: announcement.id }).get();
  if (!row) throw new NotFoundError("Announcement not found");
  await writeAuditLog(db, { action: "announcement.delete", entityId: id, entityType: ENTITY, userId: actorId });
}

export function applyAnnouncementSchedule(db: Db, now: Date): { activated: number; deactivated: number } {
  return transact(db, (tx) => {
    const activated = tx
      .update(announcement)
      .set({ isActive: true })
      .where(and(eq(announcement.isActive, false), isNotNull(announcement.startsAt), lte(announcement.startsAt, now)))
      .returning({ id: announcement.id })
      .all();
    const deactivated = tx
      .update(announcement)
      .set({ isActive: false })
      .where(and(eq(announcement.isActive, true), isNotNull(announcement.endsAt), lte(announcement.endsAt, now)))
      .returning({ id: announcement.id })
      .all();
    return { activated: activated.length, deactivated: deactivated.length };
  });
}
