<script lang="ts">
  import NotificationList from "@hmziqrs/brand-svelte/components/notification-list.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Popover from "@hmziqrs/brand-svelte/ui/popover";
  import Bell from "@lucide/svelte/icons/bell";
  import CircleAlert from "@lucide/svelte/icons/circle-alert";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import Info from "@lucide/svelte/icons/info";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { notificationText } from "#lib/domains/notifications/notification-text.ts";
  import { formatTimeAgo } from "#lib/notification-utils.ts";
  import { notification_bell_earlier } from "#lib/paraglide/messages/notification_bell_earlier.js";
  import { notification_bell_empty } from "#lib/paraglide/messages/notification_bell_empty.js";
  import { notification_bell_label } from "#lib/paraglide/messages/notification_bell_label.js";
  import { notification_bell_loading } from "#lib/paraglide/messages/notification_bell_loading.js";
  import { notification_bell_today } from "#lib/paraglide/messages/notification_bell_today.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  interface NotificationData {
    body: string | null;
    createdAt: string;
    entityId: string | null;
    entityType: string | null;
    id: string;
    link: string | null;
    metadata: string | null;
    readAt: string | null;
    title: string;
    type: "error" | "info" | "success" | "warning";
  }

  const icons = { error: CircleAlert, info: Info, success: CircleCheck, warning: TriangleAlert };
  const queryClient = useQueryClient();
  let open = $state(false);

  const unreadQuery = createQuery(() => ({
    queryFn: async (): Promise<{ count: number }> => {
      const res = await fetch("/api/notifications/unread-count");
      if (!res.ok) return { count: 0 };
      return (await res.json()) as { count: number };
    },
    queryKey: ["notifications", "unread-count"],
    refetchInterval: 30_000,
    retry: 0,
  }));

  const listQuery = createQuery(() => ({
    enabled: open,
    queryFn: async (): Promise<{ notifications: NotificationData[] }> => {
      const res = await fetch("/api/notifications?limit=10");
      if (!res.ok) return { notifications: [] };
      return (await res.json()) as { notifications: NotificationData[] };
    },
    queryKey: ["notifications", "list"],
    retry: 0,
  }));

  const unreadCount = $derived(unreadQuery.data?.count ?? 0);
  const rows = $derived(listQuery.data?.notifications ?? []);
  const bellLabel = $derived(
    unreadCount > 0 ? `${notification_bell_label()} (${unreadCount})` : notification_bell_label(),
  );

  function linkOf(row: NotificationData): string | undefined {
    if (row.link) return row.link;
    if (row.entityType && row.entityId) return `/${row.entityType.replace("_", "-")}/${row.entityId}`;
    return undefined;
  }

  const items = $derived(
    rows.map((row) => ({
      at: formatTimeAgo(row.createdAt),
      body: notificationText(row).body ?? undefined,
      day:
        new Date(row.createdAt).toDateString() === new Date().toDateString()
          ? notification_bell_today()
          : notification_bell_earlier(),
      href: linkOf(row) ?? `#${row.id}`,
      icon: icons[row.type],
      id: row.id,
      title: notificationText(row).title,
      unread: !row.readAt,
    })),
  );

  async function patch(url: string, body?: unknown) {
    const res = await fetch(url, {
      method: "PATCH",
      ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}),
    }).catch(() => undefined);
    if (res?.ok) await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }

  function markAllRead() {
    void patch("/api/notifications/read-all", { ids: rows.map((row) => row.id) });
  }

  async function openRow(event: MouseEvent) {
    const anchor = (event.target as HTMLElement).closest("a");
    if (!anchor) return;
    event.preventDefault();
    const href = anchor.getAttribute("href");
    const row = items.findIndex((entry) => entry.href === href);
    const target = rows[row];
    if (!target) return;
    if (!target.readAt) await patch(`/api/notifications/${target.id}/read`);
    const link = linkOf(target);
    if (!link) return;
    open = false;
    await goto(localizeHref(link));
  }
</script>

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="ghost" size="icon" class="relative" aria-label={bellLabel}>
        <Bell class="lucide" aria-hidden="true" />
        {#if unreadCount > 0}
          <span aria-hidden="true" class="absolute end-0 top-0 grid size-4 place-items-center rounded-full bg-destructive text-xs text-background">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        {/if}
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content align="end" class="w-80 p-0">
    {#if listQuery.isPending}
      <p class="px-4 py-6 text-center text-sm text-muted-foreground">{notification_bell_loading()}</p>
    {:else if items.length === 0}
      <p class="px-4 py-6 text-center text-sm text-muted-foreground">{notification_bell_empty()}</p>
    {:else}
      <div class="max-h-96 overflow-y-auto" role="presentation" onclick={openRow}>
        <NotificationList {items} onread={markAllRead} />
      </div>
    {/if}
  </Popover.Content>
</Popover.Root>
