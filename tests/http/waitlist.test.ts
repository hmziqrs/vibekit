import { deps } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { joinWaitlist } from "#lib/domains/waitlist/service.server.ts";
import { waitlistEntry } from "#lib/server/db/tables/index.ts";

describe("waitlist", () => {
  it("keeps one lower-cased entry per address", () => {
    joinWaitlist(deps.db, { email: "Soon@Example.org", ipAddress: "203.0.113.1" });
    joinWaitlist(deps.db, { email: "soon@example.org", ipAddress: null });
    expect(deps.db.select({ email: waitlistEntry.email }).from(waitlistEntry).all()).toEqual([
      { email: "soon@example.org" },
    ]);
  });
});
