import { listTrustedDevices, revokeAllTrustedDevices, revokeTrustedDevice } from "#lib/domains/auth/service.server.ts";
import { onboardingSchema, reactivateAccountSchema } from "#lib/domains/users/contract.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { LONG_TIMEOUT_MS, rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { exportAccount } from "./export.server.ts";
import {
  acceptTerms,
  deactivateAccount,
  deleteAccount,
  onboardingState,
  reactivateAccount,
  saveOnboarding,
  termsStatus,
} from "./service.server.ts";

const access = "session-or-key";
const HOUR_MS = 3_600_000;

function userIdOf(request: Request): string {
  return requirePrincipal(request).userId;
}

function mountTerms(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/terms/accept",
      name: "users.terms.accept",
      security: routeSecurity("POST", { access, rateLimit: rateLimitRule("terms-accept", 5) }),
    },
    async ({ req }) => {
      await acceptTerms(db, userIdOf(req));
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/terms/status",
      name: "users.terms.status",
      security: routeSecurity("GET", { access }),
    },
    ({ req }) => termsStatus(db, userIdOf(req)),
  );
}

function mountAccount(app: ApiApp, deps: Deps): void {
  const { db } = deps;
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/account/export",
      name: "users.account.export",
      security: routeSecurity("GET", {
        access,
        rateLimit: rateLimitRule("data-export", 1, HOUR_MS),
        timeoutMs: LONG_TIMEOUT_MS,
      }),
    },
    async ({ req }) => {
      const data = await exportAccount(db, userIdOf(req));
      const day = data.exportedAt.slice(0, 10);
      return Response.json(data, {
        headers: { "Content-Disposition": `attachment; filename="vibekit-export-${day}.json"` },
      });
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/account",
      name: "users.account.delete",
      security: routeSecurity("DELETE", { access, rateLimit: rateLimitRule("account-delete", 3, HOUR_MS) }),
    },
    async ({ req }) => {
      await deleteAccount(deps, userIdOf(req));
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: "/api/account/deactivate",
      name: "users.account.deactivate",
      security: routeSecurity("PATCH", { access, rateLimit: rateLimitRule("account-deactivate", 3, HOUR_MS) }),
    },
    async ({ req }) => {
      await deactivateAccount(db, userIdOf(req));
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/account/reactivate",
      name: "users.account.reactivate",
      security: routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("reactivate", 5) }),
    },
    async ({ body }) => {
      const parsed = reactivateAccountSchema.safeParse(body ?? {});
      if (!parsed.success) throw new BadRequestError("Email and password are required");
      await reactivateAccount(db, parsed.data.email, parsed.data.password);
      return { success: true };
    },
  );
}

function mountDevices(app: ApiApp, { db }: Deps): void {
  const rateLimit = rateLimitRule("trusted-devices", 10);
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/trusted-devices",
      name: "users.devices.list",
      security: routeSecurity("GET", { access }),
    },
    ({ req }) => ({ devices: listTrustedDevices(db, userIdOf(req)) }),
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/trusted-devices/:id",
      name: "users.devices.revoke",
      security: routeSecurity("DELETE", { access, rateLimit }),
    },
    ({ req, params }) => {
      revokeTrustedDevice(db, userIdOf(req), params["id"] ?? "");
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/trusted-devices",
      name: "users.devices.revoke-all",
      security: routeSecurity("DELETE", { access, rateLimit }),
    },
    ({ req }) => ({ count: revokeAllTrustedDevices(db, userIdOf(req)) }),
  );
}

function mountOnboarding(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/user/onboarding",
      name: "users.onboarding.get",
      security: routeSecurity("GET", { access }),
    },
    ({ req }) => onboardingState(db, userIdOf(req)),
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/user/onboarding",
      name: "users.onboarding.save",
      security: routeSecurity("POST", { access, rateLimit: rateLimitRule("onboarding", 5) }),
    },
    ({ req, body }) => {
      const parsed = onboardingSchema.safeParse(body ?? {});
      if (!parsed.success) throw new BadRequestError("Invalid onboarding data");
      saveOnboarding(db, userIdOf(req), parsed.data);
      return { success: true };
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountTerms(app, deps);
  mountAccount(app, deps);
  mountDevices(app, deps);
  mountOnboarding(app, deps);
  return app;
}
