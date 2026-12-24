import { deps, loadModules } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { createApi } from "#src/api.server.ts";
import { routeSecurityOf } from "#lib/server/http/define-route.server.ts";
import type { ApiRouteModule, SvelteKitModule } from "#lib/server/http/route-modules.server.ts";
import { isRouteSecurity } from "#lib/server/http/route-meta.server.ts";
import { SVELTEKIT_ROUTES } from "#lib/server/http/sveltekit-routes.server.ts";

const SERVED_BY_HYPER = `
POST /api/config/resolve
GET /api/image/:key
GET /api/image/:key/srcset
GET /api/comments/:postId
POST /api/appeal
GET /api/health
GET /api/search
POST /api/newsletter/subscribe
GET /api/newsletter/confirm
GET /api/newsletter/unsubscribe
POST /api/newsletter/unsubscribe
POST /api/analytics/view
POST /api/analytics/reading
POST /api/terms/accept
GET /api/terms/status
POST /api/reports
GET /api/items
POST /api/items
GET /api/items/:id
PATCH /api/items/:id
DELETE /api/items/:id
GET /api/security-events
GET /api/audit-log
GET /api/stats
GET /api/uploads/session/:id
DELETE /api/uploads/session/:id
GET /api/uploads/sessions
GET /api/account/export
DELETE /api/account
PATCH /api/account/deactivate
GET /api/trusted-devices
DELETE /api/trusted-devices/:id
DELETE /api/trusted-devices
GET /api/user/onboarding
POST /api/user/onboarding
POST /api/account/reactivate
GET /api/notifications
GET /api/notifications/unread-count
PATCH /api/notifications/read-all
PATCH /api/notifications/:id/read
DELETE /api/notifications/:id
PATCH /api/notifications/:id/archive
PATCH /api/notifications/:id/unarchive
POST /api/notifications/bulk-delete
GET /api/notifications/preferences
PATCH /api/notifications/preferences
GET /api/billing/plans
GET /api/billing/subscription
POST /api/billing/checkout
POST /api/billing/portal
POST /api/billing/change-plan
POST /api/billing/cancel
POST /api/billing/reactivate
GET /api/billing/invoices
GET /api/billing/usage
POST /api/billing/usage
GET /api/billing/payment-methods
POST /api/billing/payment-methods/detach
POST /api/billing/payment-methods/set-default
POST /api/push/subscribe
POST /api/push/unsubscribe
GET /api/push/subscriptions
POST /api/push/test
GET /api/api-keys
POST /api/api-keys
PATCH /api/api-keys/:id
POST /api/api-keys/:id/rotate
POST /api/api-keys/:id/revoke
DELETE /api/api-keys/:id
GET /api/api-keys/:id/usage
POST /api/feature-flags/evaluate/:key
POST /api/feature-flags/evaluate
POST /api/experiments/:key/assign
POST /api/experiments/:key/event
GET /api/experiments/:key/results
GET /api/webhooks
POST /api/webhooks
PATCH /api/webhooks/:id
DELETE /api/webhooks/:id
POST /api/webhooks/:id/test
POST /api/webhooks/:id/regenerate-secret
GET /api/webhooks/:id/deliveries
GET /api/automation/manifest
GET /api/integrations/providers
GET /api/integrations
POST /api/integrations/connect/:provider
DELETE /api/integrations/:id
POST /api/integrations/:id/refresh
GET /api/integrations/:id/status
GET /api/integrations/callback/:provider
POST /api/comments/:postId
PATCH /api/comments/:id
DELETE /api/comments/:id
GET /api/blog/search
GET /api/blog/media
GET /api/blog/:id/content
GET /api/blog
POST /api/blog
GET /api/blog/tags
POST /api/blog/tags
PATCH /api/blog/tags/:id
DELETE /api/blog/tags/:id
GET /api/blog/series
POST /api/blog/series
PATCH /api/blog/series/:id
DELETE /api/blog/series/:id
GET /api/blog/sections
POST /api/blog/sections
PATCH /api/blog/sections/:id
DELETE /api/blog/sections/:id
GET /api/blog/:id
PATCH /api/blog/:id
DELETE /api/blog/:id
POST /api/blog/:id/publish
POST /api/blog/:id/unpublish
POST /api/blog/:id/archive
POST /api/blog/:id/restore
POST /api/blog/bulk-delete
POST /api/blog/bulk-archive
DELETE /api/blog/media/:key
GET /api/blog/:id/revisions
POST /api/blog/:id/revisions/:revId/restore
POST /api/blog/link-preview
GET /api/admin/stats
GET /api/admin/users
GET /api/admin/users/:id
PATCH /api/admin/users/:id
POST /api/admin/users/:id/ban
POST /api/admin/users/:id/unban
DELETE /api/admin/users/:id
POST /api/admin/users/:id/impersonate
POST /api/admin/users/:id/stop-impersonate
GET /api/admin/reports
GET /api/admin/reports/stats
PATCH /api/admin/reports/:id
POST /api/admin/cleanup
POST /api/admin/publish-scheduled
POST /api/admin/retry-webhooks
GET /api/orgs
POST /api/orgs
GET /api/orgs/:orgId
PATCH /api/orgs/:orgId
DELETE /api/orgs/:orgId
GET /api/orgs/:orgId/members
PATCH /api/orgs/:orgId/members/:memberId
DELETE /api/orgs/:orgId/members/:memberId
POST /api/orgs/:orgId/leave
POST /api/orgs/:orgId/members/invite
GET /api/orgs/:orgId/invitations
DELETE /api/orgs/:orgId/invitations/:invitationId
POST /api/orgs/:orgId/transfer-ownership
GET /api/orgs/:orgId/billing/subscription
POST /api/orgs/:orgId/billing/checkout
POST /api/orgs/:orgId/billing/change-plan
GET /api/orgs/:orgId/billing/invoices
POST /api/orgs/:orgId/billing/cancel
POST /api/orgs/:orgId/billing/reactivate
GET /api/orgs/:orgId/teams
POST /api/orgs/:orgId/teams
GET /api/orgs/:orgId/teams/:teamId
PATCH /api/orgs/:orgId/teams/:teamId
DELETE /api/orgs/:orgId/teams/:teamId
GET /api/orgs/:orgId/teams/:teamId/members
POST /api/orgs/:orgId/teams/:teamId/members
PATCH /api/orgs/:orgId/teams/:teamId/members/:memberId
DELETE /api/orgs/:orgId/teams/:teamId/members/:memberId
GET /api/orgs/:orgId/teams/:teamId/activity
GET /api/invitations
POST /api/invitations/:token/accept
POST /api/invitations/:token/decline
GET /api/announcements
GET /api/admin/config
PATCH /api/admin/config/:key
GET /api/admin/config/history
POST /api/admin/config/resolve
GET /api/admin/announcements
POST /api/admin/announcements
PATCH /api/admin/announcements/:id
DELETE /api/admin/announcements/:id
GET /api/admin/newsletter/subscribers
GET /api/admin/newsletter/stats
DELETE /api/admin/newsletter/subscribers/:id
GET /api/admin/analytics/overview
GET /api/admin/analytics/posts/:postId
GET /api/admin/comments
GET /api/admin/comments/stats
PATCH /api/admin/comments/:id/moderate
DELETE /api/admin/comments/:id
POST /api/admin/notifications/broadcast
GET /api/admin/billing/plans
POST /api/admin/billing/plans
PATCH /api/admin/billing/plans/:id
DELETE /api/admin/billing/plans/:id
GET /api/admin/billing/overview
GET /api/admin/billing/invoices
POST /api/admin/billing/refund
GET /api/admin/billing/coupons
POST /api/admin/billing/coupons
PATCH /api/admin/billing/coupons/:id
DELETE /api/admin/billing/coupons/:id
POST /api/billing/coupons/redeem
GET /api/billing/coupons/:code
GET /api/admin/billing/stripe-events
POST /api/admin/billing/stripe-events/:id/retry
GET /api/admin/webhooks/deliveries
POST /api/admin/webhooks/:deliveryId/retry
GET /api/admin/integrations
POST /api/admin/integrations/:id/health
GET /api/admin/feature-flags
POST /api/admin/feature-flags
GET /api/admin/feature-flags/:key
PATCH /api/admin/feature-flags/:key
DELETE /api/admin/feature-flags/:key
POST /api/admin/feature-flags/:key/toggle
POST /api/admin/feature-flags/:key/kill-switch
GET /api/admin/experiments
POST /api/admin/experiments
GET /api/admin/experiments/:key
PATCH /api/admin/experiments/:key
DELETE /api/admin/experiments/:key
GET /api/admin/experiments/:key/results
GET /api/admin/experiments/:key/variants
GET /api/admin/media
POST /api/admin/media/bulk-delete
POST /api/storage/presign-get
POST /api/storage/presign-put
POST /api/admin/storage/thumbnail
POST /api/admin/search/index
DELETE /api/admin/search/index
POST /api/admin/search/reindex
GET /api/admin/api-keys
POST /api/admin/api-keys/:id/revoke
DELETE /api/admin/api-keys/:id
`
  .trim()
  .split("\n");

