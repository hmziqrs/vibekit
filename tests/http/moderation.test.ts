import { createUser, deps, errorOf, ORIGIN, postJson, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { contactSubmission, job } from "#lib/server/db/tables/index.ts";

const headersFor = (userId: string) => ({ cookie: sessionCookie(userId), origin: ORIGIN });
const admin = () => createUser({ role: "admin", twoFactorEnabled: true });

async function report(entityType: string) {
  const reporter = createUser();
  const response = await postJson(
    "/api/reports",
    { entityId: "entity-1", entityType, reason: "spam" },
    headersFor(reporter),
  );
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

function patch(id: string, userId: string, body: unknown) {
  const text = JSON.stringify(body);
  return send(`/api/admin/reports/${id}`, {
    method: "PATCH",
    body: text,
    headers: { "content-type": "application/json", "content-length": String(text.length), ...headersFor(userId) },
  });
}

const list = async (query: string) => {
  const response = await send(`/api/admin/reports?${query}`, { headers: { cookie: sessionCookie(admin()) } });
  expect(response.status).toBe(200);
  return (await response.json()) as { reports: Record<string, unknown>[]; total: number };
};

describe("content reports", () => {
  it("b:B05 lists reports with reporter and resolver", async () => {
    const id = await report("item");
    const moderator = admin();
    expect(await (await patch(id, moderator, { status: "resolved", resolutionNote: "done" })).json()).toEqual({
      success: true,
    });
    const page = await list("status=resolved");
    expect(page.reports[0]).toMatchObject({ id, reporterName: "Test User", resolverName: "Test User" });
    expect((await patch(id, moderator, { status: "dismissed", resolutionNote: "again" })).status).toBe(400);
    expect((await patch("missing", moderator, { status: "reviewing" })).status).toBe(404);
  });

  it("b:B46 filters reported comments and marks a report as under review", async () => {
    const id = await report("comment");
    expect((await patch(id, admin(), { status: "reviewing" })).status).toBe(200);
    const page = await list("entityType=comment&status=reviewing");
    expect(page.reports.map((entry) => entry["id"])).toEqual([id]);
    expect(page.total).toBe(1);
    const stats = await send("/api/admin/reports/stats", { headers: { cookie: sessionCookie(admin()) } });
    expect(await stats.json()).toMatchObject({ reviewing: 1 });
  });

  it("needs a note to close a report", async () => {
    const id = await report("user");
    const response = await patch(id, admin(), { status: "resolved" });
    expect((await errorOf(response)).code).toBe("bad_request");
  });
});

describe("appeal", () => {
  const appeal = { name: "Ada", email: "ada@example.com", message: "Please look again" };

  it("A-07 mails the appeal to the configured inbox and not to the sender", async () => {
    deps.env.contactNotificationEmail = "inbox@example.com";
    const response = await postJson("/api/appeal", appeal, {}, { peer: "198.51.100.1" });
    expect(await response.json()).toEqual({ success: true });
    const mails = deps.db.select().from(job).where(eq(job.name, "email.send")).all();
    const recipients = mails.map((mail) => (mail.payload as { to: string }).to);
    expect(recipients).toContain("inbox@example.com");
    expect(recipients).not.toContain(appeal.email);
    const stored = deps.db.select().from(contactSubmission).where(eq(contactSubmission.email, appeal.email)).all();
    expect(stored[0]).toMatchObject({ subject: "Ban Appeal", type: "ban_appeal" });
  });

  it("refuses missing fields and limits the address to three a minute", async () => {
    const options = { peer: "198.51.100.2" };
    const first = await postJson("/api/appeal", { name: "Ada" }, {}, options);
    expect((await errorOf(first)).message).toBe("Name, email, and message are required");
    await postJson("/api/appeal", {}, {}, options);
    await postJson("/api/appeal", {}, {}, options);
    expect((await postJson("/api/appeal", {}, {}, options)).status).toBe(429);
  });
});
