import { describe, expect, it } from "bun:test";

import { safeNext } from "#lib/safe-next.ts";

describe("safeNext", () => {
  it.each(["/", "/app", "/app/items?page=2#top", "/admin/users/1", "/a%20b"])("keeps %s", (next) => {
    expect(safeNext(next)).toBe(next);
  });

  it.each([
    null,
    undefined,
    "",
    "app",
    "https://evil.example",
    "javascript:alert(1)",
    "//evil.example",
    "/\\evil.example",
    "/app\\..",
    "/a b",
    "/\t/evil.example",
    "/\n//evil.example",
    "/app\u0000",
    "/app\u007f",
  ])("replaces %j with /app", (next) => {
    expect(safeNext(next)).toBe("/app");
  });
});
