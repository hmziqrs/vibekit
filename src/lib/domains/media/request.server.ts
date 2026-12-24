import type { RequestEvent } from "@sveltejs/kit";

import { BadRequestError } from "#lib/server/errors.ts";

export async function formFile(event: Pick<RequestEvent, "request">, field: string): Promise<File> {
  let form: FormData;
  try {
    form = await event.request.formData();
  } catch {
    throw new BadRequestError("Request body is malformed.");
  }
  const file = form.get(field);
  if (!(file instanceof File)) throw new BadRequestError("No file provided");
  return file;
}
