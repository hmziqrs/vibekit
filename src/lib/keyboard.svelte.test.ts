import { afterEach, describe, expect, it } from "bun:test";

import { createFocusTrap, createRovingTabIndex } from "#lib/keyboard.svelte.ts";

function mount(): HTMLElement[] {
  document.body.innerHTML = "<div><button>a</button><button>b</button><button>c</button></div>";
  return [...document.querySelectorAll("button")];
}

function container(): HTMLElement {
  const element = document.querySelector("div");
  if (!element) throw new Error("no container");
  return element;
}

function press(target: Element | undefined, key: string, shiftKey = false): void {
  target?.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("createFocusTrap", () => {
  it("focuses the first element and wraps Tab in both directions", () => {
    const [first, , last] = mount();
    const trap = createFocusTrap(container());
    expect(document.activeElement).toBe(first ?? null);

    press(first, "Tab", true);
    expect(document.activeElement).toBe(last ?? null);

    press(last, "Tab");
    expect(document.activeElement).toBe(first ?? null);
    trap.destroy();
  });
});

describe("createFocusTrap limits", () => {
  it("skips disabled controls and tabindex -1", () => {
    document.body.innerHTML = '<div><button disabled>a</button><div tabindex="-1">b</div><a href="/x">c</a></div>';
    const trap = createFocusTrap(container());
    expect(document.activeElement?.textContent).toBe("c");
    trap.destroy();
  });

  it("focuses nothing in a container without focusable elements", () => {
    document.body.innerHTML = "<div><p>text</p></div>";
    const trap = createFocusTrap(container());
    expect(document.activeElement).toBe(document.body);
    trap.destroy();
  });

  it("stops wrapping Tab once destroyed", () => {
    const [first, , last] = mount();
    createFocusTrap(container()).destroy();
    last?.focus();
    press(last, "Tab");
    expect(document.activeElement).toBe(last ?? null);
    press(first, "Tab", true);
    expect(document.activeElement).toBe(last ?? null);
  });
});

describe("createRovingTabIndex", () => {
  it("stops moving the tab stop once destroyed", () => {
    const buttons = mount();
    createRovingTabIndex(container(), "button").destroy();
    press(buttons[0], "ArrowDown");
    expect(buttons[0]?.getAttribute("tabindex")).toBe("0");
  });

  it("moves the only tab stop with the arrow, Home and End keys", () => {
    const buttons = mount();
    const roving = createRovingTabIndex(container(), "button");
    const stops = () => buttons.map((button) => button.getAttribute("tabindex"));

    press(buttons[0], "ArrowDown");
    expect(stops()).toEqual(["-1", "0", "-1"]);
    press(buttons[1], "End");
    expect(stops()).toEqual(["-1", "-1", "0"]);
    press(buttons[2], "ArrowDown");
    expect(stops()).toEqual(["0", "-1", "-1"]);
    press(buttons[0], "ArrowUp");
    expect(stops()).toEqual(["-1", "-1", "0"]);
    press(buttons[2], "Home");
    expect(stops()).toEqual(["0", "-1", "-1"]);
    roving.destroy();
  });
});
