import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { searchContent } from "#lib/server/db/tables/index.ts";
import { createSqliteSearchAdapter } from "#lib/server/search/adapter-sqlite.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;
const adapter = createSqliteSearchAdapter(db);

const document = (entityId: string, title: string, content = "plain words", entityType = "blog_post") => ({
  entityId,
  entityType,
  title,
  content,
});
const rows = () => db.select().from(searchContent).all();
const ids = async (query: string, options?: Parameters<typeof adapter.search>[1]) =>
  (await adapter.search(query, options)).hits.map((hit) => hit.entityId);

beforeEach(() => {
  db.delete(searchContent).run();
});

afterAll(() => {
  database.remove();
});

describe("SQLite search adapter", () => {
  it("returns the parsed hit with a positive score and the total", async () => {
    await adapter.index({ ...document("post-1", "Test Title", "Test content"), metadata: { author: "test" } });

    const result = await adapter.search("test");

    expect(result.total).toBe(1);
    expect(result.hits[0]).toMatchObject({
      content: "Test content",
      entityId: "post-1",
      entityType: "blog_post",
      metadata: { author: "test" },
      title: "Test Title",
    });
    expect(result.hits[0]?.score).toBeGreaterThan(0);
  });

  it("filters by entity type", async () => {
    await adapter.index(document("p", "shared"));
    await adapter.index(document("c", "shared", "plain", "comment"));

    expect(await ids("shared", { entityTypes: ["comment"] })).toEqual(["c"]);
    expect(await ids("shared", { entityTypes: ["comment", "blog_post"] })).toHaveLength(2);
  });

  it("treats a hostile entity type as data", async () => {
    await adapter.index(document("p", "shared"));

    expect(await ids("shared", { entityTypes: ["post'; DROP TABLE search_index; --"] })).toEqual([]);
    expect(await ids("shared")).toEqual(["p"]);
  });

  it.each(["", "   "])("returns nothing for the empty query %j", async (query) => {
    await adapter.index(document("p", "shared"));

    expect(await adapter.search(query)).toEqual({ hits: [], total: 0 });
  });

  it.each(['***"', '"', "(", "^hello", "a AND", "OR", "NOT x", "NEAR(a b)", "title:x", "-", "x*"])(
    "runs %j as plain terms without a syntax error",
    async (query) => {
      await adapter.index(document("p", "shared"));

      expect(await adapter.search(query)).toBeDefined();
    },
  );

  it("matches an operator word as a word and words that only contain one", async () => {
    await adapter.index(document("and", "salt and pepper"));
    await adapter.index(document("android", "android nearby norway"));

    expect(await ids("salt and pepper")).toEqual(["and"]);
    expect(await ids("android")).toEqual(["android"]);
  });

  it("matches by prefix and needs every term", async () => {
    await adapter.index(document("p", "Svelte tutorial"));

    expect(await ids("  svel tuto  ")).toEqual(["p"]);
    expect(await ids("svelte missing")).toEqual([]);
  });

  it("replaces a document indexed twice", async () => {
    await adapter.index(document("p", "before"));
    await adapter.index(document("p", "after"));

    expect(rows()).toHaveLength(1);
    expect(await ids("before")).toEqual([]);
    expect(await ids("after")).toEqual(["p"]);
  });

  it("indexes a batch", async () => {
    await adapter.replaceType("blog_post", [document("1", "Doc one"), document("2", "Doc two")]);

    expect(rows()).toHaveLength(2);
  });

  it("keeps the old documents when a batch fails", async () => {
    await adapter.index(document("old", "kept"));
    const broken = { ...document("new", "broken"), title: null as unknown as string };

    expect(() => adapter.replaceType("blog_post", [broken])).toThrow();

    expect(await ids("kept")).toEqual(["old"]);
  });

  it("deletes a document", async () => {
    await adapter.index(document("p", "gone"));

    await adapter.delete("p", "blog_post");

    expect(await ids("gone")).toEqual([]);
  });

  it("applies limit and offset while the total counts every match", async () => {
    await adapter.replaceType(
      "blog_post",
      ["1", "2", "3"].map((id) => document(id, `page ${id}`)),
    );

    const first = await adapter.search("page", { limit: 2 });
    const second = await adapter.search("page", { limit: 2, offset: 2 });

    expect([first.hits.length, second.hits.length, first.total]).toEqual([2, 1, 3]);
  });

  it("ranks a title match above a content match", async () => {
    await adapter.index(document("in-content", "other", "lighthouse"));
    await adapter.index(document("in-title", "lighthouse", "other"));

    expect(await ids("lighthouse")).toEqual(["in-title", "in-content"]);
  });
});
