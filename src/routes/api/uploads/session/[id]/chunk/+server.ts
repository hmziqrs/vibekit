import type { RequestHandler } from "./$types";

import { receiveChunk } from "#lib/domains/media/uploads.server.ts";
import { apiEndpoint } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, UPLOAD_BODY_LIMIT_BYTES } from "#lib/server/http/route-meta.server.ts";

export const _security = routeSecurity("POST", {
  access: "session-or-key",
  rateLimit: rateLimitRule("upload-chunk", 30),
  bodyLimitBytes: UPLOAD_BODY_LIMIT_BYTES,
  rawBody: true,
});

export const POST: RequestHandler = apiEndpoint(async ({ request, url, params, locals }) => {
  const owner = { userId: requirePrincipal(request).userId, sessionId: params.id ?? "" };
  const read = () => request.arrayBuffer();
  return Response.json(await receiveChunk(locals.deps.db, owner, url.searchParams.get("index"), read));
});
