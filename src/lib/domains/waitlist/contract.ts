import { z } from "zod/v4";

import { email } from "#lib/validators.ts";

export const waitlistSchema = z.object({
  email,
});
