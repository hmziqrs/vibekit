import { deps } from "#root/tests/http/gateway-harness.ts";
import { call, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";

describe("item defects", () => {
  it.each(["page=abc", "page=1.5", "limit=abc", "limit=2.5", "page=99999999999999999999"])(
    "A-23 c:B40 %s answers 400",
    async (query) => {
      expect((await call(person(), "GET", `/api/items?${query}`)).status).toBe(400);
    },
  );

  it("A-24 an archived item leaves the search index", async () => {
    const who = person();
    const created = await call(who, "POST", "/api/items", { name: "quokkaindex" });
    const { item } = (await created.json()) as { item: { id: string } };
    const hits = async () => (await deps.search.search("quokkaindex")).hits.length;
    expect(await hits()).toBe(1);
    await call(who, "PATCH", `/api/items/${item.id}`, { status: "archived" });
    expect(await hits()).toBe(0);
  });
});
