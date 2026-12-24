import { afterAll, describe, expect, it, spyOn } from "bun:test";
import webpush from "web-push";

import { createDeps } from "#lib/server/deps.server.ts";
import { EnvError, readEnv } from "#lib/server/env.server.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

const SECRET = "a-test-secret-that-is-long-enough-000";
const production = {
  NODE_ENV: "production",
  ORIGIN: "https://vibekit.link",
  BETTER_AUTH_SECRET: SECRET,
  VISITOR_HASH_KEY: SECRET,
  SMTP_URL: "smtps://user:pass@mail.example.test",
  EMAIL_FROM: "noreply@vibekit.link",
};
const directory = tempDirectory();
afterAll(directory.remove);

describe("readEnv", () => {
  it("fills development defaults and treats empty values as unset", () => {
    const env = readEnv({ BETTER_AUTH_SECRET: "short", ORIGIN: "", SMTP_URL: "" });
    expect(env.origin).toBe("http://localhost:5173");
    expect(env.visitorHashKey).toBe("vibekit-dev-visitor-hash-key");
    expect(env.emailFrom).toBe("noreply@localhost");
    expect(env.smtpUrl).toBeUndefined();
    expect(env.trustedProxies).toBe("127.0.0.1,::1");
    expect(env.databasePath).toBe("data/vibekit.db");
    expect(env.bodyLimitBytes).toBe(54_525_952);
    expect(env.shutdownTimeoutSeconds).toBe(25);
    expect([env.s3, env.vapid]).toEqual([undefined, undefined]);
  });

  it("requires the auth secret", () => {
    expect(() => readEnv({})).toThrow(EnvError);
  });

  it("accepts a complete production environment", () => {
    expect(readEnv(production).production).toBe(true);
  });

  it.each(["ORIGIN", "BETTER_AUTH_SECRET", "VISITOR_HASH_KEY", "SMTP_URL", "EMAIL_FROM"])(
    "refuses production without %s",
    (name) => {
      expect(() => readEnv({ ...production, [name]: "" })).toThrow(EnvError);
    },
  );

  it("refuses short and example secrets in production", () => {
    expect(() => readEnv({ ...production, BETTER_AUTH_SECRET: "short" })).toThrow(EnvError);
    expect(() => readEnv({ ...production, VISITOR_HASH_KEY: "short" })).toThrow(EnvError);
    expect(() => readEnv({ ...production, BETTER_AUTH_SECRET: "dev-secret-change-me-in-production-abc123" })).toThrow(
      EnvError,
    );
  });

  it("parses sizes", () => {
    const size = (value: string) => readEnv({ BETTER_AUTH_SECRET: SECRET, BODY_SIZE_LIMIT: value }).bodyLimitBytes;
    expect([size("10"), size("1k"), size("1.5M"), size("1G")]).toEqual([10, 1024, 1_572_864, 1024 ** 3]);
    expect(() => size("ten")).toThrow(EnvError);
    expect(() => size("-1M")).toThrow(EnvError);
  });

  it.each(["0", "26", "1.5", "soon"])("refuses SHUTDOWN_TIMEOUT %s", (value) => {
    expect(() => readEnv({ BETTER_AUTH_SECRET: SECRET, SHUTDOWN_TIMEOUT: value })).toThrow(EnvError);
  });

  it("turns integrations on only with their keys", () => {
    const env = readEnv({
      BETTER_AUTH_SECRET: SECRET,
      S3_ENDPOINT: "https://s3.example.test",
      VAPID_PUBLIC_KEY: "public",
      VAPID_PRIVATE_KEY: "private",
    });
    expect(env.s3?.bucket).toBe("vibekit-media");
    expect(env.vapid).toBeUndefined();
  });
});

describe("createDeps", () => {
  it("configures web push once and memoizes", () => {
    const configure = spyOn(webpush, "setVapidDetails").mockImplementation(() => {});
    Object.assign(process.env, {
      BETTER_AUTH_SECRET: SECRET,
      DATABASE_PATH: directory.path("deps.db"),
      UPLOAD_DIR: directory.path("uploads"),
      VAPID_PUBLIC_KEY: "public",
      VAPID_PRIVATE_KEY: "private",
      VAPID_SUBJECT: "mailto:ops@example.test",
    });
    const deps = createDeps();
    expect(createDeps()).toBe(deps);
    expect(Object.keys(deps).toSorted()).toEqual(["db", "email", "env", "search", "storage"]);
    expect(configure).toHaveBeenCalledExactlyOnceWith("mailto:ops@example.test", "public", "private");
    configure.mockRestore();
  });
});
