import type { Db } from "#lib/server/db/client.server.ts";
import type { EmailClient } from "#lib/server/services/types.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";

export const EMAIL_JOB = "email.send";

export function createQueuedEmailClient(db: Db): EmailClient {
  return {
    send(message) {
      enqueue(db, { name: EMAIL_JOB, payload: { ...message } });
      return Promise.resolve({ ok: true, delivered: [], queued: [message.to] });
    },
  };
}
