import type { RequestHandler } from "./$types";

import { handleStripeWebhook } from "#lib/domains/billing/admin-service.server.ts";
import { apiEndpoint } from "#lib/server/http/errors.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

export const _security = routeSecurity("POST", {
  access: "signed:stripe",
  rateLimit: rateLimitRule("stripe-webhook", 100),
  rawBody: true,
});

export const POST: RequestHandler = apiEndpoint(({ request, locals }) => handleStripeWebhook(locals.deps, request));
