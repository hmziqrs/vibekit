import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { clientAddressOf } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { subscribeSchema } from "./contract.ts";
import {
  confirmationState,
  confirmSubscription,
  isUnsubscribed,
  subscribe,
  unsubscribe,
  type SubscribeOutcome,
} from "./service.server.ts";
import { tokenFormPage } from "./token-page.server.ts";

const CONFIRM_PATH = "/api/newsletter/confirm";
const UNSUBSCRIBE_PATH = "/api/newsletter/unsubscribe";
const PENDING = "Check your inbox to confirm your subscription";

const OUTCOMES: Record<SubscribeOutcome, { status: number; message: string }> = {
  "already-confirmed": { status: 200, message: "Already subscribed" },
  pending: { status: 200, message: PENDING },
  created: { status: 201, message: PENDING },
  "created-unsent": {
    status: 201,
    message: "Subscribed but confirmation email failed to send. Please try again later.",
  },
};

function tokenOf(query: Record<string, string>): string {
  const token = query["token"];
  if (!token) throw new ApiError(400, "bad_request", "Missing token");
  return token;
}

const redirect = (status: 302 | 303, location: string) => new Response(null, { status, headers: { location } });

const alreadyUnsubscribed = { message: "Already unsubscribed", success: true };

function mountSubscribe(app: ApiApp, deps: Deps): void {
  const security = routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("newsletter", 5, 60_000) });
  defineRoute(
    app,
    { method: "POST", path: "/api/newsletter/subscribe", name: "newsletter.subscribe", security },
    async ({ req, body }) => {
      const parsed = subscribeSchema.safeParse(body ?? {});
      if (!parsed.success) {
        throw new ApiError(400, "bad_request", parsed.error.issues.map((issue) => issue.message).join(", "));
      }
      const address = clientAddressOf(req);
      const outcome = await subscribe(deps, parsed.data, address === "unknown" ? null : address);
      const { status, message } = OUTCOMES[outcome];
      return Response.json({ message, success: true }, { status });
    },
  );
}

function mountConfirm(app: ApiApp, { db }: Deps): void {
  const already = "/blog?newsletter=already-confirmed";
  defineRoute(
    app,
    {
      method: "GET",
      path: CONFIRM_PATH,
      name: "newsletter.confirm.page",
      security: routeSecurity("GET", { access: "public" }),
    },
    ({ query }) => {
      const token = tokenOf(query);
      if (confirmationState(db, token) === "confirmed") return redirect(302, already);
      return tokenFormPage({ action: CONFIRM_PATH, token, title: "Confirm your subscription", button: "Confirm" });
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: CONFIRM_PATH,
      name: "newsletter.confirm.submit",
      security: routeSecurity("POST", { access: "public" }),
    },
    ({ query }) => {
      const state = confirmSubscription(db, tokenOf(query));
      return redirect(303, state === "confirmed" ? already : "/blog?newsletter=confirmed");
    },
  );
}

function mountUnsubscribe(app: ApiApp, { db }: Deps): void {
  const rateLimit = rateLimitRule("newsletter-unsub", 5, 60_000);
  const access = "signed:unsubscribe";
  defineRoute(
    app,
    {
      method: "GET",
      path: UNSUBSCRIBE_PATH,
      name: "newsletter.unsubscribe.page",
      security: routeSecurity("GET", { access, rateLimit }),
    },
    ({ query }) => {
      const token = tokenOf(query);
      if (isUnsubscribed(db, token)) return Response.json(alreadyUnsubscribed);
      return tokenFormPage({ action: UNSUBSCRIBE_PATH, token, title: "Unsubscribe", button: "Unsubscribe" });
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: UNSUBSCRIBE_PATH,
      name: "newsletter.unsubscribe.submit",
      security: routeSecurity("POST", { access, rateLimit }),
    },
    ({ query }) =>
      unsubscribe(db, tokenOf(query)) === "unsubscribed"
        ? { message: "Successfully unsubscribed", success: true }
        : alreadyUnsubscribed,
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountSubscribe(app, deps);
  mountConfirm(app, deps);
  mountUnsubscribe(app, deps);
  return app;
}
