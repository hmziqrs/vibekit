import { describe, expect, it } from "bun:test";

import { createPost, updatePost } from "#lib/domains/blog/posts.server.ts";
import { blogPost, user } from "#lib/server/db/tables/index.ts";
import { ConflictError } from "#lib/server/errors.ts";
import { updatePostSchema } from "#lib/domains/blog/contract.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

describe("two editors of one post", () => {
  it("refuses the save that started from an older version", async () => {
    const db = createTestDb();
    db.insert(user).values({ id: "author", name: "Ada", email: "ada@example.com" }).run();
    const { id } = await createPost(db, "author", { slug: "draft", title: "Draft", status: "draft" });
    const opened = db.select().from(blogPost).all()[0]?.updatedAt.toISOString() ?? "";
    await Bun.sleep(5);
    await updatePost(db, "author", id, updatePostSchema.parse({ baseUpdatedAt: opened, title: "First tab" }));

    await expect(
      updatePost(db, "author", id, updatePostSchema.parse({ baseUpdatedAt: opened, title: "Second tab" })),
    ).rejects.toThrow(ConflictError);
    expect(db.select().from(blogPost).all()[0]?.title).toBe("First tab");
  });
});
