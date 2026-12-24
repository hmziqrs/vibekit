import { deps, send } from "#root/tests/http/gateway-harness.ts";
import { admin, call, createPost } from "#root/tests/http/blog-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog, item, searchContent } from "#lib/server/db/tables/index.ts";
import { indexItem } from "#lib/server/search/indexer.ts";

interface Found {
  hits: { entityId: string | null; entityType: string; title: string | null }[];
  total: number;
}

let caller = 0;

async function search(query: string): Promise<{ status: number; body: Found }> {
  caller += 1;
  const response = await send(`/api/search?${query}`, {}, { peer: `198.51.100.${caller}` });
  return { status: response.status, body: (await response.json()) as Found };
}

function put(entityType: string, entityId: string, title: string) {
  return deps.search.index({ content: "body", entityId, entityType, title });
}

const rowsFor = (entityId: string) =>
  deps.db.select().from(searchContent).where(eq(searchContent.entityId, entityId)).all().length;

describe("search defects", () => {
  it("A-03 returns ids, titles and a total when types is given", async () => {
    await put("page", "page-1", "Lantern room");
    const { body } = await search("q=lantern&types=page");
    expect(body.hits).toMatchObject([{ entityId: "page-1", title: "Lantern room" }]);
    expect(body.total).toBe(1);
  });

  it("A-04 answers 200 for ordinary punctuation", async () => {
    for (const q of ["foo-bar", "c++", "it's", "a:b", "50%", '"open', "--", "AND OR"]) {
      expect((await search(`q=${encodeURIComponent(q)}`)).status).toBe(200);
    }
  });

  it("b:B09 finds a published post in the editor search", async () => {
    const who = admin();
    const { id } = await createPost(who, { title: "Breakwater rope-work", status: "published" });
    const response = await call(who, "GET", "/api/blog/search?q=rope-work");
    expect(await response.json()).toEqual({ results: [expect.objectContaining({ id })] });
  });

  it("c:B39 matches under an entity type filter", async () => {
    await put("page", "page-2", "Spinnaker");
    const found = await deps.search.search("spinnaker", { entityTypes: ["page"] });
    expect(found.total).toBe(1);
  });

  it("A-06 never returns private rows, whatever types says", async () => {
    await put("item", "item-secret", "Windlass ledger");
    await put("user", "user-secret", "Windlass Keeper");
    for (const query of ["q=windlass", "q=windlass&types=user", "q=windlass&types=item,comment"]) {
      expect((await search(query)).body).toMatchObject({ hits: [], total: 0 });
    }
  });

  it("b:B28 keeps drafts and unpublished posts out of the index", async () => {
    const who = admin();
    const { id } = await createPost(who, { title: "Capstan" });
    expect(rowsFor(id)).toBe(0);
    await call(who, "POST", `/api/blog/${id}/publish`);
    expect(rowsFor(id)).toBe(1);
    await call(who, "POST", `/api/blog/${id}/unpublish`);
    expect(rowsFor(id)).toBe(0);
    await call(who, "POST", "/api/admin/search/reindex", { entityType: "blog_post" });
    expect(rowsFor(id)).toBe(0);
  });

  it("A-24 removes an archived item from the index", async () => {
    const userId = admin().id;
    deps.db.insert(item).values({ id: "item-archived", userId, name: "Bollard" }).run();
    await indexItem(deps.db, "item-archived");
    expect(rowsFor("item-archived")).toBe(1);
    deps.db.update(item).set({ status: "archived" }).where(eq(item.id, "item-archived")).run();
    await indexItem(deps.db, "item-archived");
    expect(rowsFor("item-archived")).toBe(0);
  });

  it("b:B27 audits and reindexes a restored revision", async () => {
    const who = admin();
    const { id } = await createPost(who, { title: "Original keel", status: "published" });
    await call(who, "PATCH", `/api/blog/${id}`, { title: "Original keel" });
    await call(who, "PATCH", `/api/blog/${id}`, { title: "Changed rudder" });
    const listed = await call(who, "GET", `/api/blog/${id}/revisions`);
    const { revisions } = (await listed.json()) as { revisions: { id: string; title: string }[] };
    const original = revisions.find((revision) => revision.title === "Original keel");
    const restored = await call(who, "POST", `/api/blog/${id}/revisions/${original?.id}/restore`);
    expect(restored.status).toBe(200);
    const row = deps.db.select().from(searchContent).where(eq(searchContent.entityId, id)).get();
    expect(row?.title).toBe("Original keel");
    const actions = deps.db.select().from(auditLog).where(eq(auditLog.entityId, id)).all();
    expect(actions.map((entry) => entry.action)).toContain("blog.revision_restore");
  });

  it("c:B18 writes one broadcast audit row, with the admin as actor", async () => {
    const who = admin();
    const input = { title: "Notice", body: "Body", target: "admins" };
    const response = await call(who, "POST", "/api/admin/notifications/broadcast", input);
    expect(response.status).toBeLessThan(300);
    const rows = deps.db.select().from(auditLog).where(eq(auditLog.userId, who.id)).all();
    expect(rows).toHaveLength(1);
  });
});
