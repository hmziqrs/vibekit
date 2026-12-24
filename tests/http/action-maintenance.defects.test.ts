import { deps, ORIGIN, setMaintenance } from "#root/tests/http/gateway-harness.ts";
import { ACTION_PATHS, adminHeaders, call } from "#root/tests/http/kit-routes.ts";
import { afterAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { contactSubmission, waitlistEntry } from "#lib/server/db/tables/index.ts";

const FIELDS = { email: "during@example.org", message: "A message long enough", name: "Writer", subject: "Hello" };

function submit(path: string, peer: string, headers: Record<string, string> = { origin: ORIGIN }) {
  return call(path, { method: "POST", body: new URLSearchParams(FIELDS), headers }, { peer });
}

const stored = () =>
  deps.db.select().from(contactSubmission).all().length + deps.db.select().from(waitlistEntry).all().length;

describe("form actions under maintenance", () => {
  afterAll(() => {
    setMaintenance(false);
    deps.db.delete(waitlistEntry).where(eq(waitlistEntry.email, FIELDS.email)).run();
    deps.db.delete(contactSubmission).where(eq(contactSubmission.email, FIELDS.email)).run();
  });

  for (const { path } of ACTION_PATHS) {
    it(`refuses ${path} and stores nothing`, async () => {
      setMaintenance(true);
      const before = stored();
      const { response } = await submit(path, "192.0.2.101");
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ errors: [{ field: "" }] });
      expect(stored()).toBe(before);
    });

    it(`lets a two-factor admin use ${path}`, async () => {
      setMaintenance(true);
      const { response } = await submit(path, "192.0.2.102", adminHeaders());
      expect(response.status).toBe(200);
    });
  }
});
