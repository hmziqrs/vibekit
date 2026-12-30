import type { z } from "zod/v4";

import { ApiError } from "#lib/server/http/errors.server.ts";

export function validated<Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
  message = "Validation failed",
): z.infer<Schema> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    message: issue.message,
    path: issue.path.map(String).join("."),
  }));
  throw new ApiError(400, "bad_request", message, details);
}
