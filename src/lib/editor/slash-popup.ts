import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { mount, unmount } from "svelte";

import type { SlashMenuItem } from "#lib/editor/slash-items.ts";
import SlashMenu from "#lib/editor/slash-menu.svelte";

type Props = SuggestionProps<SlashMenuItem, SlashMenuItem>;

export class SlashPopup {
  private command: ((item: SlashMenuItem) => void) | null = null;
  private component: object | null = null;
  private items: SlashMenuItem[] = [];
  private popup: HTMLDivElement | null = null;
  private selected = 0;

  onStart(props: Props): void {
    this.popup = document.createElement("div");
    this.popup.style.position = "absolute";
    this.popup.style.zIndex = "50";
    document.body.append(this.popup);
    this.onUpdate(props);
  }

  onUpdate(props: Props): void {
    this.command = props.command;
    this.items = props.items;
    this.selected = 0;
    this.render();
    this.position(props.clientRect);
  }

  onKeyDown({ event }: SuggestionKeyDownProps): boolean {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const step = event.key === "ArrowUp" ? this.items.length - 1 : 1;
      this.selected = (this.selected + step) % Math.max(this.items.length, 1);
      this.render();
      return true;
    }
    if (event.key === "Enter") {
      const item = this.items[this.selected];
      if (item) this.command?.(item);
      return true;
    }
    return event.key === "Escape";
  }

  onExit(): void {
    if (this.component) void unmount(this.component);
    this.popup?.remove();
    this.command = null;
    this.component = null;
    this.popup = null;
  }

  private position(clientRect: Props["clientRect"]): void {
    const rect = clientRect?.();
    if (!this.popup || !rect) return;
    this.popup.style.left = `${rect.left + window.scrollX}px`;
    this.popup.style.top = `${rect.bottom + window.scrollY + 4}px`;
  }

  private render(): void {
    if (!this.popup) return;
    if (this.component) void unmount(this.component);
    this.popup.innerHTML = "";
    this.component = mount(SlashMenu, {
      props: {
        items: this.items,
        onHover: (index: number) => {
          this.selected = index;
          this.render();
        },
        onSelect: (item: SlashMenuItem) => this.command?.(item),
        selectedIndex: this.selected,
      },
      target: this.popup,
    });
  }
}
