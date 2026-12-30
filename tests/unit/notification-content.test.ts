import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { moderateComment } from "#lib/domains/comments/service.server.ts";
import { notificationText } from "#lib/domains/notifications/notification-text.ts";
import { listNotifications } from "#lib/domains/notifications/service.server.ts";
import { changeMemberRole, removeMember, transferOwnership } from "#lib/domains/orgs/service.server.ts";
import { blogPost, comment, organization, organizationMember, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

const org = { id: "org-1", name: "Acme" };
const context = { membership: { id: "m-owner", role: "owner" }, org, userId: "owner" };
type Context = Parameters<typeof changeMemberRole>[1];
const asOwner = context as Context;

beforeEach(() => {
  db.delete(comment).run();
  db.delete(blogPost).run();
  db.delete(organization).run();
  db.delete(user).run();
  for (const id of ["owner", "target"]) {
    db.insert(user)
      .values({ email: `${id}@example.com`, id, name: id })
      .run();
  }
  db.insert(organization).values({ id: org.id, name: org.name, ownerId: "owner", slug: "acme" }).run();
  db.insert(organizationMember)
    .values([
      { id: "m-owner", joinedAt: new Date(), organizationId: org.id, role: "owner", userId: "owner" },
      { id: "m-target", joinedAt: new Date(), organizationId: org.id, role: "member", userId: "target" },
    ])
    .run();
});

afterAll(() => {
  database.remove();
});

async function onlyNotification() {
  const { notifications } = await listNotifications(db, "target", { limit: 10, offset: 0 });
  const [row] = notifications;
  if (!row) throw new Error("No notification was written");
  return row;
}

describe("notifications written by the server", () => {
  it("renders a role change in the page's language and keeps English in the row", async () => {
    await changeMemberRole(db, asOwner, "m-target", { role: "admin" });
    const row = await onlyNotification();

    expect(row.title).toBe("Role updated");
    expect(row.body).toBe('Your role in "Acme" was changed from member to admin');
    expect(notificationText(row, { locale: "ur" })).toEqual({
      body: '"\u2068Acme\u2069" میں آپ کا کردار رکن سے بدل کر منتظم کر دیا گیا',
      title: "کردار اپ ڈیٹ ہو گیا",
    });
  });

  it("renders a removal from an organization", async () => {
    await removeMember(db, asOwner, "m-target");

    expect(notificationText(await onlyNotification(), { locale: "ur" }).title).toBe("تنظیم سے ہٹا دیا گیا");
  });

  it("renders an ownership transfer", async () => {
    await transferOwnership(db, asOwner, "target");

    expect(notificationText(await onlyNotification(), { locale: "en" }).body).toBe(
      'Ownership of "\u2068Acme\u2069" was transferred to you',
    );
  });

  it("renders a comment approval", async () => {
    db.insert(blogPost).values({ authorId: "owner", id: "p-1", slug: "p", title: "P" }).run();
    db.insert(comment)
      .values({ authorId: "target", content: "Hi", htmlContent: "Hi", id: "c-1", postId: "p-1", status: "pending" })
      .run();

    await moderateComment(db, "owner", "c-1", { status: "approved" });

    expect(notificationText(await onlyNotification(), { locale: "ur" }).body).toBe("آپ کا تبصرہ منظور کر لیا گیا ہے");
  });
});

describe("stored text is the fallback", () => {
  const stored = { body: "Stored body", title: "Stored title" };

  it.each([
    ["no metadata", null],
    ["text that is not JSON", "{"],
    ["an unknown kind", JSON.stringify({ kind: "invoice_paid", params: {} })],
    ["a missing parameter", JSON.stringify({ kind: "org_member_removed", params: {} })],
    [
      "an unknown role",
      JSON.stringify({ kind: "org_role_changed", params: { from: "root", organization: "A", to: "admin" } }),
    ],
  ])("for %s", (_case, metadata) => {
    expect(notificationText({ ...stored, metadata }, { locale: "ur" })).toEqual(stored);
  });
});
