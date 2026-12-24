import { afterEach, beforeAll, describe, expect, it, spyOn } from "bun:test";

import { clientMounter, routeFetch, until, type ClientMount } from "#root/tests/helpers/client-mount.ts";
import { serverRenderer, type ServerRender } from "#root/tests/helpers/ssr.ts";

const ORIGIN = "http://localhost:3000";
const MINUTE = 60_000;

let mountTracker: ClientMount;
let renderDashboard: ServerRender;
let unmount: (() => void) | undefined;

beforeAll(async () => {
  renderDashboard = await serverRenderer("#src/routes/(app)/app/dashboard/+page.svelte");
  mountTracker = await clientMounter("#lib/app/reading-tracker.svelte", `${ORIGIN}/blog/post`);
}, 60_000);

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

async function track(viewStatus: number) {
  const calls = routeFetch(
    { request: () => Promise.resolve(Response.json({ recorded: true, viewId: "v1" }, { status: viewStatus })) },
    ORIGIN,
  );
  let tick: (() => void) | undefined;
  const timer = spyOn(globalThis, "setInterval").mockImplementation(((run: () => void) => {
    tick = run;
    return 0;
  }) as never);
  unmount = mountTracker({ postId: "p1" });
  await until(() => tick && calls.length === 1, "the view call");
  await Bun.sleep(20);
  tick?.();
  await Bun.sleep(20);
  timer.mockRestore();
  return calls.map((entry) => entry.path);
}

describe("reading tracker", () => {
  it("reports progress once the view is recorded", async () => {
    expect(await track(200)).toEqual(["/api/analytics/view", "/api/analytics/reading"]);
  });

  it("reports no progress when recording the view fails", async () => {
    expect(await track(500)).toEqual(["/api/analytics/view"]);
  });
});

function dashboard(entries: { action: string; minutesAgo: number }[]) {
  return renderDashboard({
    context: [["auth", { user: { name: "Ada" } }]],
    queries: [
      [["stats"], { activeItems: 1, itemsThisWeek: 1, totalItems: 1 }],
      [["items", "recent"], []],
      [
        ["audit-log"],
        entries.map(({ action, minutesAgo }, index) => ({
          action,
          createdAt: new Date(Date.now() - minutesAgo * MINUTE).toISOString(),
          id: String(index),
        })),
      ],
    ],
  })
    .replaceAll(/<!--.*?-->|<[^>]+>/g, " ")
    .replaceAll(/\s+/g, " ");
}

describe("dashboard recent activity", () => {
  it("names the known actions and shows any other one as it is", () => {
    const text = dashboard(
      ["item.create", "item.update", "item.delete", "account.export", "billing.refund"].map((action) => ({
        action,
        minutesAgo: 0,
      })),
    );

    for (const label of ["Created an item", "Updated an item", "Deleted an item", "Exported account data"]) {
      expect(text).toContain(label);
    }
    expect(text).toContain("billing.refund");
    expect(text).not.toContain("item.create");
  });

  it("shows how long ago each entry happened", () => {
    const text = dashboard([0, 5, 120, 3 * 24 * 60].map((minutesAgo) => ({ action: "item.create", minutesAgo })));

    for (const age of ["just now", "5m ago", "2h ago", "3d ago"]) expect(text).toContain(age);
  });
});
