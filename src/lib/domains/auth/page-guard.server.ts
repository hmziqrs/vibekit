import { error, redirect, type RequestEvent } from "@sveltejs/kit";

import { deLocalizeUrl, extractLocaleFromUrl, localizeHref } from "#lib/paraglide/runtime.js";

type User = App.Locals["user"];
type PageEvent = Pick<RequestEvent, "locals" | "route" | "url">;

const AUTH_PAGES = new Set(["/login", "/register", "/forgot-password", "/reset-password"]);

const pathOf = (url: URL) => deLocalizeUrl(url).pathname;

const routeIn = ({ route }: PageEvent, group: string) => route.id?.startsWith(`/(${group})/`) ?? false;

function isWithin(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

function redirectTo(url: URL, path: string): never {
  redirect(302, localizeHref(path, { locale: extractLocaleFromUrl(url) }));
}

function toLogin(url: URL): never {
  return redirectTo(url, `/login?next=${encodeURIComponent(url.pathname)}`);
}

export function requireUser({ locals, url }: PageEvent): NonNullable<User> {
  return locals.user ?? toLogin(url);
}

export function requireAdmin({ locals, url }: PageEvent): NonNullable<User> {
  const { user } = locals;
  if (!user) return toLogin(url);
  if (user.role !== "admin") error(403, "Admin access required");
  if (!user.twoFactorEnabled) redirectTo(url, "/app/settings?require2fa=1");
  return user;
}

function requireOnboarded(event: PageEvent): void {
  const user = requireUser(event);
  const onboarded = Boolean(user.onboardingCompleted) || user.role === "admin";
  if (!onboarded && event.route.id !== "/(app)/app/onboarding") redirectTo(event.url, "/app/onboarding");
}

export function guardPage(event: PageEvent): void {
  const path = pathOf(event.url);
  if (event.locals.user && AUTH_PAGES.has(path)) redirectTo(event.url, "/app");
  if (routeIn(event, "admin") || isWithin(path, "/admin")) requireAdmin(event);
  else if (routeIn(event, "app") || isWithin(path, "/app")) requireOnboarded(event);
}
