import { ORIGIN, send } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

interface Manifest {
  actions: { description: string; method: string; name: string; path: string }[];
  auth: { description: string; headerName: string; headerValueFormat: string; scopes: string[]; type: string };
  baseUrl: string;
  name: string;
  triggers: { description: string; event: string; name: string; payloadExample: object }[];
  version: string;
  webhookSetup: { createEndpoint: string; signatureHeader: string };
}

const response = await send("/api/automation/manifest");
const manifest = (await response.clone().json()) as Manifest;

describe("automation manifest endpoint", () => {
  it("manifest endpoint returns valid structure", () => {
    expect(response.status).toBe(200);
    expect(manifest.name).toBe("Vibekit");
    expect(manifest.version).toBe("1.0.0");
    expect(manifest.baseUrl).toBe(`${ORIGIN}/api`);
    expect(manifest.triggers.length).toBeGreaterThan(10);
    expect(manifest.actions.length).toBeGreaterThan(3);
    expect(manifest.auth.type).toBe("bearer");
    expect(manifest.webhookSetup.createEndpoint).toBeTruthy();
    expect(manifest.webhookSetup.signatureHeader).toBe("X-Webhook-Signature");
  });

  it("triggers include expected events", () => {
    const events = manifest.triggers.map((trigger) => trigger.event);
    for (const event of ["blog.create", "blog.publish", "item.create", "comment.create", "webhook.test"]) {
      expect(events).toContain(event);
    }
  });

  it("actions include expected operations", () => {
    const names = manifest.actions.map((action) => action.name);
    for (const name of ["List Items", "Create Item", "Search Blog"]) expect(names).toContain(name);
  });

  it("each trigger has required fields", () => {
    for (const trigger of manifest.triggers) {
      expect(trigger.name).toBeTruthy();
      expect(trigger.event).toBeTruthy();
      expect(trigger.description).toBeTruthy();
      expect(trigger.payloadExample).toBeDefined();
    }
  });

  it("each action has required fields", () => {
    for (const action of manifest.actions) {
      expect(action.name).toBeTruthy();
      expect(action.path).toBeTruthy();
      expect(action.method).toBeTruthy();
      expect(action.description).toBeTruthy();
    }
  });

  it("auth section has required fields", () => {
    expect(manifest.auth.type).toBe("bearer");
    expect(manifest.auth.headerName).toBe("Authorization");
    expect(manifest.auth.scopes.length).toBeGreaterThan(5);
    expect(manifest.auth.headerValueFormat).toContain("Bearer");
  });
});
