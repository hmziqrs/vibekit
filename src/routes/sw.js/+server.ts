import { installPushWorker } from "#lib/app/push-worker.ts";

export const prerender = true;

export function GET(): Response {
  return new Response(`(${installPushWorker.toString()})(self);\n`, {
    headers: { "content-type": "text/javascript; charset=utf-8" },
  });
}
