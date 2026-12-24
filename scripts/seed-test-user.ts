import { randomBytes, scryptSync } from "node:crypto";

import { openDatabase } from "#lib/server/db/client.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { sql } from "drizzle-orm";

const TEST_USERS = [
  {
    email: "admin@vibekit.local",
    name: "Test Admin",
    password: "Admin12345678",
    role: "admin" as const,
  },
  {
    email: "user@vibekit.local",
    name: "Test User",
    password: "User12345678",
    role: "user" as const,
  },
];

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });
  return `${salt}:${key.toString("hex")}`;
}

function runStatements(statements: string[]): void {
  const { db, close } = openDatabase(process.env["DATABASE_PATH"] ?? "data/vibekit.db");
  try {
    for (const statement of statements) db.run(sql.raw(statement));
  } finally {
    close();
  }
}

function main(): void {
  const mode = process.argv[2] ?? "seed";

  if (mode === "clean") {
    console.log("Removing test users...");
    const emails = TEST_USERS.map((u) => u.email);
    const cleanSql = emails.flatMap((email) => [
      `DELETE FROM account WHERE user_id IN (SELECT id FROM user WHERE email = '${email}');`,
      `DELETE FROM session WHERE user_id IN (SELECT id FROM user WHERE email = '${email}');`,
      `DELETE FROM item WHERE user_id IN (SELECT id FROM user WHERE email = '${email}');`,
      `DELETE FROM user WHERE email = '${email}';`,
    ]);
    runStatements(cleanSql);
    console.log("Test users removed.");
    return;
  }

  const now = "cast(unixepoch('subsecond') * 1000 as integer)";
  const sqlLines: string[] = [];

  for (const u of TEST_USERS) {
    console.log(`Hashing password for ${u.email}...`);
    const passwordHash = hashPassword(u.password);
    const userId = `(SELECT id FROM user WHERE email = '${u.email}')`;
    const accountId = uuid();

    sqlLines.push(
      `INSERT OR IGNORE INTO user (id, name, email, email_verified, created_at, updated_at, display_name, role, status) VALUES ('${uuid()}', '${u.name}', '${u.email}', 1, ${now}, ${now}, '${u.name}', '${u.role}', 'active');`,
      `INSERT OR IGNORE INTO account (id, account_id, issuer, provider_id, user_id, password, created_at, updated_at) VALUES ('${accountId}', ${userId}, 'local:credential', 'credential', ${userId}, '${passwordHash}', ${now}, ${now});`,
    );

    if (u.role === "admin") {
      sqlLines.push(
        `INSERT OR IGNORE INTO item (id, user_id, name, description, status, created_at, updated_at) VALUES ('${uuid()}', ${userId}, 'My First Item', 'A test item created by the seed script', 'active', ${now}, ${now});`,
        `INSERT OR IGNORE INTO item (id, user_id, name, description, status, created_at, updated_at) VALUES ('${uuid()}', ${userId}, 'Another Item', 'Second test item for the rendering test suite', 'active', ${now}, ${now});`,
      );
    }
  }

  console.log("Seeding test users...");
  runStatements(sqlLines);

  for (const u of TEST_USERS) {
    console.log(`${u.role}: ${u.email} / ${u.password}`);
  }
}

main();
