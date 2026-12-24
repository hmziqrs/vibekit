import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

import { notificationPreferenceSchema, pushSubscribeSchema, pushUnsubscribeSchema, readAllSchema } from "./contract.ts";
import {
  deleteAll,
  deleteMany,
  deleteOwned,
  getNotificationPreferences,
  getUserPushSubscriptions,
  listNotifications,
  markAllRead,
  removeOwnSubscription,
  sendPushNotification,
  setNotificationPreference,
  subscribeToPush,
  unreadCount,
  updateOwned,
} from "./service.server.ts";

const access = "session-or-key";
const ROOT = "/api/notifications";
const mutate = rateLimitRule("notifications-mutate", 30, 60_000);
const success = { success: true };

interface Definition {
  method: RouteMethod;
  path: string;
  name: string;
  rateLimit?: ReturnType<typeof rateLimitRule>;
}

type Handler = Parameters<typeof defineRoute>[2];

function route(app: ApiApp, { method, path, name, rateLimit }: Definition, handler: Handler): void {
  const security = routeSecurity(method, { access, ...(rateLimit ? { rateLimit } : {}) });
  defineRoute(app, { method, path, name, security }, handler);
}

const userOf = ({ req }: RouteContext) => requirePrincipal(req).userId;
const targetOf = (context: RouteContext) => ({ userId: userOf(context), id: context.params["id"] ?? "" });

function parse<T>(schema: z.ZodType<T>, body: unknown, message = "Validation failed"): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
  throw new ApiError(400, "bad_request", message, details);
}

function mountInbox(app: ApiApp, { db }: Deps): void {
  const rateLimit = rateLimitRule("notifications-list", 60, 60_000);
  route(app, { method: "GET", path: ROOT, name: "notifications.list", rateLimit }, async (context) => {
    const { query } = context;
    const { page, limit, offset } = parsePagination(
      { limit: query["limit"] ?? null, page: query["page"] ?? null },
      { limit: 20, maxLimit: 50 },
    );
    const { type, read, archived } = query;
    const result = await listNotifications(db, userOf(context), { limit, offset, type, read, archived });
    return { limit, notifications: result.notifications, page, total: result.total };
  });
  route(app, { method: "GET", path: `${ROOT}/unread-count`, name: "notifications.unread" }, async (context) => ({
    count: await unreadCount(db, userOf(context)),
  }));
}

function mountChanges(app: ApiApp, { db }: Deps): void {
  const changes = [
    { action: "read", change: () => ({ readAt: new Date() }) },
    { action: "archive", change: () => ({ archivedAt: new Date() }) },
    { action: "unarchive", change: () => ({ archivedAt: null }) },
  ];
  for (const { action, change } of changes) {
    const definition = { method: "PATCH", path: `${ROOT}/:id/${action}`, name: `notifications.${action}` } as const;
    route(app, { ...definition, rateLimit: mutate }, (context) => {
      updateOwned(db, targetOf(context), change());
      return success;
    });
  }
  route(
    app,
    { method: "PATCH", path: `${ROOT}/read-all`, name: "notifications.readAll", rateLimit: mutate },
    (context) => {
      const { before } = parse(readAllSchema, context.body);
      markAllRead(db, userOf(context), before);
      return success;
    },
  );
}

function mountRemovals(app: ApiApp, { db }: Deps): void {
  route(app, { method: "DELETE", path: `${ROOT}/:id`, name: "notifications.delete", rateLimit: mutate }, (context) => {
    deleteOwned(db, userOf(context), context.params["id"] ?? "");
    return success;
  });
  route(
    app,
    { method: "POST", path: `${ROOT}/bulk-delete`, name: "notifications.bulkDelete", rateLimit: mutate },
    (context) => {
      const { body } = context;
      if (typeof body !== "object" || body === null) return { deleted: 0 };
      const { ids } = body as { ids?: unknown };
      if (Array.isArray(ids)) return { deleted: deleteMany(db, userOf(context), ids) };
      deleteAll(db, userOf(context));
      return { deleted: "all" };
    },
  );
}

function mountPreferences(app: ApiApp, { db }: Deps): void {
  const path = `${ROOT}/preferences`;
  route(app, { method: "GET", path, name: "notifications.preferences.get" }, async (context) => ({
    preferences: await getNotificationPreferences(db, userOf(context)),
  }));
  const rateLimit = rateLimitRule("notification-prefs", 10, 60_000);
  route(app, { method: "PATCH", path, name: "notifications.preferences.set", rateLimit }, async (context) => {
    const input = parse(notificationPreferenceSchema, context.body, "channel, type, and enabled are required");
    await setNotificationPreference(db, { ...input, userId: userOf(context) });
    return success;
  });
}

function mountSubscriptions(app: ApiApp, { db }: Deps): void {
  const subscribeLimit = rateLimitRule("push-subscribe", 10, 60_000);
  route(
    app,
    { method: "POST", path: "/api/push/subscribe", name: "push.subscribe", rateLimit: subscribeLimit },
    async (context) => {
      const input = parse(pushSubscribeSchema, context.body);
      const userAgent = context.req.headers.get("user-agent");
      await subscribeToPush(db, { ...input, userId: userOf(context), ...(userAgent ? { userAgent } : {}) });
      return Response.json(success, { status: 201 });
    },
  );
  const unsubscribeLimit = rateLimitRule("push-unsubscribe", 10, 60_000);
  route(
    app,
    { method: "POST", path: "/api/push/unsubscribe", name: "push.unsubscribe", rateLimit: unsubscribeLimit },
    async (context) => {
      const { endpoint } = parse(pushUnsubscribeSchema, context.body);
      await removeOwnSubscription(db, userOf(context), endpoint);
      return success;
    },
  );
  route(app, { method: "GET", path: "/api/push/subscriptions", name: "push.subscriptions" }, async (context) => {
    const subscriptions = await getUserPushSubscriptions(db, userOf(context));
    return { subscriptions: subscriptions.map(({ createdAt, endpoint, id }) => ({ createdAt, endpoint, id })) };
  });
}

function mountPushTest(app: ApiApp, { db, env }: Deps): void {
  const rateLimit = rateLimitRule("push-test", 3, 60_000);
  route(app, { method: "POST", path: "/api/push/test", name: "push.test", rateLimit }, (context) => {
    if (!env.vapid) throw new ApiError(400, "bad_request", "Push notifications not configured");
    return sendPushNotification(db, userOf(context), {
      body: "This is a test push notification",
      data: { url: "/app/notifications" },
      title: "Test Notification",
    });
  });
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountInbox(app, deps);
  mountChanges(app, deps);
  mountRemovals(app, deps);
  mountPreferences(app, deps);
  mountSubscriptions(app, deps);
  mountPushTest(app, deps);
  return app;
}
