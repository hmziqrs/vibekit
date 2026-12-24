import { z } from "zod";

import type { JobModule } from "#lib/server/jobs/job-module.ts";

import { dispatchToIntegrations } from "./service.server.ts";

const messageSchema = z.object({
  userId: z.string(),
  message: z.object({
    body: z.string().nullish(),
    link: z.string().nullish(),
    title: z.string(),
    type: z.enum(["error", "info", "success", "warning"]).nullish(),
  }),
});

export const jobs: JobModule = {
  handlers: {
    "integration.dispatch": {
      concurrency: 2,
      run: async ({ deps, payload }) => {
        const { userId, message } = messageSchema.parse(payload);
        const { body, link, title, type } = message;
        await dispatchToIntegrations(deps.db, userId, {
          title,
          ...(body ? { body } : {}),
          ...(link ? { link } : {}),
          ...(type ? { type } : {}),
        });
      },
    },
  },
};
