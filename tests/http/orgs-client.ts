import { createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";

export function person() {
  const id = createUser();
  return { id, email: `${id}@example.com`, cookie: sessionCookie(id) };
}

export type Person = ReturnType<typeof person>;

export function call(who: Pick<Person, "cookie">, method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: {
      cookie: who.cookie,
      origin: ORIGIN,
      "content-type": "application/json",
      "content-length": String(body === undefined ? 0 : Buffer.byteLength(JSON.stringify(body))),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export async function createOrg(owner: Person, name = Bun.randomUUIDv7()) {
  const response = await call(owner, "POST", "/api/orgs", { name });
  return (await response.json()) as { id: string; name: string; slug: string };
}

export async function invite(owner: Person, orgId: string, email: string, role = "member") {
  const response = await call(owner, "POST", `/api/orgs/${orgId}/members/invite`, { email, role });
  const body = (await response.json()) as { invitationUrl?: string };
  return { status: response.status, token: body.invitationUrl?.split("/").at(-1) ?? "" };
}

export async function join(owner: Person, orgId: string, role = "member") {
  const guest = person();
  const { token } = await invite(owner, orgId, guest.email, role);
  await call(guest, "POST", `/api/invitations/${token}/accept`);
  return guest;
}

export async function memberIdOf(owner: Person, orgId: string, userId: string) {
  const response = await call(owner, "GET", `/api/orgs/${orgId}/members`);
  const { members } = (await response.json()) as { members: { id: string; userId: string; role: string }[] };
  return members.find((member) => member.userId === userId)?.id ?? "";
}

export async function createTeam(owner: Person, orgId: string) {
  const response = await call(owner, "POST", `/api/orgs/${orgId}/teams`, { name: "Core" });
  return ((await response.json()) as { id: string }).id;
}
