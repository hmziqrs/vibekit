import { describe, expect, it, mock } from "bun:test";

describe("keyboard Navigation", () => {
  describe("shortcut registration", () => {
    it("registers and returns shortcuts", { timeout: 30_000 }, async () => {
      const { registerShortcut, getShortcuts } = await import("#lib/keyboard.svelte.ts");
      const unsub = registerShortcut({
        action: () => {},
        description: "Test shortcut",
        key: "x",
        mac: true,
      });
      const shortcuts = getShortcuts();
      expect(shortcuts.some((s) => s.description === "Test shortcut")).toBe(true);
      unsub();
    });

    it("unregisters shortcut on unsubscribe", { timeout: 30_000 }, async () => {
      const { registerShortcut, getShortcuts } = await import("#lib/keyboard.svelte.ts");
      const unsub = registerShortcut({
        action: () => {},
        description: "Temp shortcut",
        key: "t",
        mac: false,
      });
      unsub();
      const shortcuts = getShortcuts();
      expect(shortcuts.some((s) => s.description === "Temp shortcut")).toBe(false);
    });
  });

  describe("collision detection", () => {
    it("detects collision for same key+modifiers", { timeout: 30_000 }, async () => {
      const { registerShortcut, checkCollision } = await import("#lib/keyboard.svelte.ts");
      const unsub = registerShortcut({
        action: () => {},
        description: "Collision test",
        key: "c",
        mac: true,
      });
      const collision = checkCollision("c", true);
      expect(collision).toBeDefined();
      expect(collision?.description).toBe("Collision test");
      unsub();
    });

    it("no collision for different modifiers", { timeout: 30_000 }, async () => {
      const { registerShortcut, checkCollision } = await import("#lib/keyboard.svelte.ts");
      const unsub = registerShortcut({
        action: () => {},
        description: "Shift test",
        key: "d",
        mac: true,
        shift: true,
      });
      const collision = checkCollision("d", true, false);
      expect(collision).toBeUndefined();
      unsub();
    });
  });

  describe("keyboard shortcuts help panel", () => {
    it("shortcuts help component exists", { timeout: 30_000 }, async () => {
      await mock.module("@hmziqrs/brand-svelte/ui/dialog", () => ({}));
      await mock.module("@hmziqrs/brand-svelte/ui/kbd", () => ({ Kbd: {}, KbdGroup: {} }));
      const mod = await import("#lib/app/shortcuts-help.svelte");
      expect(mod.default).toBeFunction();
    });
  });
});
