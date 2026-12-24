import { publishDue } from "#lib/server/blog/publish-due.server.ts";
import type { JobModule } from "#lib/server/jobs/job-module.ts";

const PUBLISH_DUE_JOB = "blog.publish-due";
const PUBLISH_EVERY_MS = 300_000;

export const jobs: JobModule = {
  handlers: {
    [PUBLISH_DUE_JOB]: {
      run: async ({ deps }) => {
        await publishDue(deps.db);
      },
    },
  },
  schedules: [{ name: PUBLISH_DUE_JOB, everyMs: PUBLISH_EVERY_MS }],
};
