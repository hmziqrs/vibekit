import { createAuth } from "#lib/domains/auth/instance.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";

export type Auth = ReturnType<typeof createAuth>;

const instances = new WeakMap<Deps, Auth>();

export function authFor(deps: Deps): Auth {
  const cached = instances.get(deps);
  if (cached) return cached;
  const { db, email, env } = deps;
  const auth = createAuth({
    db,
    secret: env.betterAuthSecret,
    baseURL: env.origin,
    email: createEmailService(email, env.origin),
    google: { id: env.providerEnv["GOOGLE_CLIENT_ID"], secret: env.providerEnv["GOOGLE_CLIENT_SECRET"] },
    github: { id: env.providerEnv["GITHUB_CLIENT_ID"], secret: env.providerEnv["GITHUB_CLIENT_SECRET"] },
    trustedProxies: env.trustedProxies,
    passwordBreachCheck: env.passwordBreachCheck,
  });
  instances.set(deps, auth);
  return auth;
}
