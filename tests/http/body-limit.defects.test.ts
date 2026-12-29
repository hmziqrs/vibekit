import { createUser, deps, errorOf, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { ACTION_PATHS, adminHeaders, call, ENDPOINT_PATHS } from "#root/tests/http/kit-routes.ts";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { DEFAULT_BODY_LIMIT_BYTES, UPLOAD_BODY_LIMIT_BYTES } from "#lib/server/http/route-meta.server.ts";
import { createUploadSession } from "#lib/domains/media/upload-session.server.ts";

const CHUNK = 65_536;
const OVER = DEFAULT_BODY_LIMIT_BYTES + CHUNK;
const READ_AHEAD = CHUNK * 3;

interface Stream {
  body: ReadableStream<Uint8Array>;
  sent: () => number;
}

function stream(total: number, prefix = "", fill = "a"): Stream {
  const filler = new TextEncoder().encode(fill.repeat(CHUNK));
  let sent = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (sent >= total) {
          controller.close();
          return;
        }
        const chunk = sent === 0 && prefix ? new TextEncoder().encode(prefix) : filler;
        const next = chunk.subarray(0, total - sent);
        sent += next.byteLength;
        controller.enqueue(next);
      },
    },
    { highWaterMark: 0 },
  );
  return { body, sent: () => sent };
}

const TYPES: [string, string][] = [
  ["application/json", '{"text":"'],
  ["application/x-www-form-urlencoded", "text="],
  ["text/plain", ""],
  ["application/octet-stream", ""],
  ["multipart/form-data; boundary=x", '--x\r\ncontent-disposition: form-data; name="text"\r\n\r\n'],
  ["", '{"text":"'],
];

function headersFor(type: string, extra: Record<string, string> = {}): Record<string, string> {
  return { origin: ORIGIN, ...(type ? { "content-type": type } : {}), ...extra };
}

async function chunkPath(userId: string): Promise<string> {
  const size = 2 * 1024 * 1024;
  const input = { chunkSize: size, fileName: "a.pdf", fileSize: size, fileType: "application/pdf", userId };
  const { id } = await createUploadSession(deps.db, input);
  return `/api/uploads/session/${id}/chunk?index=0`;
}

async function expectTooLarge(response: Response) {
  expect(response.status).toBe(413);
  expect((await errorOf(response)).code).toBe("payload_too_large");
}

