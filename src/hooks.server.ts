import { building } from "$app/env";
import { isHttpError, isRedirect } from "@sveltejs/kit";
import { sequence, type Handle, type HandleServerError, type ServerInit } from "@sveltejs/kit/hooks";

import { endExpiredImpersonation, withRestoredCookies } from "#lib/domains/auth/impersonation.server.ts";
import { guardPage } from "#lib/domains/auth/page-guard.server.ts";
import { handleAuthRequest } from "#lib/domains/auth/sign-in.server.ts";
import { getLocale, getTextDirection } from "#lib/paraglide/runtime.js";
import { paraglideMiddleware } from "#lib/paraglide/server.js";
import { serveBlogCached } from "#lib/server/blog-cache.server.ts";
import { createDeps } from "#lib/server/deps.server.ts";
import { finalizeApiResponse, internalError } from "#lib/server/http/api-response.server.ts";
import {
  handleDispatch,
  handleGateway,
  handleMaintenance,
  identify,
  isApiRequest,
} from "#lib/server/http/gateway.server.ts";
import { authFor } from "#lib/server/http/auth-instance.server.ts";
import { exceededBodyLimit } from "#lib/server/http/body-limit.server.ts";
import { allowKitSources, allowKitSourcesInPage } from "#lib/server/http/page-csp.server.ts";
import { PAGE_HEADERS, STRICT_TRANSPORT_SECURITY } from "#lib/server/http/security-headers.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { startRuntime } from "#src/jobs.server.ts";

type Preload = NonNullable<NonNullable<Parameters<Parameters<Handle>[0]["resolve"]>[1]>["preload"]>;

const logger = createLogger("server");

const BODY_FONTS: Record<string, RegExp> = {
  en: /\/onest-latin-wght-normal\.[\w-]+\.woff2$/,
  ur: /\/noto-sans-arabic-arabic-wght-normal\.[\w-]+\.woff2$/,
};

function preloadsFor(locale: string): Preload {
  return ({ type, path }) =>
    type === "js" || type === "css" || (type === "font" && Boolean(BODY_FONTS[locale]?.test(path)));
}

const handleParaglide: Handle = ({ event, resolve }) =>
  paraglideMiddleware(event.request, ({ request, locale }) => {
    Object.assign(event, { request });

    return resolve(event, {
      preload: preloadsFor(locale),
      transformPageChunk: ({ html }) =>
        allowKitSourcesInPage(html)
          .replace("%paraglide.lang%", locale)
          .replace("%paraglide.dir%", getTextDirection(locale)),
    });
  });

const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
  if (isApiRequest(event)) {
    let response: Response;
    try {
      response = await resolve(event);
    } catch (error) {
      response = internalError(error, event.request);
    }
    return finalizeApiResponse(response, event.request);
  }

  const response = await resolve(event);
  for (const [name, value] of Object.entries(PAGE_HEADERS)) response.headers.set(name, value);
  const policy = response.headers.get("content-security-policy");
  if (policy) response.headers.set("content-security-policy", allowKitSources(policy));
  if (event.url.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", STRICT_TRANSPORT_SECURITY);
  }
  return response;
};

const handleIdentity: Handle = async ({ event, resolve }) => {
  if (building) return resolve(event);
  const deps = createDeps();
  const scope = { auth: authFor(deps), env: deps.env };
  const restored = await endExpiredImpersonation(deps.db, scope, event.request);
  if (restored) Object.assign(event, { request: restored.request });
  await identify(event, deps);
  const response = await resolve(event);
  return restored ? withRestoredCookies(response, restored) : response;
};

const handleAuth: Handle = ({ event, resolve }) => {
  if (!event.locals.deps || !event.url.pathname.startsWith("/api/auth/")) return resolve(event);
  return handleAuthRequest(event);
};

function renderPage({ event, resolve }: Parameters<Handle>[0]) {
  const render = async () => resolve(event);
  if (building || event.isDataRequest || event.url.pathname.endsWith("/blog/feed.xml")) return render();
  return serveBlogCached(event.request, getLocale(), render);
}

async function forbiddenPage(input: Parameters<Handle>[0]): Promise<Response> {
  if (input.event.isDataRequest) return renderPage(input);
  const page = await renderPage(input);
  return new Response(page.body, { headers: page.headers, status: 403 });
}

const handleRouteGuards: Handle = ({ event, resolve }) => {
  if (building) return resolve(event);
  try {
    guardPage(event);
  } catch (error) {
    if (isHttpError(error, 403)) return forbiddenPage({ event, resolve });
    if (!isRedirect(error)) throw error;
    return new Response(null, { headers: { location: error.location }, status: error.status });
  }
  return renderPage({ event, resolve });
};

export const handle: Handle = sequence(
  handleParaglide,
  handleSecurityHeaders,
  handleIdentity,
  handleGateway,
  handleAuth,
  handleMaintenance,
  handleDispatch,
  handleRouteGuards,
);

export const init: ServerInit = () => {
  if (!building) startRuntime();
};

export const handleError: HandleServerError = (input) => {
  const { error, event, kind } = input;
  const status = kind === "unknown" ? 500 : input.error.status;
  const metadata = { error, method: event.request.method, path: event.url.pathname, status };
  if (exceededBodyLimit(event.request)) return;
  if (status >= 400 && status < 500) logger.warn("Request refused", metadata);
  else logger.error("Server error", { ...metadata, stack: error instanceof Error ? error.stack : undefined });
};
