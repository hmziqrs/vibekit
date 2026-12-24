import { afterAll, describe, expect, it } from "bun:test";

import { exportAccount } from "#lib/domains/users/export.server.ts";
import { account, auditLog, item, passkey, session, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;
const userId = "exporter";

db.insert(user).values({ id: userId, name: "E", email: "e@example.test" }).run();
db.insert(account)
  .values({
    id: "account",
    userId,
    accountId: "external",
    providerId: "github",
    issuer: "github",
    accessToken: "secret-access",
    refreshToken: "secret-refresh",
    password: "secret-password-hash",
  })
  .run();
db.insert(session)
  .values({ id: "session", userId, token: "secret-session-token", expiresAt: new Date(Date.now() + 1000) })
  .run();
db.insert(passkey)
  .values({
    id: "passkey",
    userId,
    credentialID: "secret-credential",
    publicKey: "secret-public-key",
    counter: 0,
    deviceType: "singleDevice",
    backedUp: false,
  })
  .run();
db.insert(item)
  .values([
    { userId, name: "kept item" },
    { userId, name: "deleted item", deletedAt: new Date() },
  ])
  .run();
for (let index = 0; index < 501; index++) {
  db.insert(auditLog)
    .values({ userId, action: "item.create", entityType: "item", entityId: String(index) })
    .run();
}

const data = await exportAccount(db, userId);
const text = JSON.stringify(data);

describe("account export", () => {
  it("has every section and a semver-like version", () => {
    for (const key of [
      "user",
      "accounts",
      "sessions",
      "passkeys",
      "items",
      "auditLog",
      "securityEvents",
      "exportedAt",
    ]) {
      expect(data).toHaveProperty(key);
    }
    expect(data.version).toMatch(/^\d+\.\d+$/);
  });

  it("omits passwords, provider tokens, session tokens and passkey secrets", () => {
    expect(data.accounts).toHaveLength(1);
    expect(data.sessions).toHaveLength(1);
    expect(data.passkeys).toHaveLength(1);
    expect(text).not.toContain("secret-");
  });

  it("leaves out soft-deleted items", () => {
    expect(data.items.map((row) => row.name)).toEqual(["kept item"]);
  });

  it("exports the whole audit log, past 500 entries", () => {
    expect(data.auditLog).toHaveLength(501);
  });
});
