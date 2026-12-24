import { beforeEach, describe, expect, it, mock } from "bun:test";

import { stubGlobal } from "#root/tests/helpers/bun-compat.ts";

const store = new Map<string, string>();
const tabs = new EventTarget();
stubGlobal("window", tabs);
stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

const collection: boolean[] = [];

await mock.module("firebase/app", () => ({ getApp: () => ({}), getApps: () => [], initializeApp: () => ({}) }));
await mock.module("firebase/analytics", () => ({
  getAnalytics: () => ({}),
  isSupported: () => Promise.resolve(true),
  setAnalyticsCollectionEnabled: (_analytics: unknown, enabled: boolean) => collection.push(enabled),
}));

const consent = await import("#lib/consent.svelte.ts");

function chooseInAnotherTab(value: string | null) {
  if (value === null) store.delete("consent");
  else store.set("consent", value);
  tabs.dispatchEvent(Object.assign(new Event("storage"), { key: "consent" }));
}

beforeEach(() => {
  collection.length = 0;
  chooseInAnotherTab("accepted");
});

describe("consent in several tabs", () => {
  it("follows a withdrawal made in another tab", () => {
    expect(consent.shouldTrack()).toBe(true);

    chooseInAnotherTab(null);

    expect([consent.getConsentStatus(), consent.shouldTrack()]).toEqual([null, false]);
  });

  it("stops and restarts Firebase collection with the choice", async () => {
    const { initAnalyticsIfConsented } = await import("#lib/analytics.svelte.ts");
    await initAnalyticsIfConsented("{}");

    chooseInAnotherTab("declined");
    expect(collection.at(-1)).toBe(false);
    chooseInAnotherTab("accepted");
    expect(collection.at(-1)).toBe(true);
  });
});