describe("body limit on the bytes read", () => {
  const stripe = { key: deps.env.STRIPE_SECRET_KEY, secret: deps.env.stripeWebhookSecret };
  beforeAll(() => {
    deps.env.STRIPE_SECRET_KEY = "sk_test_body_limit";
    deps.env.stripeWebhookSecret = "whsec_body_limit";
  });
  afterAll(() => {
    deps.env.STRIPE_SECRET_KEY = stripe.key;
    deps.env.stripeWebhookSecret = stripe.secret;
  });

  for (const [type, prefix] of TYPES) {
    it(`refuses a chunked ${type || "untyped"} body over the route limit`, async () => {
      const { body } = stream(OVER, prefix);
      await expectTooLarge(await send("/api/_test/public", { method: "POST", body, headers: headersFor(type) }));
    });
  }

  it("refuses a body longer than its Content-Length claims", async () => {
    const { body } = stream(OVER, '{"text":"');
    const headers = headersFor("application/json", { "content-length": "12" });
    await expectTooLarge(await send("/api/_test/public", { method: "POST", body, headers }));
  });

  it("stops reading once the limit is passed", async () => {
    const { body, sent } = stream(40 * 1024 * 1024, '{"text":"');
    await send("/api/_test/public", { method: "POST", body, headers: headersFor("application/json") });
    expect(sent()).toBeLessThanOrEqual(DEFAULT_BODY_LIMIT_BYTES + READ_AHEAD);
  });

  it("accepts a chunked multipart body under the limit", async () => {
    const form = new FormData();
    form.set("text", "a".repeat(100));
    const encoded = new Response(form);
    const headers = headersFor(encoded.headers.get("content-type") ?? "");
    const response = await send("/api/_test/public", { method: "POST", body: encoded.body, headers });
    expect(response.status).toBe(200);
  });

  for (const path of ["/api/auth/sign-in/email", "/api/auth/sign-up/email"]) {
    for (const type of ["application/json", "application/x-www-form-urlencoded"]) {
      it(`refuses a chunked ${type} body on ${path}`, async () => {
        const { body, sent } = stream(40 * 1024 * 1024, type.endsWith("json") ? '{"email":"' : "email=");
        await expectTooLarge(await send(path, { method: "POST", body, headers: headersFor(type) }));
        expect(sent()).toBeLessThanOrEqual(DEFAULT_BODY_LIMIT_BYTES + READ_AHEAD);
      });
    }
  }

  for (const route of ENDPOINT_PATHS.filter(({ path }) => !path.endsWith("/complete"))) {
    it(`refuses a chunked body over the limit of ${route.path}`, async () => {
      const chunkRoute = route.path.endsWith("/chunk");
      const upload = chunkRoute || /upload(-avatar)?$/.test(route.path);
      const limit = upload ? UPLOAD_BODY_LIMIT_BYTES : DEFAULT_BODY_LIMIT_BYTES;
      const multipart = upload && !chunkRoute;
      const type = chunkRoute
        ? "application/octet-stream"
        : multipart
          ? "multipart/form-data; boundary=x"
          : "application/json";
      const prefix = multipart ? '--x\r\ncontent-disposition: form-data; name="file"; filename="a"\r\n\r\n' : '{"a":"';
      const { body, sent } = stream(limit + CHUNK * 16, prefix);
      const owner = createUser({ role: "admin", twoFactorEnabled: true });
      const headers = headersFor(type, { cookie: sessionCookie(owner), "stripe-signature": "t=1,v1=x" });
      const path = chunkRoute ? await chunkPath(owner) : route.concrete;
      const { response } = await call(path, { method: "POST", body, headers });
      await expectTooLarge(response);
      expect(sent()).toBeLessThanOrEqual(limit + READ_AHEAD);
    }, 30_000);
  }

  for (const { path } of ACTION_PATHS) {
    it(`refuses a chunked form body on the ${path} action`, async () => {
      const { body, sent } = stream(40 * 1024 * 1024, "email=");
      const headers = headersFor("application/x-www-form-urlencoded");
      const { response } = await call(path, { method: "POST", body, headers }, { peer: "192.0.2.77" });
      await expectTooLarge(response);
      expect(sent()).toBeLessThanOrEqual(DEFAULT_BODY_LIMIT_BYTES + READ_AHEAD);
    });
  }

  it("hands an upload to the handler before the client has finished sending it", async () => {
    let release = () => {};
    const received = new Promise<void>((done) => {
      release = done;
    });
    let part = 0;
    const body = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          if (part === 1) await received;
          if (part === 2) {
            controller.close();
            return;
          }
          part += 1;
          controller.enqueue(new Uint8Array(CHUNK));
        },
      },
      { highWaterMark: 0 },
    );
    const resolve = async ({ request }: { request: Request }) => {
      let total = 0;
      for await (const chunk of request.body ?? []) {
        total += chunk.byteLength;
        release();
      }
      return Response.json({ total });
    };
    const headers = { ...adminHeaders(), "content-type": "application/octet-stream" };
    const response = await send(
      "/api/uploads/session/missing/chunk",
      { method: "POST", body, headers },
      { routeId: "/api/uploads/session/[id]/chunk", resolve },
    );
    expect(await response.json()).toEqual({ total: CHUNK * 2 });
  });

  it("does not read the body of a refused request", async () => {
    const { body, sent } = stream(OVER);
    const headers = headersFor("application/json", {
      cookie: sessionCookie(createUser()),
      origin: "https://evil.example",
    });
    expect((await send("/api/_test/session", { method: "POST", body, headers })).status).toBe(403);
    expect(sent()).toBeLessThanOrEqual(READ_AHEAD);
  });
});