const api = createApi(deps, await loadModules<ApiRouteModule>("src/lib/domains/*/*routes.server.ts"));
const svelteKit = {
  ...(await loadModules<SvelteKitModule>("src/routes/api/**/+server.ts")),
  ...(await loadModules<SvelteKitModule>("src/routes/billing/webhooks/stripe/+server.ts")),
};

const shape = (route: string) => route.replace(/:\w+/g, ":");

describe("route walk", () => {
  it("finds RouteSecurity on every Hyper route", () => {
    expect(api.routeList.filter((route) => !routeSecurityOf(route)).map((route) => route.path)).toEqual([]);
  });

  it("finds no admin route that takes a key", () => {
    const open = api.routeList.filter(
      (route) => route.path.startsWith("/api/admin/") && routeSecurityOf(route)?.access !== "admin",
    );
    expect(open.map((route) => `${route.method} ${route.path} ${routeSecurityOf(route)?.access}`)).toEqual([
      "POST /api/admin/users/:id/stop-impersonate session",
    ]);
  });

  it("serves every route of the original API from Hyper", () => {
    const served = new Set(api.routeList.map((route) => shape(`${route.method} ${route.path}`)));
    const missing = SERVED_BY_HYPER.filter((route) => !served.has(shape(route)));
    expect(missing).toEqual([]);
  });

  it("finds the method export and RouteSecurity on every SvelteKit route", () => {
    const failing = SVELTEKIT_ROUTES.filter(({ method, module }) => {
      const exported = svelteKit[module];
      return typeof exported?.[method] !== "function" || !isRouteSecurity(exported["_security"]);
    }).map(({ method, path }) => `${method} ${path}`);
    expect(failing).toEqual([]);
  });

  it("finds no API endpoint file outside the SvelteKit route table", () => {
    const listed = new Set(SVELTEKIT_ROUTES.map((route) => route.module));
    expect(Object.keys(svelteKit).filter((file) => !listed.has(file))).toEqual([]);
  });
});
