import { ORIGIN, postJson, send } from "#root/tests/http/gateway-harness.ts";
import { call, mailTo, signedIn, subscribe, subscriberOf } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";

describe("newsletter", () => {
  it("answers each subscription state", async () => {
    const email = "states@example.org";
    const first = await subscribe(email);
    expect(first.response.status).toBe(201);
    await call("POST", `/api/newsletter/confirm?token=${first.row.confirmationToken}`);
    const again = await subscribe(email);
    expect(await again.response.json()).toEqual({ message: "Already subscribed", success: true });
    const link = await send(`/api/newsletter/confirm?token=${first.row.confirmationToken}`);
    expect(link.headers.get("location")).toBe("/blog?newsletter=already-confirmed");
    await call("POST", `/api/newsletter/unsubscribe?token=${first.row.unsubscribeToken}`);
    const repeat = await call("POST", `/api/newsletter/unsubscribe?token=${first.row.unsubscribeToken}`);
    expect(await repeat.json()).toEqual({ message: "Already unsubscribed", success: true });
    await subscribe(email);
    expect(subscriberOf(email)?.status).toBe("pending");
  });

  it("rejects missing and unknown tokens and bad addresses", async () => {
    expect((await send("/api/newsletter/confirm")).status).toBe(400);
    expect((await send("/api/newsletter/confirm?token=nope")).status).toBe(404);
    expect((await call("POST", "/api/newsletter/unsubscribe?token=nope")).status).toBe(404);
    expect((await call("POST", "/api/newsletter/subscribe", { body: { email: "nope" } })).status).toBe(400);
  });

  it("lists, counts and deletes subscribers for admins without their tokens", async () => {
    const admin = signedIn("admin");
    const { row } = await subscribe("listed@example.org");
    const listed = await call("GET", "/api/admin/newsletter/subscribers?status=pending&limit=100", admin);
    const page = (await listed.json()) as { page: number; total: number; subscribers: Record<string, unknown>[] };
    const mine = page.subscribers.find((entry) => entry["id"] === row.id);
    expect(Object.keys(mine ?? {}).toSorted()).toEqual([
      "confirmedAt",
      "createdAt",
      "email",
      "id",
      "name",
      "source",
      "status",
    ]);
    const stats = await call("GET", "/api/admin/newsletter/stats", admin);
    expect(Object.keys((await stats.json()) as object).toSorted()).toEqual([
      "bounced",
      "confirmed",
      "pending",
      "unsubscribed",
    ]);
    const path = `/api/admin/newsletter/subscribers/${row.id}`;
    expect((await call("DELETE", path, admin)).status).toBe(200);
    expect((await call("DELETE", path, admin)).status).toBe(404);
    expect((await call("GET", "/api/admin/newsletter/stats", signedIn())).status).toBe(403);
  });
});

let readers = 0;

async function subscribeFrom(page: string, email: string) {
  const peer = `192.0.2.${(readers += 1)}`;
  await postJson("/api/newsletter/subscribe", { email }, { origin: ORIGIN, referer: `${ORIGIN}${page}` }, { peer });
  const row = subscriberOf(email);
  const [mail] = mailTo(email);
  if (!row || !mail) throw new Error(`No subscription mail for ${email}`);
  const browse = (path: string, method = "GET") =>
    send(path, { method, headers: { accept: "text/html,*/*", origin: ORIGIN } }, { peer });
  return { row, mail, browse };
}

describe("newsletter pages in the subscriber's language", () => {
  it("marks the mail links of a reader who subscribed on an Urdu page", async () => {
    const { row, mail } = await subscribeFrom("/ur/blog", "urdu-links@example.org");
    expect(mail.text).toContain(`/api/newsletter/confirm?token=${row.confirmationToken}&locale=ur`);
    const unsubscribeLink = `${ORIGIN}/api/newsletter/unsubscribe?token=${row.unsubscribeToken}&locale=ur`;
    expect(mail.headers?.["List-Unsubscribe"]).toBe(`<${unsubscribeLink}>`);
  });

  it("leaves the links of an English reader unmarked", async () => {
    const { mail } = await subscribeFrom("/blog", "english-links@example.org");
    expect(mail.text).not.toContain("locale=");
    expect(mail.headers?.["List-Unsubscribe"]).not.toContain("locale=");
  });

  it("confirms and unsubscribes in Urdu from start to end", async () => {
    const { row, browse } = await subscribeFrom("/ur", "urdu-pages@example.org");
    const confirm = `/api/newsletter/confirm?token=${row.confirmationToken}&locale=ur`;
    const form = await (await browse(confirm)).text();
    expect(form).toContain('<html lang="ur" dir="rtl">');
    expect(form).toContain("اپنی رکنیت کی تصدیق کریں");
    expect(form).toContain(`action="${confirm.replace("&", "&amp;")}"`);
    expect((await browse(confirm, "POST")).headers.get("location")).toBe("/ur/blog?newsletter=confirmed");
    expect((await browse(confirm)).headers.get("location")).toBe("/ur/blog?newsletter=already-confirmed");

    const unsubscribe = `/api/newsletter/unsubscribe?token=${row.unsubscribeToken}&locale=ur`;
    expect(await (await browse(unsubscribe)).text()).toContain(">رکنیت ختم کریں</button>");
    const done = await (await browse(unsubscribe, "POST")).text();
    expect(done).toContain('<html lang="ur" dir="rtl">');
    expect(done).toContain("آپ کی رکنیت ختم ہو گئی ہے");
    expect(await (await browse(unsubscribe)).text()).toContain("آپ کی رکنیت پہلے ہی ختم ہو چکی ہے");
  });

  it("answers JSON to a mail client that unsubscribes with one click", async () => {
    const { row } = await subscribeFrom("/ur", "urdu-one-click@example.org");
    const response = await call("POST", `/api/newsletter/unsubscribe?token=${row.unsubscribeToken}&locale=ur`);
    expect(await response.json()).toEqual({ message: "Successfully unsubscribed", success: true });
  });

  it("shows English for a language it does not have", async () => {
    const { row, browse } = await subscribeFrom("/blog", "unknown-language@example.org");
    const page = await browse(`/api/newsletter/confirm?token=${row.confirmationToken}&locale=xx`);
    expect(await page.text()).toContain('<html lang="en" dir="ltr">');
  });
});
