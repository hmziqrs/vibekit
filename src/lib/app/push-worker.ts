import type { PushPayload, ServiceWorkerHost } from "#lib/app/service-worker-host.ts";

export function installPushWorker(worker: ServiceWorkerHost): void {
  const icon = "/favicon.ico";
  const title = "Vibekit";
  const body = "You have a new notification";

  async function focusOrOpen(url: string): Promise<unknown> {
    const windows = await worker.clients.matchAll({ includeUncontrolled: true, type: "window" });
    const open = windows.find((client) => client.url.includes(url));
    return open ? open.focus() : worker.clients.openWindow(url);
  }

  worker.addEventListener("push", (event) => {
    let data: PushPayload = { body, icon, title };

    if (event.data) {
      try {
        data = event.data.json();
      } catch {
        data.body = event.data.text();
      }
    }

    const options = {
      body: data.body ?? "",
      data: data.data ?? {},
      icon: data.icon ?? icon,
      vibrate: [100, 50, 100],
    };

    event.waitUntil(worker.registration.showNotification(data.title ?? title, options));
  });

  worker.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil(focusOrOpen(event.notification.data?.url ?? "/app/notifications"));
  });
}
