import type { RequestHandler } from "./$types";

import { formFile } from "#lib/domains/media/request.server.ts";
import { uploadAvatar } from "#lib/domains/media/uploads.server.ts";
import { apiEndpoint } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, UPLOAD_BODY_LIMIT_BYTES } from "#lib/server/http/route-meta.server.ts";

export const _security = routeSecurity("POST", {
  access: "session-or-key",
  rateLimit: rateLimitRule("avatar-upload", 10),
  bodyLimitBytes: UPLOAD_BODY_LIMIT_BYTES,
});

export const POST: RequestHandler = apiEndpoint(async (event) => {
  const { userId } = requirePrincipal(event.request);
  const file = await formFile(event, "avatar");
  return Response.json({ image: await uploadAvatar(event.locals.deps, userId, file) });
});
