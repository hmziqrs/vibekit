import { error, redirect, type RequestEvent } from "@sveltejs/kit";

type User = App.Locals["user"];

const AUTH_PAGES = new Set(["/login", "/register", "/forgot-password"]);

function loginPath(pathname: string): string {
  return `/login?next=${encodeURIComponent(pathname)}`;
}

function isWithin(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

export function requireUser({ locals, url }: Pick<RequestEvent, "locals" | "url">): NonNullable<User> {
  const { user } = locals;
  if (!user) redirect(302, loginPath(url.pathname));
  const onboarded = Boolean(user.onboardingCompleted) || user.role === "admin" || url.pathname === "/app/onboarding";
  if (!onboarded && isWithin(url.pathname, "/app")) redirect(302, "/app/onboarding");
  return user;
}

export function requireAdmin({ locals, url }: Pick<RequestEvent, "locals" | "url">): NonNullable<User> {
  const { user } = locals;
  if (!user) redirect(302, loginPath(url.pathname));
  if (user.role !== "admin") error(403, { message: "Admin access required" });
  if (!user.twoFactorEnabled) redirect(302, "/app/settings?require2fa=1");
  return user;
}

export function guardPage(event: Pick<RequestEvent, "locals" | "url">): void {
  const { pathname } = event.url;
  if (event.locals.user && (AUTH_PAGES.has(pathname) || pathname.startsWith("/reset-password"))) redirect(302, "/app");
  if (isWithin(pathname, "/admin")) requireAdmin(event);
  else if (isWithin(pathname, "/app")) requireUser(event);
}
