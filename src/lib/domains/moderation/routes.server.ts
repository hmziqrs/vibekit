import type { z } from "zod/v4";

import { appealSchema, createReportSchema } from "#lib/domains/moderation/contract.ts";
import { createReport, submitAppeal } from "#lib/domains/moderation/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

export function mount(app: ApiApp, { db, email, env }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/appeal",
      name: "moderation.appeal",
      security: routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("appeal", 3) }),
    },
    async ({ body }) => {
      const parsed = appealSchema.safeParse(body ?? {});
      if (!parsed.success) throw new ApiError(400, "bad_request", "Name, email, and message are required");
      const mailing = { email, origin: env.origin, inbox: env.contactNotificationEmail };
      await submitAppeal(db, mailing, parsed.data);
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/reports",
      name: "moderation.report",
      security: routeSecurity("POST", { access: "session-or-key", rateLimit: rateLimitRule("report", 10) }),
    },
    async ({ req, body }) => {
      const input = parseBody(createReportSchema, body);
      const created = await createReport(db, requirePrincipal(req).userId, input);
      return Response.json(created, { status: 201 });
    },
  );
  return app;
}
