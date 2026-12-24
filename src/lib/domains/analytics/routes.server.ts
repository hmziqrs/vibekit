import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { clientAddressOf } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { getVisitorHash } from "#lib/server/visitor-hash.ts";

import { recordReadingSchema, recordViewSchema } from "./contract.ts";
import { recordReading, recordView } from "./service.server.ts";

function jsonOf(body: unknown): unknown {
  if (typeof body !== "string") return body ?? {};
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new BadRequestError("Request body is not valid JSON");
  }
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(jsonOf(body));
  if (parsed.success) return parsed.data;
  throw new BadRequestError(parsed.error.issues.map((issue) => issue.message).join(", "));
}

const userAgentOf = (request: Request) => request.headers.get("user-agent") ?? "unknown";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/analytics/view",
      name: "analytics.view",
      security: routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("analytics-view", 30) }),
    },
    async ({ req, body }) => {
      const input = parse(recordViewSchema, body);
      const userAgent = userAgentOf(req);
      const visitorHash = await getVisitorHash(clientAddressOf(req), userAgent);
      const viewId = recordView(db, { ...input, userAgent, visitorHash });
      if (!viewId) return { reason: "dedup", recorded: false };
      return Response.json({ recorded: true, viewId }, { status: 201 });
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/analytics/reading",
      name: "analytics.reading",
      security: routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("analytics-reading", 10) }),
    },
    async ({ req, body }) => {
      const input = parse(recordReadingSchema, body);
      const visitorHash = await getVisitorHash(clientAddressOf(req), userAgentOf(req));
      recordReading(db, { ...input, visitorHash });
      return { updated: true };
    },
  );
  return app;
}
