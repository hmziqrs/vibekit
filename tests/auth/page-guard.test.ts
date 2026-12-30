import { guardPage } from "#lib/domains/auth/page-guard.server.ts";
import { describe, expect, it } from "bun:test";

type PageEvent = Parameters<typeof guardPage>[0];
type User = PageEvent["locals"]["user"];

const AUDIT = "/(admin)/admin/audit";
const ITEMS = "/(app)/app/items";
const member = { role: "user", onboardingCompleted: true } as unknown as User;
const newcomer = { role: "user", onboardingCompleted: false } as unknown as User;
const admin = { role: "admin", twoFactorEnabled: true } as unknown as User;
const adminWithoutSecondFactor = { role: "admin", twoFactorEnabled: false } as unknown as User;

function visit(path: string, id: string | null, user?: User): { status: number; location?: string } {
  const event = { locals: { user }, route: { id }, url: new URL(path, "http://localhost") } as unknown as PageEvent;
  try {
    guardPage(event);
    return { status: 200 };
  } catch (refusal) {
    const { status, location } = refusal as { status: number; location?: string };
    return location ? { status, location } : { status };
  }
}

describe("guardPage", () => {
  it.each([
    ["/admin/audit", "/login?next=%2Fadmin%2Faudit"],
    ["/ur/admin/audit", "/ur/login?next=%2Fur%2Fadmin%2Faudit"],
    ["/%61dmin/audit", "/login?next=%2F%2561dmin%2Faudit"],
    ["/ur/%61dmin/audit", "/ur/login?next=%2Fur%2F%2561dmin%2Faudit"],
  ])("sends a visitor of %s to the login page", (path, location) => {
    expect(visit(path, AUDIT)).toEqual({ status: 302, location });
  });

  it.each(["/admin/audit", "/ur/admin/audit", "/%61dmin/audit"])("refuses a member at %s", (path) => {
    expect(visit(path, AUDIT, member)).toEqual({ status: 403 });
  });

  it("sends an admin without a second factor to the settings in the same language", () => {
    const location = "/ur/app/settings?require2fa=1";
    expect(visit("/ur/admin/audit", AUDIT, adminWithoutSecondFactor)).toEqual({ status: 302, location });
  });

  it("lets an admin with a second factor in", () => {
    expect(visit("/ur/admin/audit", AUDIT, admin)).toEqual({ status: 200 });
  });

  it("guards admin addresses that match no route", () => {
    expect(visit("/admin/nope", null).status).toBe(302);
    expect(visit("/ur/admin/nope", null).status).toBe(302);
  });

  it.each(["/app/items", "/ur/app/items", "/%61pp/items"])("sends a visitor of %s to the login page", (path) => {
    expect(visit(path, ITEMS)).toMatchObject({ status: 302 });
  });

  it("sends a new member to onboarding once", () => {
    expect(visit("/ur/app/items", ITEMS, newcomer)).toEqual({ status: 302, location: "/ur/app/onboarding" });
    expect(visit("/ur/app/onboarding", "/(app)/app/onboarding", newcomer)).toEqual({ status: 200 });
  });

  it("sends a signed-in member away from the login page in the same language", () => {
    expect(visit("/login", "/(auth)/login", member)).toEqual({ status: 302, location: "/app" });
    expect(visit("/ur/login", "/(auth)/login", member)).toEqual({ status: 302, location: "/ur/app" });
  });

  it("leaves public pages open", () => {
    expect(visit("/ur/pricing", "/(public)/pricing")).toEqual({ status: 200 });
  });
});
