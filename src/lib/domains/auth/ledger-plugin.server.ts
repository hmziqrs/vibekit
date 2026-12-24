import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

import { sendAlert, type AlertSender } from "#lib/domains/auth/alerts.server.ts";
import {
  capSessions,
  findRecipientById,
  knownSessionAddresses,
  setSessionOrigin,
} from "#lib/domains/auth/service.server.ts";
import { resetAttempts } from "#lib/server/auth-lockout.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { clientAddressOf } from "#lib/server/http/principal.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { isNewDevice, writeSecurityEvent } from "#lib/server/services/security-events.ts";

export interface LedgerDeps {
  db: Db;
  email: AlertSender;
}

interface SignIn {
  userId: string;
  email: string;
  sessionId: string;
  ipAddress: string;
  userAgent: string | undefined;
}

const EMAIL_SIGN_IN = "/sign-in/email";
const SECOND_FACTOR = new Set(["/two-factor/verify-totp", "/two-factor/verify-otp", "/two-factor/verify-backup-code"]);
const OTHER_SIGN_IN = new Set(["/passkey/verify-authentication", "/callback/:id"]);

const logger = createLogger("auth");

async function recordNewDevice({ db, email }: LedgerDeps, signIn: SignIn): Promise<void> {
  const { userId, sessionId, ipAddress, userAgent } = signIn;
  const others = knownSessionAddresses(db, userId, sessionId);
  if (others.length === 0) return;
  const knownIPs = others.map((entry) => entry.ipAddress).filter((ip): ip is string => ip !== null);
  if (!isNewDevice(knownIPs, ipAddress)) return;
  const metadata = { knownIPCount: knownIPs.length };
  await writeSecurityEvent(db, { eventType: "new_device", ipAddress, metadata, userAgent, userId });
  sendAlert(email, findRecipientById(db, userId), {
    details: `Known devices: ${knownIPs.length}`,
    eventType: "new_device",
    ipAddress,
    userAgent,
  });
}

async function recordEmailSignIn(deps: LedgerDeps, signIn: SignIn): Promise<void> {
  const { userId, ipAddress, userAgent } = signIn;
  await resetAttempts(deps.db, signIn.email);
  await writeSecurityEvent(deps.db, { eventType: "login", ipAddress, userAgent, userId });
  await recordNewDevice(deps, signIn);
}

async function recordSignIn(deps: LedgerDeps, signIn: SignIn, byEmail: boolean): Promise<void> {
  try {
    setSessionOrigin(deps.db, signIn.sessionId, signIn.ipAddress, signIn.userAgent ?? null);
    if (byEmail) await recordEmailSignIn(deps, signIn);
    capSessions(deps.db, signIn.userId);
  } catch (error) {
    logger.error("Sign-in bookkeeping failed", { error, userId: signIn.userId });
  }
}

function addressOf(request: Request | undefined, fallback: string | null | undefined): string {
  const known = request ? clientAddressOf(request) : "unknown";
  return known === "unknown" ? (fallback ?? known) : known;
}

export function ledgerPlugin(deps: LedgerDeps) {
  return {
    id: "vibekit-ledger",
    hooks: {
      before: [
        {
          matcher: (context) => context.path === "/change-password",
          handler: createAuthMiddleware((context) =>
            Promise.resolve({ context: { body: { ...(context.body as object), revokeOtherSessions: true } } }),
          ),
        },
      ],
      after: [
        {
          matcher: ({ path = "" }) => path === EMAIL_SIGN_IN || SECOND_FACTOR.has(path) || OTHER_SIGN_IN.has(path),
          handler: createAuthMiddleware(async (context) => {
            const created = context.context.newSession;
            const completesChallenge = SECOND_FACTOR.has(context.path);
            if (!created || (completesChallenge && context.context.session)) return;
            const signIn = {
              userId: created.user.id,
              email: created.user.email,
              sessionId: created.session.id,
              ipAddress: addressOf(context.request, created.session.ipAddress),
              userAgent: context.headers?.get("user-agent") ?? undefined,
            };
            await recordSignIn(deps, signIn, completesChallenge || context.path === EMAIL_SIGN_IN);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
