import type { z } from "zod/v4";

import type { Db } from "#lib/server/db/client.server.ts";
import { contactSubmission } from "#lib/server/db/tables/mail.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { createLogger } from "#lib/server/logger.ts";

import type { contactSchema } from "./contract.ts";

const logger = createLogger("contact");

type Submission = typeof contactSubmission.$inferInsert;

export function storeSubmission(db: Db, submission: Submission): void {
  db.insert(contactSubmission).values(submission).run();
}

export async function submitContact(
  { db, email, env }: Pick<Deps, "db" | "email" | "env">,
  input: z.infer<typeof contactSchema>,
): Promise<void> {
  const { message, name, subject } = input;
  const submission = { email: input.email, message, name, subject };
  storeSubmission(db, submission);
  if (!env.contactNotificationEmail) return;
  try {
    await createEmailService(email, env.origin).sendContactNotification(submission, env.contactNotificationEmail);
  } catch (error) {
    logger.error("Failed to send contact notification email", { error });
  }
}
