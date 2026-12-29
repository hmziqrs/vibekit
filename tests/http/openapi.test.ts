import { createKey, deps, loadModules, send } from "#root/tests/http/gateway-harness.ts";
import { admin, call, createPost, type Admin } from "#root/tests/http/blog-client.ts";
import { beforeAll, describe, expect, it } from "bun:test";

import { createApi } from "#src/api.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { routeSecurityOf } from "#lib/server/http/define-route.server.ts";
import type { ApiRouteModule } from "#lib/server/http/route-modules.server.ts";

interface Schema {
  $ref?: string;
  type?: string | string[];
  oneOf?: Schema[];
  format?: string;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  items?: Schema;
}

interface Operation {
  security?: Record<string, unknown>[];
  responses: Record<string, { content?: { "application/json": { schema: Schema } } }>;
}

interface Spec {
  security: Record<string, unknown>[];
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}

const source = await Bun.file(Bun.fileURLToPath(import.meta.resolve("#root/static/openapi.yaml"))).text();
const spec = Bun.YAML.parse(source) as Spec;
const gets = Object.keys(spec.paths).filter((path) => spec.paths[path]?.["get"]);
const targets: Record<string, string> = {};

function resolved(schema: Schema): Schema {
  if (!schema.$ref) return schema;
  const target = spec.components.schemas[schema.$ref.replace("#/components/schemas/", "")];
  if (!target) throw new Error(`Unknown schema ${schema.$ref}`);
  return target;
}

function typeOf(value: unknown): string {
  if (Array.isArray(value)) return "array";
  if (value === null) return "null";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
}

function typesOf({ oneOf, type }: Schema): string[] {
  return oneOf ? oneOf.flatMap((option) => typesOf(resolved(option))) : [type ?? []].flat();
}

function fits(types: string[], value: unknown): boolean {
  const actual = typeOf(value);
  return types.includes(actual) || (actual === "integer" && types.includes("number"));
}

function objectMismatches(schema: Schema, value: object, at: string): string[] {
  const { properties } = schema;
  if (!properties) return [];
  const entries = new Map<string, unknown>(Object.entries(value));
  const extra = [...entries.keys()].filter((key) => !Object.hasOwn(properties, key));
  return [
    ...extra.map((key) => `${at}.${key} is not documented`),
    ...Object.entries(properties).flatMap(([key, child]) =>
      entries.has(key) ? mismatches(child, entries.get(key), `${at}.${key}`) : [`${at}.${key} is missing`],
    ),
  ];
}

function arrayMismatches(schema: Schema, value: unknown[], at: string): string[] {
  if (value.length === 0) return [`${at} is empty, so its items are unchecked`];
  if (!schema.items) return [`${at} documents no items`];
  return mismatches(schema.items, value[0], `${at}[0]`);
}

function scalarMismatches({ enum: allowed, format }: Schema, value: unknown, at: string): string[] {
  if (allowed && !allowed.includes(value)) return [`${at} is ${String(value)}, outside the enum`];
  if (format === "date-time" && Number.isNaN(Date.parse(String(value)))) return [`${at} is not a date-time`];
  return [];
}

function mismatches(declared: Schema, value: unknown, at: string): string[] {
  const schema = resolved(declared.oneOf?.[0] ?? declared);
  const types = typesOf(resolved(declared));
  if (!fits(types, value)) return [`${at} is ${typeOf(value)}, documented as ${types.join(" or ")}`];
  if (value === null) return [];
  if (Array.isArray(value)) return arrayMismatches(schema, value, at);
  if (typeof value === "object") return objectMismatches(schema, value, at);
  return scalarMismatches(schema, value, at);
}

async function created(who: Admin, path: string, body: unknown): Promise<string> {
  const response = await call(who, "POST", path, body);
  const answer = (await response.json()) as { id?: string; item?: { id: string } };
  const id = answer.item?.id ?? answer.id;
  if (!id) throw new Error(`POST ${path} answered ${response.status}`);
  return id;
}

async function seedItemsAndKeys(who: Admin): Promise<void> {
  const item = await created(who, "/api/items", { name: "Harbour lamp", description: "Brass" });
  const key = createKey(who.id, ["read:items"]);
  await send("/api/items", { headers: { authorization: key.authorization } });
  targets["/api/items"] = "/api/items";
  targets["/api/items/{id}"] = `/api/items/${item}`;
  targets["/api/api-keys"] = "/api/api-keys";
  targets["/api/api-keys/{id}/usage"] = `/api/api-keys/${key.id}/usage`;
}

