import { rm, writeFile } from "node:fs/promises";

import { request, type APIRequestContext } from "./html-capture";
import { ADMIN, ORIGIN, SECRET_FILE, USER, signInByApi } from "./helpers/accounts";
import { forwardedAddress } from "./helpers/address";
import { seedContent } from "./helpers/content";
import { totp } from "./helpers/totp";

function newClient(): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: ORIGIN,
    extraHTTPHeaders: { origin: ORIGIN, "x-forwarded-for": forwardedAddress() },
  });
}

async function post(client: APIRequestContext, path: string, data: object = {}): Promise<unknown> {
  const response = await client.post(path, { data });
  if (!response.ok()) throw new Error(`POST ${path} answered ${response.status()}: ${await response.text()}`);
  return response.json();
}

async function prepareAccount(client: APIRequestContext): Promise<void> {
  await post(client, "/api/terms/accept");
  await post(client, "/api/user/onboarding", { completed: true, step: 3 });
}

async function enrolAdmin(client: APIRequestContext): Promise<void> {
  const enabled = (await post(client, "/api/auth/two-factor/enable", { password: ADMIN.password })) as {
    totpURI: string;
  };
  const secret = new URL(enabled.totpURI).searchParams.get("secret");
  if (!secret) throw new Error("two-factor enrolment returned no secret");
  await writeFile(SECRET_FILE, JSON.stringify({ secret }));
  await post(client, "/api/auth/two-factor/verify-totp", { code: totp(secret) });
}

export default async function globalSetup(): Promise<void> {
  await rm("e2e-html", { force: true, recursive: true });

  const user = await newClient();
  await signInByApi(user, USER);
  await prepareAccount(user);
  await user.dispose();

  const admin = await newClient();
  await signInByApi(admin, ADMIN);
  await prepareAccount(admin);
  await enrolAdmin(admin);
  await seedContent(admin);
  await admin.dispose();
}
