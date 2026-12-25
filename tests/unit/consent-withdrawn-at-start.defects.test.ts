import { describe, expect, it, mock } from "bun:test";

import { stubGlobal } from "#root/tests/helpers/bun-compat.ts";

const store = new Map<string, string>([["consent", "accepted"]]);
const tabs = new EventTarget();
stubGlobal("window", tabs);
stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

function declineInAnotherTab() {
  store.set("consent", "declined");
  tabs.dispatchEvent(Object.assign(new Event("storage"), { key: "consent" }));
}

const collection: boolean[] = [];
const logged: string[] = [];

await mock.module("firebase/app", () => ({ getApp: () => ({}), getApps: () => [], initializeApp: () => ({}) }));
await mock.module("firebase/analytics", () => ({
  initializeAnalytics: () => ({}),
  isSupported: () => {
    declineInAnotherTab();
    return Promise.resolve(true);
  },
  logEvent: (_analytics: unknown, name: string) => logged.push(name),
  setAnalyticsCollectionEnabled: (_analytics: unknown, enabled: boolean) => collection.push(enabled),
  setDefaultEventParameters: () => {},
}));

const { initConsent } = await import("#lib/consent.svelte.ts");
const { startAnalytics, trackPage } = await import("#lib/analytics.svelte.ts");

describe("consent withdrawn while Firebase is still starting", () => {
  it("leaves collection off", async () => {
    initConsent();

    trackPage({ page_location: "https://vibekit.test/", page_path: "/", page_referrer: "", page_title: "Home" });
    await startAnalytics("{}");

    expect(collection.at(-1)).toBe(false);
    expect(logged).toEqual([]);
  });
});
