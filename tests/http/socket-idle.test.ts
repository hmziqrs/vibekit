import { handleRequest, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { afterAll, describe, expect, it } from "bun:test";

describe("12 second requests on a real socket", () => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 60,
    fetch: (request) => {
      const { pathname } = new URL(request.url);
      return handleRequest(new Request(`${ORIGIN}${pathname}`, { method: request.method }));
    },
  });
  afterAll(() => server.stop(true));

  it("answers each with 200 or 504 and never drops the socket", async () => {
    const url = `http://127.0.0.1:${server.port}/api/_test/slow`;
    const [read, write] = await Promise.all([fetch(url), fetch(url, { method: "POST" })]);
    expect(read.status).toBe(504);
    expect(((await read.json()) as { error: { code: string } }).error.code).toBe("timeout");
    expect(write.status).toBe(200);
  }, 30_000);
});
