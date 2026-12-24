import { deps } from "#root/tests/http/gateway-harness.ts";
import { mailTo } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { submitContact } from "#lib/domains/contact/service.server.ts";
import { contactSubmission, job } from "#lib/server/db/tables/index.ts";

describe("contact", () => {
  it("stores the submission and mails the contact inbox", async () => {
    deps.env.contactNotificationEmail = "inbox@vibekit.test";
    deps.db.delete(job).where(eq(job.name, "email.send")).run();
    const email = "writer@example.org";
    await submitContact(deps, { email, message: "A message long enough", name: "Writer", subject: "Hello" });
    expect(deps.db.select().from(contactSubmission).where(eq(contactSubmission.email, email)).all()).toHaveLength(1);
    expect(mailTo("inbox@vibekit.test").map((mail) => mail.subject)).toEqual(["Contact: Hello"]);
    expect(mailTo(email)).toHaveLength(0);
  });
});
