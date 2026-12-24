import { createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";

export function admin() {
  const id = createUser({ role: "admin", twoFactorEnabled: true });
  return { id, cookie: sessionCookie(id) };
}

export type Admin = ReturnType<typeof admin>;

export function call(who: Pick<Admin, "cookie">, method: string, path: string, body?: unknown) {
  const text = body === undefined ? undefined : JSON.stringify(body);
  return send(path, {
    method,
    headers: {
      cookie: who.cookie,
      origin: ORIGIN,
      "content-type": "application/json",
      "content-length": String(text === undefined ? 0 : Buffer.byteLength(text)),
    },
    ...(text === undefined ? {} : { body: text }),
  });
}

export async function createPost(who: Admin, fields: Record<string, unknown> = {}) {
  const slug = `post-${Bun.randomUUIDv7()}`;
  const response = await call(who, "POST", "/api/blog", { title: "Harbour lights", slug, ...fields });
  const { id } = (await response.json()) as { id: string };
  return { id, slug: (fields["slug"] as string | undefined) ?? slug };
}
