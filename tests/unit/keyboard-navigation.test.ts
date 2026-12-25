import { describe, expect, it, mock } from "bun:test";

describe("keyboard Navigation", () => {
  describe("keyboard shortcuts help panel", () => {
    it("shortcuts help component exists", { timeout: 30_000 }, async () => {
      await mock.module("@hmziqrs/brand-svelte/ui/dialog", () => ({}));
      await mock.module("@hmziqrs/brand-svelte/ui/kbd", () => ({ Kbd: {}, KbdGroup: {} }));
      const mod = await import("#lib/app/shortcuts-help.svelte");
      expect(mod.default).toBeFunction();
    });
  });
});
