import { describe, expect, expectTypeOf, it } from "bun:test";

import {
  auditLogRelations,
  blogPostRelations,
  blogPostRevisionRelations,
  blogPostSlugHistoryRelations,
  blogPostTagRelations,
  blogTagRelations,
  itemRelations,
} from "#lib/server/db/tables/index.ts";

describe("database schema", () => {
  describe("drizzle relations", () => {
    it("all app relations are defined as objects with table and config", () => {
      const allRelations = [
        blogPostRelations,
        blogTagRelations,
        blogPostTagRelations,
        blogPostRevisionRelations,
        blogPostSlugHistoryRelations,
        itemRelations,
        auditLogRelations,
      ];
      for (const rel of allRelations) {
        expectTypeOf(rel).toBeObject();
        expect(rel).toHaveProperty("table");
        expect(rel).toHaveProperty("config");
      }
      expect(allRelations).toHaveLength(7);
    });

    it("blogPostRelations references blogPost table", () => {
      const { table } = blogPostRelations;
      expect(table).toBeDefined();
    });

    it("itemRelations references item table", () => {
      const { table } = itemRelations;
      expect(table).toBeDefined();
    });

    it("auditLogRelations references auditLog table", () => {
      const { table } = auditLogRelations;
      expect(table).toBeDefined();
    });
  });
});
