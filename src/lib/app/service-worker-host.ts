export interface PushPayload {
  body?: string;
  data?: { url?: string };
  icon?: string;
  title?: string;
}

interface ExtendableEvent {
  waitUntil(work: Promise<unknown>): void;
}

export interface PushMessageEvent extends ExtendableEvent {
  data: { json(): PushPayload; text(): string } | null;
}

export interface NotificationClickEvent extends ExtendableEvent {
  notification: { close(): void; data: { url?: string } | null };
}

interface WindowClient {
  url: string;
  focus(): Promise<unknown>;
}

export interface ServiceWorkerHost {
  addEventListener(type: "push", listener: (event: PushMessageEvent) => void): void;
  addEventListener(type: "notificationclick", listener: (event: NotificationClickEvent) => void): void;
  clients: {
    matchAll(options: { includeUncontrolled: boolean; type: "window" }): Promise<WindowClient[]>;
    openWindow(url: string): Promise<unknown>;
  };
  registration: {
    showNotification(
      title: string,
      options: { body: string; data: { url?: string }; icon: string; vibrate: number[] },
    ): Promise<void>;
  };
}
