import { desc, eq } from "drizzle-orm";

import { baseLocale, type Locale } from "#lib/paraglide/runtime.js";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { newsletterSubscriber } from "#lib/server/db/tables/mail.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { AppError, NotFoundError } from "#lib/server/errors.ts";
import { createLogger } from "#lib/server/logger.ts";
import { uuid } from "#lib/server/uuid.ts";

import { SUBSCRIBER_STATUSES, type SubscribeInput, type SubscriberStatus } from "./contract.ts";

type Milliseconds = number;

const CONFIRM_TTL_MS: Milliseconds = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS: Milliseconds = 5 * 60 * 1000;

const logger = createLogger("newsletter");

type Subscriber = typeof newsletterSubscriber.$inferSelect;
type Mailing = Pick<Deps, "db" | "email" | "env">;

export type SubscribeOutcome = "already-confirmed" | "pending" | "created" | "created-unsent";

type ConfirmState = "awaiting" | "confirmed";

async function sendConfirmation({ email, env }: Mailing, subscriber: Subscriber, locale: Locale): Promise<boolean> {
  const linkLocale = locale === baseLocale ? undefined : locale;
  const confirmUrl = new URL("/api/newsletter/confirm", env.origin);
  confirmUrl.searchParams.set("token", subscriber.confirmationToken);
  if (linkLocale) confirmUrl.searchParams.set("locale", linkLocale);
  try {
    await createEmailService(email, env.origin).sendNewsletterConfirmation(subscriber.email, confirmUrl.href, {
      locale: linkLocale,
      unsubscribeToken: subscriber.unsubscribeToken,
    });
    return true;
  } catch (error) {
    logger.error("Failed to send newsletter confirmation email", { error });
    return false;
  }
}

function needsNewToken(existing: Subscriber): boolean {
  return existing.status !== "pending" || Date.now() - existing.updatedAt.getTime() >= RESEND_COOLDOWN_MS;
}

async function resubscribe(deps: Mailing, existing: Subscriber, input: SubscribeInput, locale: Locale): Promise<void> {
  if (!needsNewToken(existing)) return;
  const renewed = deps.db
    .update(newsletterSubscriber)
    .set({
      confirmationToken: uuid(),
      name: input.name ?? existing.name,
      source: input.source,
      status: "pending",
      updatedAt: new Date(),
    })
    .where(eq(newsletterSubscriber.id, existing.id))
    .returning()
    .get();
  if (renewed) await sendConfirmation(deps, renewed, locale);
}

export async function subscribe(
  deps: Mailing,
  input: SubscribeInput,
  ipAddress: string | null,
  locale: Locale,
): Promise<SubscribeOutcome> {
  const created = deps.db
    .insert(newsletterSubscriber)
    .values({
      confirmationToken: uuid(),
      email: input.email,
      ipAddress,
      name: input.name ?? null,
      source: input.source,
      status: "pending",
    })
    .onConflictDoNothing({ target: newsletterSubscriber.email })
    .returning()
    .get();
  if (created) return (await sendConfirmation(deps, created, locale)) ? "created" : "created-unsent";

  const existing = deps.db.select().from(newsletterSubscriber).where(eq(newsletterSubscriber.email, input.email)).get();
  if (!existing) throw new NotFoundError();
  if (existing.status === "confirmed") return "already-confirmed";
  await resubscribe(deps, existing, input, locale);
  return "pending";
}

function pendingByToken(db: Db, token: string): Subscriber {
  const subscriber = db
    .select()
    .from(newsletterSubscriber)
    .where(eq(newsletterSubscriber.confirmationToken, token))
    .get();
  if (!subscriber || (subscriber.status !== "pending" && subscriber.status !== "confirmed")) {
    throw new NotFoundError("Invalid confirmation link");
  }
  if (subscriber.status === "pending" && Date.now() - subscriber.updatedAt.getTime() > CONFIRM_TTL_MS) {
    throw new AppError(410, "gone", "Confirmation link expired. Please subscribe again.");
  }
  return subscriber;
}

export function confirmationState(db: Db, token: string): ConfirmState {
  return pendingByToken(db, token).status === "confirmed" ? "confirmed" : "awaiting";
}

export function confirmSubscription(db: Db, token: string): ConfirmState {
  const subscriber = pendingByToken(db, token);
  if (subscriber.status === "confirmed") return "confirmed";
  db.update(newsletterSubscriber)
    .set({ confirmedAt: new Date(), status: "confirmed", updatedAt: new Date() })
    .where(eq(newsletterSubscriber.id, subscriber.id))
    .run();
  return "awaiting";
}

function byUnsubscribeToken(db: Db, token: string): Subscriber {
  const subscriber = db
    .select()
    .from(newsletterSubscriber)
    .where(eq(newsletterSubscriber.unsubscribeToken, token))
    .get();
  if (!subscriber) throw new NotFoundError("Invalid unsubscribe link");
  return subscriber;
}

export function isUnsubscribed(db: Db, token: string): boolean {
  return byUnsubscribeToken(db, token).status === "unsubscribed";
}

export function unsubscribe(db: Db, token: string): "unsubscribed" | "already-unsubscribed" {
  const subscriber = byUnsubscribeToken(db, token);
  if (subscriber.status === "unsubscribed") return "already-unsubscribed";
  db.update(newsletterSubscriber)
    .set({ confirmationToken: uuid(), status: "unsubscribed", unsubscribedAt: new Date(), updatedAt: new Date() })
    .where(eq(newsletterSubscriber.id, subscriber.id))
    .run();
  return "unsubscribed";
}

const listedColumns = {
  confirmedAt: newsletterSubscriber.confirmedAt,
  createdAt: newsletterSubscriber.createdAt,
  email: newsletterSubscriber.email,
  id: newsletterSubscriber.id,
  name: newsletterSubscriber.name,
  source: newsletterSubscriber.source,
  status: newsletterSubscriber.status,
};

export async function listSubscribers(db: Db, options: { status?: string; limit: number; offset: number }) {
  const where = options.status ? eq(newsletterSubscriber.status, options.status as SubscriberStatus) : undefined;
  const [subscribers, total] = await Promise.all([
    db
      .select(listedColumns)
      .from(newsletterSubscriber)
      .where(where)
      .orderBy(desc(newsletterSubscriber.createdAt))
      .limit(options.limit)
      .offset(options.offset),
    dbCount(db, newsletterSubscriber, where),
  ]);
  return { subscribers, total };
}

export async function subscriberStats(db: Db): Promise<Record<SubscriberStatus, number>> {
  const counts = await Promise.all(
    SUBSCRIBER_STATUSES.map(async (status) => [
      status,
      await dbCount(db, newsletterSubscriber, eq(newsletterSubscriber.status, status)),
    ]),
  );
  return Object.fromEntries(counts) as Record<SubscriberStatus, number>;
}

export async function deleteSubscriber(db: Db, actorId: string, id: string): Promise<void> {
  const removed = db.delete(newsletterSubscriber).where(eq(newsletterSubscriber.id, id)).returning().get();
  if (!removed) throw new NotFoundError();
  await writeAuditLog(db, {
    action: "newsletter.subscriber_delete",
    entityId: id,
    entityType: "newsletter_subscriber",
    metadata: { email: removed.email, originalStatus: removed.status },
    userId: actorId,
  });
}
