import type { RequestHandler } from "./$types";

import { completeUpload } from "#lib/domains/media/uploads.server.ts";
import { apiEndpoint } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

export const _security = routeSecurity("POST", {
  access: "session-or-key",
  rateLimit: rateLimitRule("upload-complete", 10),
});

export const POST: RequestHandler = apiEndpoint(async ({ request, params, locals }) => {
  const owner = { userId: requirePrincipal(request).userId, sessionId: params.id ?? "" };
  return Response.json(await completeUpload(locals.deps, owner));
});
