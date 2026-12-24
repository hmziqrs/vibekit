import { afterAll, describe, expect, it } from "bun:test";
import { isNull } from "drizzle-orm";

import { findByIdOrThrow } from "#lib/server/db/helpers.server.ts";
import { user } from "#lib/server/db/tables/index.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

const UUID = "01901234-5678-7abc-def0-123456789abc";

db.insert(user)
  .values([
    { id: "user-1", name: "Test", email: "test@example.test", role: "admin" },
    { id: UUID, name: "Uuid", email: "uuid@example.test" },
    { id: "gone", name: "Gone", email: "gone@example.test", deletedAt: new Date() },
  ])
  .run();

const live = { where: isNull(user.deletedAt) };

describe("findByIdOrThrow", () => {
  describe("found", () => {
    it("returns the row when found", async () => {
      expect((await findByIdOrThrow(db, user, "user-1")).email).toBe("test@example.test");
    });

    it("returns row with all columns", async () => {
      const row = await findByIdOrThrow(db, user, "user-1");
      expect(row).toMatchObject({ id: "user-1", name: "Test", email: "test@example.test", role: "admin" });
      expect(Object.keys(row)).toEqual(Object.keys(user).filter((column) => column in row));
    });

    it("reads from the table it is given", async () => {
      await expect(findByIdOrThrow(db, user, "user-1")).resolves.toMatchObject({ name: "Test" });
    });

    it("picks the row with the asked id", async () => {
      expect((await findByIdOrThrow(db, user, UUID)).name).toBe("Uuid");
    });
  });

  describe("not found", () => {
    it("throws NotFoundError when no row matches", async () => {
      await expect(findByIdOrThrow(db, user, "nonexistent")).rejects.toBeInstanceOf(NotFoundError);
    });

    it("uses the default message", async () => {
      await expect(findByIdOrThrow(db, user, "missing")).rejects.toThrow("Not found");
    });

    it("throws with custom message", async () => {
      await expect(findByIdOrThrow(db, user, "nonexistent", { message: "User not found" })).rejects.toThrow(
        "User not found",
      );
    });
  });

  describe("with extra where conditions", () => {
    it("returns a row that satisfies the extra condition", async () => {
      expect((await findByIdOrThrow(db, user, "user-1", live)).id).toBe("user-1");
    });

    it("throws NotFoundError when the row fails the extra condition", async () => {
      await expect(findByIdOrThrow(db, user, "gone", live)).rejects.toThrow("Not found");
    });

    it("throws with custom message and extra conditions", async () => {
      await expect(findByIdOrThrow(db, user, "gone", { ...live, message: "Active user not found" })).rejects.toThrow(
        "Active user not found",
      );
    });
  });

  describe("edge cases", () => {
    it("handles empty string id", async () => {
      await expect(findByIdOrThrow(db, user, "")).rejects.toThrow("Not found");
    });

    it("handles UUID format id", async () => {
      expect((await findByIdOrThrow(db, user, UUID)).id).toBe(UUID);
    });

    it("handles special characters in id", async () => {
      await expect(findByIdOrThrow(db, user, "'; DROP TABLE users;--")).rejects.toThrow("Not found");
      expect((await findByIdOrThrow(db, user, "user-1")).id).toBe("user-1");
    });

    it("handles very long id string", async () => {
      await expect(findByIdOrThrow(db, user, "a".repeat(1000))).rejects.toThrow("Not found");
    });
  });
});
