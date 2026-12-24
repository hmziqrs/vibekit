import { deps, send } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it, spyOn } from "bun:test";

describe("GET /api/health", () => {
  it("answers 200 with both checks for an anonymous caller", async () => {
    const response = await send("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "healthy",
      checks: { database: "healthy", storage: "healthy" },
    });
  });

  it("A-33 answers 503 with the degraded report when storage fails", async () => {
    const list = spyOn(deps.storage, "list").mockRejectedValue(new Error("storage is missing"));
    try {
      const response = await send("/api/health");
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ status: "degraded", checks: { storage: "unhealthy" } });
    } finally {
      list.mockRestore();
    }
  });
});
