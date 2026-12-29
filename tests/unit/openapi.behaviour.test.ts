import { ORIGIN, send } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

interface Operation {
  summary?: string;
  responses?: Record<string, unknown>;
  requestBody?: { content: Record<string, unknown> };
  security?: unknown[];
}

interface Spec {
  openapi: string;
  info: { title: string; version: string; description: string };
  servers: { url: string }[];
  tags: { name: string }[];
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, unknown>; securitySchemes: Record<string, { scheme?: string }> };
}

const source = await Bun.file(Bun.fileURLToPath(import.meta.resolve("#root/static/openapi.yaml"))).text();
const spec = Bun.YAML.parse(source) as Spec;
const METHODS = new Set(["get", "post", "put", "patch", "delete"]);
const operations = Object.entries(spec.paths).flatMap(([path, item]) =>
  Object.entries(item)
    .filter(([method]) => METHODS.has(method))
    .map(([method, operation]) => ({ path, method: method.toUpperCase(), operation })),
);

async function unserved(prefix: string): Promise<string[]> {
  const missing: string[] = [];
  const wanted = operations.filter(({ path }) => path === prefix || path.startsWith(`${prefix}/`));
  expect(wanted.length).toBeGreaterThan(0);
  for (const { path, method } of wanted) {
    const concrete = path.replaceAll(/\{[^}]+\}/g, "0199aaaa-0000-7000-8000-000000000000");
    const response = await send(concrete, { method, headers: { origin: ORIGIN, "content-length": "0" } });
    if (response.status === 404 || response.status === 405) missing.push(`${method} ${path}`);
  }
  return missing;
}

function includes(actual: string[], expected: string[]): void {
  for (const entry of expected) expect(actual).toContain(entry);
}

const documents = (...paths: string[]) => includes(Object.keys(spec.paths), paths);

describe("openAPI spec", () => {
  it("has valid openapi version", () => {
    expect(spec.openapi).toBe("3.1.0");
  });

  it("has required info fields", () => {
    expect(spec.info).toMatchObject({ title: "Vibekit API", version: "1.0.0" });
    expect(spec.info.description).toBeTruthy();
  });

  it("has servers defined", () => {
    expect(spec.servers.map((server) => server.url)).toEqual(["https://vibekit.link", "http://localhost:5173"]);
  });

  it("has security schemes", () => {
    expect(Object.keys(spec.components.securitySchemes)).toEqual(["cookieAuth", "bearerAuth"]);
    expect(spec.components.securitySchemes["bearerAuth"]?.scheme).toBe("bearer");
  });

  it("has tags defined", () => {
    includes(
      spec.tags.map((tag) => tag.name),
      [
        "Authentication",
        "Items",
        "Blog",
        "Users",
        "Webhooks",
        "API Keys",
        "Organizations",
        "Teams",
        "Billing",
        "Notifications",
      ],
    );
  });

  it("has component schemas", () => {
    includes(Object.keys(spec.components.schemas), [
      "Item",
      "BlogPost",
      "User",
      "Organization",
      "Team",
      "WebhookEndpoint",
      "WebhookDelivery",
      "ApiKey",
      "Notification",
      "BillingPlan",
      "Error",
    ]);
  });

  it("has paths defined", () => {
    expect(Object.keys(spec.paths).filter((path) => path.startsWith("/api/")).length).toBeGreaterThanOrEqual(20);
  });

  it("has operations with summaries", () => {
    expect(operations.filter(({ operation }) => !operation.summary)).toEqual([]);
  });

  it("has responses defined", () => {
    expect(operations.filter(({ operation }) => Object.keys(operation.responses ?? {}).length === 0)).toEqual([]);
  });

  it("items endpoints exist", async () => {
    documents("/api/items", "/api/items/{id}");
    expect(await unserved("/api/items")).toEqual([]);
  });

  it("webhooks endpoints exist", async () => {
    documents("/api/webhooks", "/api/webhooks/{id}", "/api/webhooks/{id}/test", "/api/webhooks/{id}/deliveries");
    expect(await unserved("/api/webhooks")).toEqual([]);
  });

  it("api-keys endpoints exist", async () => {
    documents("/api/api-keys", "/api/api-keys/{id}", "/api/api-keys/{id}/rotate", "/api/api-keys/{id}/revoke");
    expect(await unserved("/api/api-keys")).toEqual([]);
  });

  it("org endpoints exist", async () => {
    documents("/api/orgs", "/api/orgs/{orgId}", "/api/orgs/{orgId}/members");
    expect(await unserved("/api/orgs")).toEqual([]);
  });

  it("blog endpoints exist", async () => {
    documents("/api/blog", "/api/blog/search");
    expect(await unserved("/api/blog")).toEqual([]);
  });

  it("billing endpoints exist", async () => {
    documents("/api/billing/plans", "/api/billing/subscription", "/api/billing/checkout");
    expect(await unserved("/api/billing")).toEqual([]);
  });

  it("notification endpoints exist", async () => {
    documents("/api/notifications", "/api/notifications/unread-count", "/api/notifications/read-all");
    expect(await unserved("/api/notifications")).toEqual([]);
  });

  it("public endpoints have security disabled", async () => {
    for (const path of ["/api/health", "/api/search"]) {
      expect(spec.paths[path]?.["get"]?.security).toEqual([]);
      expect((await send(path)).status).toBe(200);
    }
  });

  it("has request body definitions for POST operations", () => {
    const bodies = operations.filter(({ method, operation }) => method === "POST" && operation.requestBody);
    expect(bodies.length).toBeGreaterThan(5);
    for (const { operation } of bodies)
      expect(Object.keys(operation.requestBody?.content ?? {})).toContain("application/json");
  });

  it("file is valid YAML", () => {
    expect(source.length).toBeGreaterThan(1000);
    expect(source).not.toContain("\t");
  });
});
