import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { checkPasswordBreach } from "#lib/server/security/hibp.ts";

const PASSWORD_FIELDS: Record<string, "password" | "newPassword"> = {
  "/change-password": "newPassword",
  "/reset-password": "newPassword",
  "/sign-up/email": "password",
};

export function breachPlugin(): BetterAuthPlugin {
  return {
    id: "breached-password",
    hooks: {
      before: [
        {
          matcher: ({ path }) => Object.hasOwn(PASSWORD_FIELDS, path ?? ""),
          handler: createAuthMiddleware(async (context) => {
            const field = PASSWORD_FIELDS[context.path];
            const password: unknown = field ? context.body?.[field] : undefined;
            if (typeof password !== "string" || !(await checkPasswordBreach(password)).breached) return;
            throw new APIError("BAD_REQUEST", {
              code: "PASSWORD_BREACHED",
              message: "This password appears in known data breaches. Choose a different one.",
            });
          }),
        },
      ],
    },
  };
}
