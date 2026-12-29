import type { RequestHandler } from "./$types";

import { createUploadSessionSchema } from "#lib/domains/media/contract.ts";
import { apiEndpoint, ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { createUploadSession } from "#lib/domains/media/upload-session.server.ts";

export const _security = routeSecurity("POST", {
  access: "session-or-key",
  rateLimit: rateLimitRule("upload-session", 10),
});

export const POST: RequestHandler = apiEndpoint(async ({ request, locals }) => {
  const { userId } = requirePrincipal(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "bad_request", "Request body is malformed.");
  }
  const parsed = createUploadSessionSchema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map(({ message, path }) => ({ message, path: path.join(".") }));
    throw new ApiError(400, "bad_request", "Validation failed", details);
  }
  const session = await createUploadSession(locals.deps.db, { ...parsed.data, userId });
  return Response.json(session, { status: 201 });
});
