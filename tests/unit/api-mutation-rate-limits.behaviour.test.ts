import { createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const mutations: [string, string][] = [
  ["POST", "/api/items"],
  ["PATCH", "/api/items/:id"],
  ["DELETE", "/api/items/:id"],
  ["POST", "/api/terms/accept"],
  ["POST", "/api/uploads/session"],
  ["DELETE", "/api/trusted-devices/:id"],
  ["DELETE", "/api/trusted-devices"],
  ["POST", "/api/user/onboarding"],
  ["PATCH", "/api/notifications/:id/read"],
  ["DELETE", "/api/notifications/:id"],
  ["PATCH", "/api/notifications/:id/archive"],
  ["PATCH", "/api/notifications/:id/unarchive"],
  ["PATCH", "/api/notifications/preferences"],
  ["POST", "/api/billing/usage"],
  ["PATCH", "/api/api-keys/:id"],
  ["POST", "/api/api-keys/:id/revoke"],
  ["DELETE", "/api/api-keys/:id"],
  ["PATCH", "/api/webhooks/:id"],
  ["DELETE", "/api/webhooks/:id"],
  ["POST", "/api/integrations/connect/:provider"],
  ["DELETE", "/api/integrations/:id"],
  ["POST", "/api/integrations/:id/refresh"],
  ["PATCH", "/api/comments/:id"],
  ["DELETE", "/api/comments/:id"],
  ["POST", "/api/invitations/:token/accept"],
  ["POST", "/api/invitations/:token/decline"],
  ["POST", "/api/billing/coupons/redeem"],
  ["POST", "/api/storage/presign-get"],
  ["POST", "/api/storage/presign-put"],
  ["PATCH", "/api/orgs/:orgId"],
  ["DELETE", "/api/orgs/:orgId/members/:memberId"],
  ["DELETE", "/api/orgs/:orgId/invitations/:invitationId"],
  ["POST", "/api/orgs/:orgId/transfer-ownership"],
];

describe("mutation endpoint rate limiting", () => {
  it.each(mutations)("%s %s answers 429 once its limit is used", async (method, pattern) => {
    const path = pattern.replace(/:\w+/g, "missing");
    const cookie = sessionCookie(createUser());
    const call = () =>
      send(path, {
        method,
        body: "{}",
        headers: { cookie, origin: ORIGIN, "content-type": "application/json", "content-length": "2" },
      });
    const first = await call();
    const limit = Number(first.headers.get("x-ratelimit-limit"));
    expect(limit).toBeGreaterThan(0);
    for (let count = 1; count < limit; count++) expect((await call()).status).not.toBe(429);
    const refused = await call();
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
