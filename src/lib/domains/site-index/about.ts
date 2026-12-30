import { about_auth_desc } from "#lib/paraglide/messages/about_auth_desc.js";
import { about_bun_desc } from "#lib/paraglide/messages/about_bun_desc.js";
import { about_cta_body } from "#lib/paraglide/messages/about_cta_body.js";
import { about_cta_title } from "#lib/paraglide/messages/about_cta_title.js";
import { about_mission } from "#lib/paraglide/messages/about_mission.js";
import { about_open_body } from "#lib/paraglide/messages/about_open_body.js";
import { about_open_title } from "#lib/paraglide/messages/about_open_title.js";
import { about_paraglide_desc } from "#lib/paraglide/messages/about_paraglide_desc.js";
import { about_sqlite_desc } from "#lib/paraglide/messages/about_sqlite_desc.js";
import { about_stack_title } from "#lib/paraglide/messages/about_stack_title.js";
import { about_sveltekit_desc } from "#lib/paraglide/messages/about_sveltekit_desc.js";
import { about_tailwind_desc } from "#lib/paraglide/messages/about_tailwind_desc.js";
import { about_tanstack_desc } from "#lib/paraglide/messages/about_tanstack_desc.js";
import type { Locale } from "#lib/paraglide/runtime.js";

export function aboutContent(options?: { locale: Locale }) {
  return {
    mission: about_mission({}, options),
    stackTitle: about_stack_title({}, options),
    stack: [
      { name: "SvelteKit", desc: about_sveltekit_desc({}, options) },
      { name: "Bun", desc: about_bun_desc({}, options) },
      { name: "SQLite / Drizzle", desc: about_sqlite_desc({}, options) },
      { name: "Better Auth", desc: about_auth_desc({}, options) },
      { name: "Tailwind CSS", desc: about_tailwind_desc({}, options) },
      { name: "TanStack", desc: about_tanstack_desc({}, options) },
      { name: "Paraglide JS", desc: about_paraglide_desc({}, options) },
    ],
    openTitle: about_open_title({}, options),
    openBody: about_open_body({}, options),
    ctaTitle: about_cta_title({}, options),
    ctaBody: about_cta_body({}, options),
  };
}