async function seedWebhooks(who: Admin): Promise<void> {
  const endpoint = await created(who, "/api/webhooks", { url: "https://hooks.example.com/in", events: ["*"] });
  deps.db
    .insert(tables.webhookDelivery)
    .values({ endpointId: endpoint, eventType: "webhook.test", payload: {}, status: "success", statusCode: 200 })
    .run();
  targets["/api/webhooks"] = "/api/webhooks";
  targets["/api/webhooks/{id}/deliveries"] = `/api/webhooks/${endpoint}/deliveries`;
  targets["/api/admin/webhooks/deliveries"] = "/api/admin/webhooks/deliveries";
}

async function seedOrganization(who: Admin): Promise<void> {
  const org = await created(who, "/api/orgs", { name: `Harbour ${Bun.randomUUIDv7()}` });
  const team = await created(who, `/api/orgs/${org}/teams`, { name: "Core" });
  targets["/api/orgs"] = "/api/orgs";
  targets["/api/orgs/{orgId}"] = `/api/orgs/${org}`;
  targets["/api/orgs/{orgId}/members"] = `/api/orgs/${org}/members`;
  targets["/api/orgs/{orgId}/teams"] = `/api/orgs/${org}/teams`;
  targets["/api/orgs/{orgId}/teams/{teamId}"] = `/api/orgs/${org}/teams/${team}`;
}

async function seedContent(who: Admin): Promise<void> {
  await createPost(who, { status: "published", contentBody: "Harbour lights at night" });
  targets["/api/blog"] = "/api/blog";
  targets["/api/blog/search"] = "/api/blog/search?q=harbour";
  targets["/api/search"] = "/api/search?q=harbour";
}

async function seedAccount(who: Admin): Promise<void> {
  deps.db.insert(tables.notification).values({ userId: who.id, title: "Tide is in" }).run();
  await call(who, "POST", "/api/billing/checkout", { planId: "plan_starter", successUrl: "/ok", cancelUrl: "/no" });
  targets["/api/notifications"] = "/api/notifications";
  targets["/api/notifications/unread-count"] = "/api/notifications/unread-count";
  targets["/api/billing/plans"] = "/api/billing/plans";
  targets["/api/billing/subscription"] = "/api/billing/subscription";
  targets["/api/admin/users"] = "/api/admin/users";
  targets["/api/health"] = "/api/health";
}

const who = admin();

beforeAll(async () => {
  for (const seed of [seedItemsAndKeys, seedWebhooks, seedOrganization, seedContent, seedAccount]) await seed(who);
});

describe("openAPI spec against the server", () => {
  it("has a request for every documented GET", () => {
    expect(Object.keys(targets).toSorted()).toEqual(gets.toSorted());
  });

  it.each(gets)("GET %s answers a documented status with exactly the documented shape", async (path) => {
    const response = await call(who, "GET", targets[path] ?? path);
    expect(response.status).toBe(200);
    const documented = spec.paths[path]?.["get"]?.responses[String(response.status)];
    const schema = documented?.content?.["application/json"].schema ?? {};
    expect(mismatches(schema, await response.json(), "body")).toEqual([]);
  });

  it("documents the security that each route enforces", async () => {
    const api = createApi(deps, await loadModules<ApiRouteModule>("src/lib/domains/*/*routes.server.ts"));
    const access = new Map(
      api.routeList.map((route) => [`${route.method} ${route.path}`, routeSecurityOf(route)?.access]),
    );
    const schemes: Record<string, string[]> = {
      public: [],
      session: ["cookieAuth"],
      admin: ["cookieAuth"],
      "session-or-key": ["cookieAuth", "bearerAuth"],
    };
    const wrong = Object.entries(spec.paths).flatMap(([path, item]) =>
      Object.entries(item).flatMap(([method, operation]) => {
        const route = `${method.toUpperCase()} ${path.replaceAll(/\{(\w+)\}/g, ":$1")}`;
        const listed = (operation.security ?? spec.security).flatMap((entry) => Object.keys(entry));
        const enforced = schemes[access.get(route) ?? ""];
        return Bun.deepEquals(listed, enforced) ? [] : [`${route} lists [${listed.join(", ")}]`];
      }),
    );
    expect(wrong).toEqual([]);
  });
});
