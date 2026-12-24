import { createKey, createUser, deps, errorOf, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { ACTION_PATHS, call, ENDPOINT_PATHS } from "#root/tests/http/kit-routes.ts";
import { afterAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { waitlistEntry } from "#lib/server/db/tables/index.ts";

const EVIL = "https://evil.example";
const URLENCODED = "application/x-www-form-urlencoded";

const adminCookie = () => sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));

function crossSite(origin: string | null = EVIL, type: string | null = URLENCODED): RequestInit {
  return {
    method: "POST",
    body: type === null ? null : "email=someone%40example.com",
    headers: { cookie: adminCookie(), ...(origin ? { origin } : {}), ...(type ? { "content-type": type } : {}) },
  };
}

async function expectRefused(response: Response) {
  expect(response.status).toBe(403);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(await errorOf(response)).toMatchObject({ code: "forbidden", message: "Origin check failed." });
}

describe("cross-site form posts", () => {
  afterAll(() => {
    deps.db.delete(waitlistEntry).where(eq(waitlistEntry.email, "someone@example.com")).run();
  });

  it("are checked by the app, so the SvelteKit check is off", async () => {
    expect(await Bun.file("vite.config.ts").text()).toContain('csrf: { trustedOrigins: ["*"] }');
  });

  it("finds both form actions and all nine endpoints", () => {
    expect(ACTION_PATHS.map(({ path }) => path).toSorted()).toEqual(["/contact", "/waitlist"]);
    expect(ENDPOINT_PATHS).toHaveLength(9);
  });

  for (const origin of [EVIL, null]) {
    const from = origin ?? "no Origin";
    for (const { path } of ACTION_PATHS) {
      it(`are refused on the ${path} action from ${from}`, async () => {
        const { response, reached } = await call(path, crossSite(origin));
        expect(reached).toBe(false);
        await expectRefused(response);
      });
    }
    for (const { concrete } of ENDPOINT_PATHS) {
      it(`are refused on ${concrete} from ${from}`, async () => {
        const { response, reached } = await call(concrete, crossSite(origin, "multipart/form-data; boundary=x"));
        expect(reached).toBe(false);
        await expectRefused(response);
      });
    }
    for (const path of ["/api/_test/session", "/api/auth/sign-out", "/pricing"]) {
      it(`are refused on ${path} from ${from}`, async () => {
        await expectRefused(await send(path, crossSite(origin)));
      });
    }
  }

  for (const type of ["text/plain;charset=UTF-8", "text/ping", "application/x-sveltekit-formdata", null]) {
    it(`are refused with content type ${type ?? "absent"}`, async () => {
      await expectRefused(await send("/api/_test/public", crossSite(EVIL, type)));
    });
  }

  it("are refused without any cookie", async () => {
    const init = { method: "POST", body: "a=1", headers: { "content-type": URLENCODED, origin: EVIL } };
    await expectRefused(await send("/api/_test/public", init));
  });

  it("do not exempt a Bearer header outside the API", async () => {
    const headers = { "content-type": URLENCODED, authorization: "Bearer x", origin: EVIL };
    const init = { method: "POST", body: "a=1", headers };
    const { response, reached } = await call("/contact", init);
    expect(reached).toBe(false);
    await expectRefused(response);
  });

  it("allow a client that sends neither Origin nor cookies, which carries no ambient login", async () => {
    const init = { method: "POST", body: "a=1", headers: { "content-type": URLENCODED } };
    expect((await send("/api/_test/public", init)).status).toBe(200);
  });

  it("allow the site's own origin", async () => {
    const { reached } = await call("/waitlist", crossSite(ORIGIN), { peer: "192.0.2.90" });
    expect(reached).toBe(true);
  });

  it("allow a multipart upload by API key without Origin", async () => {
    const key = createKey(createUser({ role: "admin" }), ["admin"]);
    const form = new FormData();
    form.set("file", new File(["not an image"], "a.txt", { type: "text/plain" }));
    const init = { method: "POST", body: form, headers: { authorization: key.authorization } };
    const { response, reached } = await call("/api/upload-avatar", init);
    expect(reached).toBe(true);
    expect(response.status).not.toBe(403);
  });

  it("allow one-click unsubscribe, which proves itself with a signed token", async () => {
    const init = { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "content-type": URLENCODED } };
    const response = await send("/api/newsletter/unsubscribe?token=bad", init);
    expect(response.status).not.toBe(403);
  });
});
