import { API_KEY_SCOPES, WEBHOOK_EVENT_TYPES } from "./contract.ts";

const ACTIONS = [
  { name: "List Items", method: "GET", path: "/api/items", description: "Retrieve a list of items" },
  {
    name: "Create Item",
    method: "POST",
    path: "/api/items",
    description: "Create a new item",
    requestBody: { description: "string", name: "string" },
  },
  { name: "Publish Blog Post", method: "POST", path: "/api/blog/:id/publish", description: "Publish a blog post" },
  { name: "Search Blog", method: "GET", path: "/api/blog/search", description: "Search blog posts", query: "?q=..." },
  {
    name: "Broadcast Notification",
    method: "POST",
    path: "/api/admin/notifications/broadcast",
    description: "Send a notification broadcast",
    requestBody: { message: "string", title: "string" },
  },
  {
    name: "List Org Members",
    method: "GET",
    path: "/api/orgs/:orgId/members",
    description: "List organization members",
  },
];

export function automationManifest(origin: string) {
  return {
    actions: ACTIONS.map(({ query, ...action }) => ({
      ...action,
      endpoint: `${action.method} ${action.path}${query ?? ""}`,
    })),
    auth: {
      description: "API key with vk_live_ prefix",
      headerName: "Authorization",
      headerValueFormat: "Bearer vk_live_your_api_key",
      scopes: [...API_KEY_SCOPES],
      type: "bearer",
    },
    baseUrl: `${new URL(origin).origin}/api`,
    name: "Vibekit",
    triggers: WEBHOOK_EVENT_TYPES.filter((type) => type !== "*").map((event) => ({
      description: `Fires when a ${event.replace(".", " ")} event occurs`,
      event,
      name: event,
      payloadExample: {
        data: { id: "uuid", type: event.split(".")[0] },
        eventType: event,
        occurredAt: Date.now(),
        webhookId: "uuid",
      },
    })),
    version: "1.0.0",
    webhookSetup: {
      createEndpoint: "POST /api/webhooks",
      deleteEndpoint: "DELETE /api/webhooks/:id",
      description: "Subscribe to events by creating webhook endpoints",
      examplePayload: { events: ["blog.create"], url: "https://your-app.com/webhooks/vibekit" },
      signatureAlgorithm: "HMAC-SHA256",
      signatureHeader: "X-Webhook-Signature",
      timestampHeader: "X-Webhook-Timestamp",
    },
  };
}
