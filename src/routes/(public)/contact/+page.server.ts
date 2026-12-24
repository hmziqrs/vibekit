import { fail } from "@sveltejs/kit";

import { contactSchema } from "#lib/domains/contact/contract.ts";
import { submitContact } from "#lib/domains/contact/service.server.ts";
import { admin_settings_maintenance_default } from "#lib/paraglide/messages/admin_settings_maintenance_default.js";
import { contact_rate_limited } from "#lib/paraglide/messages/contact_rate_limited.js";
import { rateLimitAddress } from "#lib/server/http/client-ip.server.ts";
import { refusedByMaintenance } from "#lib/server/http/gateway.server.ts";
import { checkRateLimit } from "#lib/server/http/rate-limit.server.ts";

import type { Actions } from "./$types";

export const actions: Actions = {
  default: async (event) => {
    const { request, locals } = event;
    if (refusedByMaintenance(event)) {
      return fail(503, { errors: [{ field: "", message: admin_settings_maintenance_default() }], values: {} });
    }
    const key = `contact:${rateLimitAddress(locals.clientAddress)}`;
    if (!checkRateLimit(locals.deps.db, { key, limit: 5, windowMs: 60_000 }).allowed) {
      return fail(429, { errors: [{ field: "", message: contact_rate_limited() }], values: {} });
    }

    const data = Object.fromEntries(await request.formData()) as Record<string, string>;
    const parsed = contactSchema.safeParse(data);
    if (!parsed.success) {
      return fail(400, {
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path[0]?.toString() ?? "",
          message: issue.message,
        })),
        values: data,
      });
    }

    await submitContact(locals.deps, parsed.data);
    return { success: true };
  },
};
