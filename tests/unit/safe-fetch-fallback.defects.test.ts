import { describe, expect, it, mock } from "bun:test";
import { EventEmitter } from "node:events";
import type { LookupFunction } from "node:net";

const tried: string[] = [];
const unreachable = new Set<string>();

type Answer = (message: EventEmitter & { headers: object; statusCode: number }) => void;

function request(_url: URL, options: { lookup: LookupFunction }, answer: Answer) {
  const outgoing = Object.assign(new EventEmitter(), {
    end: () => {
      options.lookup("", {}, (_error, address) => {
        const host = typeof address === "string" ? address : "";
        tried.push(host);
        queueMicrotask(() => {
          if (unreachable.has(host)) {
            outgoing.emit("error", Object.assign(new Error("unreachable"), { code: "ENETUNREACH" }));
            return;
          }
          const message = Object.assign(new EventEmitter(), { headers: {}, statusCode: 200 });
          answer(message);
          message.emit("data", Buffer.from(host));
          message.emit("end");
        });
      });
    },
  });
  return outgoing;
}

await mock.module("node:http", () => ({ default: { request } }));
await mock.module("node:https", () => ({ default: { request } }));

const { safeFetch } = await import("#lib/server/http/safe-fetch.server.ts");

const fetchFrom = (addresses: string[]) =>
  safeFetch("https://preview.example.test/", { resolve: () => Promise.resolve(addresses) });

describe("a host with several addresses", () => {
  it("is fetched from the next address when the first cannot be reached", async () => {
    tried.length = 0;
    unreachable.add("2001:4860::1");

    const response = await fetchFrom(["2001:4860::1", "203.0.113.9"]);

    expect(await response.text()).toBe("203.0.113.9");
    expect(tried).toEqual(["2001:4860::1", "203.0.113.9"]);
  });

  it("is never tried when any of its addresses is private", async () => {
    tried.length = 0;

    await expect(fetchFrom(["203.0.113.9", "127.0.0.1"])).rejects.toThrow("public address");
    expect(tried).toEqual([]);
  });
});
