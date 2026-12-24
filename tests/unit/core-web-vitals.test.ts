import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { initWebVitals, onWebVital } from "#lib/performance.svelte.ts";
import { stubGlobal, unstubAllGlobals } from "#root/tests/helpers/bun-compat.ts";

type Entry = Record<string, unknown>;
type Deliver = (list: { getEntries: () => Entry[] }) => void;

const observers = new Map<string, Deliver>();
let hide = () => {};

class Observer {
  private readonly deliver: Deliver;

  constructor(deliver: Deliver) {
    this.deliver = deliver;
  }

  observe({ type }: { type: string }) {
    observers.set(type, this.deliver);
  }
}

const seen: { name: string; rating: string; value: number }[] = [];
let stop = () => {};

beforeAll(() => {
  stubGlobal("window", { PerformanceObserver: Observer });
  stubGlobal("PerformanceObserver", Observer);
  stubGlobal("document", {
    visibilityState: "hidden",
    addEventListener: (_name: string, listener: () => void) => {
      hide = listener;
    },
  });
  stop = onWebVital((metric) => seen.push(metric));
  initWebVitals();
});

afterAll(() => {
  stop();
  unstubAllGlobals();
});

function report(type: string, entry: Entry) {
  seen.length = 0;
  observers.get(type)?.({ getEntries: () => [entry] });
}

function ratingAt(type: string, entry: Entry) {
  report(type, entry);
  return seen[0]?.rating;
}

describe("core Web Vitals", () => {
  it.each([
    [2500, "good"],
    [2501, "needs-improvement"],
    [4000, "needs-improvement"],
    [4001, "poor"],
  ])("rates an LCP of %d ms as %s", (startTime, rating) => {
    expect(ratingAt("largest-contentful-paint", { startTime })).toBe(rating);
    expect(seen[0]?.name).toBe("LCP");
  });

  it.each([
    [0.1, "good", 1000],
    [0.25, "needs-improvement", 10_000],
    [0.26, "poor", 20_000],
  ])("rates a CLS of %d as %s", (value, rating, startTime) => {
    expect(ratingAt("layout-shift", { value, startTime, hadRecentInput: false })).toBe(rating);
    expect(seen[0]?.name).toBe("CLS");
  });

  it("reports the worst interaction as INP when the page is hidden", () => {
    for (const [duration, rating] of [
      [200, "good"],
      [500, "needs-improvement"],
      [501, "poor"],
    ] as const) {
      report("event", { duration });
      hide();
      expect(seen).toMatchObject([{ name: "INP", value: duration, rating }]);
    }
  });

  it("stops calling a listener once it unsubscribes", () => {
    const own: string[] = [];
    onWebVital((metric) => own.push(metric.name))();
    report("largest-contentful-paint", { startTime: 1 });
    expect(own).toEqual([]);
  });
});
