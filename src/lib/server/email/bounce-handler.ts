import type { Db } from "#lib/server/db/client.server.ts";
import { newsletterSubscriber } from "#lib/server/db/tables/mail.ts";
import { eq } from "drizzle-orm";

export async function handleBounce(db: Db, emailAddress: string): Promise<void> {
  const query = db
    .select({ id: newsletterSubscriber.id })
    .from(newsletterSubscriber)
    .where(eq(newsletterSubscriber.email, emailAddress));
  const subscriber = await Promise.resolve(query.get());

  if (subscriber) {
    await db
      .update(newsletterSubscriber)
      .set({ status: "bounced", updatedAt: new Date() })
      .where(eq(newsletterSubscriber.id, subscriber.id));
  }
}
