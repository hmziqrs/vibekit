import { ApiError } from "#lib/server/http/errors.server.ts";

const exceeded = new WeakSet<Request>();

export function exceededBodyLimit(request: Request): boolean {
  return exceeded.has(request);
}

export function limitBody(request: Request, limit: number): Request {
  if (!request.body) return request;
  const source = request.body.getReader();
  let received = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const { done, value } = await source.read();
        if (done) return controller.close();
        received += value.byteLength;
        if (received <= limit) return controller.enqueue(value);
        exceeded.add(limited);
        void source.cancel().catch(() => {});
        return controller.error(new ApiError(413, "payload_too_large", "Payload too large"));
      },
      cancel: (reason) => source.cancel(reason),
    },
    { highWaterMark: 0 },
  );
  const { method, headers, signal } = request;
  const init: RequestInit & { duplex: "half" } = { method, headers, signal, body, duplex: "half" };
  const limited: Request = new Request(request.url, init);
  return limited;
}
