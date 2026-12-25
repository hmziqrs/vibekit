import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { initWebVitals, markWebVitals, onWebVital } from "#lib/performance.svelte.ts";

type Report = (list: { getEntries: () => object[] }) => void;

const observers = new Map<string, Report>();
const hidden: (() => void)[] = [];

class FakeObserver {
  constructor(private readonly report: Report) {}

  observe({ type }: { type: string }): void {
    observers.set(type, this.report);
  }
}

const globals = globalThis as unknown as Record<string, unknown>;
const previous = { window: globals["window"], document: globals["document"], observer: globals["PerformanceObserver"] };

globals["window"] = { PerformanceObserver: FakeObserver };
globals["PerformanceObserver"] = FakeObserver;
globals["document"] = {
  visibilityState: "hidden",
  addEventListener: (_type: string, run: () => void) => hidden.push(run),
};

afterAll(() => {
  Object.assign(globals, {
    window: previous.window,
    document: previous.document,
    PerformanceObserver: previous.observer,
  });
});

beforeEach(() => {
  observers.clear();
  hidden.length = 0;
  initWebVitals();
});

interface Metric {
  name: string;
  rating: string;
  value: number;
}

function measure(type: string, entry: object): Metric[] {
  const seen: Metric[] = [];
  const stop = onWebVital((metric) => seen.push(metric));
  observers.get(type)?.({ getEntries: () => [entry] });
  for (const run of hidden) run();
  stop();
  return seen;
}

const lcp = (startTime: number) => measure("largest-contentful-paint", { startTime });
const cls = (value: number) => measure("layout-shift", { startTime: 1, value, hadRecentInput: false });
const inp = (duration: number) => measure("event", { duration });

describe("web vital ratings", () => {
  it.each([
    ["LCP", lcp, 1000, "good"],
    ["LCP", lcp, 2500, "good"],
    ["LCP", lcp, 3000, "needs-improvement"],
    ["LCP", lcp, 4000, "needs-improvement"],
    ["LCP", lcp, 5000, "poor"],
    ["CLS", cls, 0.05, "good"],
    ["CLS", cls, 0.1, "good"],
    ["CLS", cls, 0.15, "needs-improvement"],
    ["CLS", cls, 0.3, "poor"],
    ["INP", inp, 100, "good"],
    ["INP", inp, 300, "needs-improvement"],
    ["INP", inp, 600, "poor"],
  ])("rates %s by its thresholds (%#)", (name, emit, value, rating) => {
    expect(emit(value)).toMatchObject([{ name, value, rating }]);
  });
});

describe("web vital listeners", () => {
  it("marks each metric on the performance timeline until stopped", () => {
    performance.clearMarks();
    const stop = markWebVitals();
    lcp(1000);
    stop();
    lcp(5000);

    expect(performance.getEntriesByType("mark").map((mark) => mark.name)).toEqual(["LCP 1000.00 (good)"]);
  });

  it("calls a listener until it unsubscribes", () => {
    const seen: unknown[] = [];
    const stop = onWebVital((metric) => seen.push(metric));
    observers.get("largest-contentful-paint")?.({ getEntries: () => [{ startTime: 1 }] });
    stop();
    observers.get("largest-contentful-paint")?.({ getEntries: () => [{ startTime: 2 }] });

    expect(seen).toHaveLength(1);
  });
});
