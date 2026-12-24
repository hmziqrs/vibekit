import { describe, expect, it } from "bun:test";

import { readApiError, request } from "#src/routes/(app)/errors.ts";
import { load } from "#src/routes/(app)/+layout.server.ts";

const routes = new URL("../../src/routes/(app)/", import.meta.url).pathname;

function source(path: string): Promise<string> {
  return Bun.file(decodeURIComponent(`${routes}${path}`)).text();
}

function envelope(message: string, status = 400): Response {
  return Response.json({ error: { code: "bad_request", message, status } }, { status });
}

function layoutData(vapid: { publicKey: string } | undefined): unknown {
  return load({
    depends: () => {},
    locals: { deps: { env: { vapid } }, user: { id: "u1" } },
    url: new URL("http://localhost/app/settings"),
  } as never);
}

describe("app defects", () => {
  it("b:B18 gives the settings page the push key it looks up in a meta tag", async () => {
    expect(layoutData({ publicKey: "public-key" })).toEqual({ vapidPublicKey: "public-key" });
    expect(layoutData(undefined)).toEqual({ vapidPublicKey: null });
    expect(await source("+layout.svelte")).toContain('<meta name="vapid-key" content={data.vapidPublicKey} />');
  });

  for (const id of ["b:B33", "c:B53"]) {
    it(`${id} reads the message out of the API error envelope`, async () => {
      expect(await readApiError(envelope("Name is taken"), "fallback")).toBe("Name is taken");
      expect(await readApiError(new Response("<html>", { status: 502 }), "fallback")).toBe("fallback");
      const original = globalThis.fetch;
      globalThis.fetch = (() => Promise.resolve(envelope("Limit reached", 429))) as unknown as typeof fetch;
      try {
        await expect(request("/api/items", "fallback", "POST", {})).rejects.toThrow("Limit reached");
      } finally {
        globalThis.fetch = original;
      }
    });

    it(`${id} never shows the error object of a failed form request`, async () => {
      const pages = [
        "app/items/new/+page.svelte",
        "app/items/[id]/edit/+page.svelte",
        "app/settings/api-keys/+page.svelte",
        "app/settings/webhooks/+page.svelte",
      ];
      for (const path of pages) {
        const page = await source(path);
        expect(page).toContain('from "#src/routes/(app)/errors.ts"');
        expect(page).not.toMatch(/(body|data|json)\??\.error\b/);
      }
    });
  }
});
