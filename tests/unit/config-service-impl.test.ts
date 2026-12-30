import { beforeEach, describe, expect, it } from "bun:test";

import { getConfigHistory, getConfigValue, resolveConfig, setConfigValue } from "#lib/domains/config/values.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { configVersion, systemConfig } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

let db: Db;
let remove: () => void;

beforeEach(() => {
  remove?.();
  ({ db, remove } = temporaryDatabase());
  db.delete(configVersion).run();
  db.delete(systemConfig).run();
});

const seed = (key: string, value: string) => db.insert(systemConfig).values({ id: key, key, value }).run();
const stored = () => db.select().from(systemConfig).all();
const versions = () => db.select().from(configVersion).all();

describe("config-service impl", () => {
  describe("getConfigValue", () => {
    it("returns config when found", async () => {
      seed("app.name", "Vibekit");
      expect(await getConfigValue(db, "app.name")).toMatchObject({ key: "app.name", value: "Vibekit" });
    });

    it("returns null when not found", async () => {
      expect(await getConfigValue(db, "missing.key")).toBeNull();
    });

    it("prefers the environment-specific key", async () => {
      seed("app.name", "Vibekit");
      seed("app.name:staging", "Staging");
      expect(await getConfigValue(db, "app.name", "staging")).toMatchObject({ value: "Staging" });
      expect(await getConfigValue(db, "app.name")).toMatchObject({ value: "Vibekit" });
    });

    it("falls back to base key when env-specific not found", async () => {
      seed("app.name", "Vibekit");
      expect(await getConfigValue(db, "app.name", "production")).toMatchObject({ key: "app.name" });
    });
  });

  describe("setConfigValue", () => {
    it("inserts new config when not existing", async () => {
      expect(await setConfigValue(db, { key: "app.theme", value: "dark" })).toEqual({
        key: "app.theme",
        value: "dark",
      });
      expect(stored()).toMatchObject([{ key: "app.theme", value: "dark" }]);
      expect(versions()).toMatchObject([{ configKey: "app.theme", oldValue: null, newValue: "dark" }]);
    });

    it("updates existing config", async () => {
      seed("app.theme", "light");
      await setConfigValue(db, { key: "app.theme", value: "dark" });
      expect(stored()).toMatchObject([{ key: "app.theme", value: "dark" }]);
      expect(versions()).toMatchObject([{ oldValue: "light", newValue: "dark" }]);
    });

    it("uses environment-prefixed key", async () => {
      const result = await setConfigValue(db, { environment: "staging", key: "app.debug", value: "true" });
      expect(result.key).toBe("app.debug:staging");
      expect(stored()).toMatchObject([{ key: "app.debug:staging", environment: "staging" }]);
    });
  });

  describe("getConfigHistory", () => {
    it("returns history entries", async () => {
      await setConfigValue(db, { key: "app.theme", value: "light" });
      await setConfigValue(db, { key: "app.theme", value: "dark" });
      expect(await getConfigHistory(db)).toHaveLength(2);
    });

    it("filters by key when provided", async () => {
      await setConfigValue(db, { key: "app.theme", value: "dark" });
      await setConfigValue(db, { key: "app.name", value: "Vibekit" });
      expect(await getConfigHistory(db, "app.theme")).toMatchObject([{ newValue: "dark" }]);
    });
  });

  describe("resolveConfig", () => {
    it("resolves multiple keys", async () => {
      seed("app.name", "Vibekit");
      seed("app.theme", "dark");
      expect(await resolveConfig(db, ["app.name", "app.theme"])).toEqual({
        "app.name": "Vibekit",
        "app.theme": "dark",
      });
    });

    it("skips missing keys", async () => {
      seed("app.name", "Vibekit");
      expect(await resolveConfig(db, ["app.name", "missing.key"])).toEqual({ "app.name": "Vibekit" });
    });

    it("returns empty object for empty keys", async () => {
      expect(await resolveConfig(db, [])).toEqual({});
    });
  });
});
