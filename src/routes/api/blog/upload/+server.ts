import type { RequestHandler } from "./$types";

import { formFile } from "#lib/domains/media/request.server.ts";
import { uploadFile } from "#lib/domains/media/uploads.server.ts";
import { apiEndpoint } from "#lib/server/http/errors.server.ts";
import { rateLimitRule, routeSecurity, UPLOAD_BODY_LIMIT_BYTES } from "#lib/server/http/route-meta.server.ts";
import { validateMediaUpload } from "#lib/domains/media/upload-rules.server.ts";

export const _security = routeSecurity("POST", {
  access: "admin",
  rateLimit: rateLimitRule("blog-upload", 20),
  bodyLimitBytes: UPLOAD_BODY_LIMIT_BYTES,
});

export const POST: RequestHandler = apiEndpoint(async (event) => {
  const file = await formFile(event, "file");
  const { key, url } = await uploadFile(event.locals.deps, file, { validate: validateMediaUpload });
  return Response.json({ key, url }, { status: 201 });
});
