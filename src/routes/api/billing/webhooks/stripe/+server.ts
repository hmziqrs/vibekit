import type { RequestHandler } from "./$types";

import { receiveStripeEvent } from "#lib/domains/billing/admin-service.server.ts";
import { ApiError, apiEndpoint, errorResponse } from "#lib/server/http/errors.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

export const _security = routeSecurity("POST", {
  access: "signed:stripe",
  rateLimit: rateLimitRule("stripe-webhook", 100),
  rawBody: true,
});

export const POST: RequestHandler = apiEndpoint(async ({ request, locals }) => {
  const signature = request.headers.get("stripe-signature");
  try {
    return Response.json(await receiveStripeEvent(locals.deps, { signature, readBody: () => request.text() }));
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error.status, error.code ?? "internal", error.message);
    throw error;
  }
});
