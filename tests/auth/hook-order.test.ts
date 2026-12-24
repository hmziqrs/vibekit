import {
  createUser,
  errorOf,
  hookNames,
  ORIGIN,
  postJson,
  send,
  sessionCookie,
  setMaintenance,
} from "#root/tests/http/gateway-harness.ts";
import { afterAll, describe, expect, it } from "bun:test";

describe("hook order", () => {
  afterAll(() => setMaintenance(false));

  it("runs the eight hooks in the order of spec 04", () => {
    expect(hookNames).toEqual([
      "handleParaglide",
      "handleSecurityHeaders",
      "handleIdentity",
      "handleGateway",
      "handleAuth",
      "handleMaintenance",
      "handleDispatch",
      "handleRouteGuards",
    ]);
  });

  it("puts the API headers on a response the gateway ends early", async () => {
    const response = await postJson("/api/_test/session", {});
    expect(response.status).toBe(401);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("lets the size gate answer before access is checked", async () => {
    const response = await postJson("/api/_test/session", "{}", { "content-length": "2000000" });
    expect(response.status).toBe(413);
  });

  it("lets access answer before maintenance", async () => {
    setMaintenance(true);
    expect((await postJson("/api/_test/session", {})).status).toBe(401);
    expect((await postJson("/api/_test/public", {})).status).toBe(503);
  });

  it("sends /api/auth to Better Auth before maintenance", async () => {
    setMaintenance(true);
    const response = await send("/api/auth/get-session");
    expect(response.status).toBe(200);
  });

  it("denies keys and plain users on admin routes and requires two-factor", async () => {
    setMaintenance(false);
    const call = (cookie: string) => postJson("/api/_test/admin", {}, { cookie, origin: ORIGIN });
    expect((await call(sessionCookie(createUser()))).status).toBe(403);
    const unenrolled = await call(sessionCookie(createUser({ role: "admin" })));
    expect((await errorOf(unenrolled)).message).toContain("Two-factor");
    expect((await call(sessionCookie(createUser({ role: "admin", twoFactorEnabled: true })))).status).toBe(200);
  });

  it("treats a suspended session as anonymous", async () => {
    const cookie = sessionCookie(createUser({ status: "suspended" }));
    expect((await postJson("/api/_test/session", {}, { cookie, origin: ORIGIN })).status).toBe(401);
  });

  it("guards pages last", async () => {
    const response = await send("/app/settings");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login?next=%2Fapp%2Fsettings");
  });
});
