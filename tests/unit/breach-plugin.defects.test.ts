import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

import { createAuth } from "#lib/domains/auth/instance.server.ts";
import { user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const ORIGIN = "http://localhost:4173";
const PASSWORD = "Tr0ub4dour-and-three-horses";
const sent = () => Promise.resolve({ ok: true as const, delivered: [] });

const digest = new Bun.CryptoHasher("sha1").update(PASSWORD).digest("hex").toUpperCase();
const listed = () => new Response(`${digest.slice(5)}:5000\r\n`);

interface Lookup {
  url: string;
  init: RequestInit | undefined;
}

function breachService(answer: (init: RequestInit | undefined) => Promise<Response>): Lookup[] {
  const lookups: Lookup[] = [];
  spyOn(globalThis, "fetch").mockImplementation(((input: string | URL | Request, init?: RequestInit) => {
    lookups.push({ url: new Request(input).url, init });
    return answer(init);
  }) as typeof fetch);
  return lookups;
}

function setUp() {
  const db = createTestDb();
  const auth = createAuth({
    db,
    secret: "test-secret-that-is-long-enough-for-better-auth",
    baseURL: ORIGIN,
    email: { sendPasswordReset: sent, sendEmailVerification: sent, sendSecurityAlert: sent },
    passwordBreachCheck: true,
  });
  const post = (path: string, body: object) =>
    auth.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", origin: ORIGIN },
      }),
    );
  const signUp = () => post("/sign-up/email", { name: "Ada", email: "ada@example.com", password: PASSWORD });
  return { db, post, signUp };
}

afterEach(() => {
  mock.restore();
});

const codeOf = async (response: Response) => ((await response.json()) as { code?: string }).code;

describe("breached passwords", () => {
  it("refuses a listed password at sign-up and sends only the first five hash characters", async () => {
    const lookups = breachService(() => Promise.resolve(listed()));
    const { db, signUp } = setUp();

    const response = await signUp();

    expect([response.status, await codeOf(response)]).toEqual([400, "PASSWORD_BREACHED"]);
    expect(db.select().from(user).all()).toEqual([]);
    expect(lookups.map((lookup) => lookup.url)).toEqual([`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`]);
    expect(lookups[0]?.init?.body).toBeUndefined();
    const headers = JSON.stringify([...new Headers(lookups[0]?.init?.headers)]);
    expect(headers.toUpperCase()).not.toContain(digest.slice(5));
    expect(headers).not.toContain(PASSWORD);
  });

  it.each([
    ["/change-password", { currentPassword: "x", newPassword: PASSWORD }],
    ["/reset-password", { token: "x", newPassword: PASSWORD }],
  ])("refuses a listed password at %s", async (path, body) => {
    breachService(() => Promise.resolve(listed()));

    const response = await setUp().post(path, body);

    expect([response.status, await codeOf(response)]).toEqual([400, "PASSWORD_BREACHED"]);
  });

  it.each([
    ["cannot be reached", () => Promise.reject(new TypeError("Unable to connect"))],
    ["answers with an error", () => Promise.resolve(new Response("busy", { status: 503 }))],
  ])("lets the user continue when the service %s", async (_case, answer) => {
    breachService(answer);
    const { db, signUp } = setUp();

    expect((await signUp()).status).toBe(200);
    expect(db.select().from(user).all()).toHaveLength(1);
  });

  it("lets the user continue when the service never answers", async () => {
    breachService(
      (init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "TimeoutError")));
        }),
    );

    const response = await Promise.race([setUp().signUp(), Bun.sleep(8000).then(() => undefined)]);

    expect(response?.status).toBe(200);
  }, 15_000);
});
