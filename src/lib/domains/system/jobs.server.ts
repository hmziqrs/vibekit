import type { JobModule } from "#lib/server/jobs/job-module.ts";

import { runCleanup } from "./cleanup.server.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_HOUR_UTC = 3;

export const jobs: JobModule = {
  handlers: {
    "cleanup.daily": {
      run: async ({ deps }) => {
        await runCleanup(deps.db);
      },
    },
  },
  schedules: [{ name: "cleanup.daily", everyMs: DAY_MS, offsetMs: CLEANUP_HOUR_UTC * 60 * 60 * 1000 }],
};
