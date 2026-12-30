import type { LegalDoc } from "@hmziqrs/brand-core/legal-page";

import { legal_close_contact } from "#lib/paraglide/messages/legal_close_contact.js";
import { privacy_analytics_body } from "#lib/paraglide/messages/privacy_analytics_body.js";
import { privacy_analytics_choice } from "#lib/paraglide/messages/privacy_analytics_choice.js";
import { privacy_analytics_title } from "#lib/paraglide/messages/privacy_analytics_title.js";
import { privacy_collect_body } from "#lib/paraglide/messages/privacy_collect_body.js";
import { privacy_collect_title } from "#lib/paraglide/messages/privacy_collect_title.js";
import { privacy_contact_body } from "#lib/paraglide/messages/privacy_contact_body.js";
import { privacy_contact_title } from "#lib/paraglide/messages/privacy_contact_title.js";
import { privacy_data_stored } from "#lib/paraglide/messages/privacy_data_stored.js";
import { privacy_export_body } from "#lib/paraglide/messages/privacy_export_body.js";
import { privacy_export_title } from "#lib/paraglide/messages/privacy_export_title.js";
import { privacy_protect_body } from "#lib/paraglide/messages/privacy_protect_body.js";
import { privacy_protect_title } from "#lib/paraglide/messages/privacy_protect_title.js";
import { privacy_retain_deactivate } from "#lib/paraglide/messages/privacy_retain_deactivate.js";
import { privacy_retain_delete } from "#lib/paraglide/messages/privacy_retain_delete.js";
import { privacy_retain_title } from "#lib/paraglide/messages/privacy_retain_title.js";
import { privacy_title_accent } from "#lib/paraglide/messages/privacy_title_accent.js";
import { privacy_title_start } from "#lib/paraglide/messages/privacy_title_start.js";
import { privacy_use_body } from "#lib/paraglide/messages/privacy_use_body.js";
import { privacy_use_title } from "#lib/paraglide/messages/privacy_use_title.js";
import { terms_accept_body } from "#lib/paraglide/messages/terms_accept_body.js";
import { terms_accept_title } from "#lib/paraglide/messages/terms_accept_title.js";
import { terms_contact_body } from "#lib/paraglide/messages/terms_contact_body.js";
import { terms_contact_title } from "#lib/paraglide/messages/terms_contact_title.js";
import { terms_liability_body } from "#lib/paraglide/messages/terms_liability_body.js";
import { terms_liability_title } from "#lib/paraglide/messages/terms_liability_title.js";
import { terms_service_body } from "#lib/paraglide/messages/terms_service_body.js";
import { terms_service_title } from "#lib/paraglide/messages/terms_service_title.js";
import { terms_title_accent } from "#lib/paraglide/messages/terms_title_accent.js";
import { terms_title_start } from "#lib/paraglide/messages/terms_title_start.js";
import { terms_user_body } from "#lib/paraglide/messages/terms_user_body.js";
import { terms_user_title } from "#lib/paraglide/messages/terms_user_title.js";
import { localizeHref, type Locale } from "#lib/paraglide/runtime.js";

type Options = { locale: Locale } | undefined;

interface Section {
  id: string;
  title: string;
  blocks: ["p", string][];
}

export type LegalText = Omit<LegalDoc, "sections"> & { sections: Section[] };

const section = (id: string, title: string, ...texts: string[]): Section => ({
  id,
  title,
  blocks: texts.map((text) => ["p", text]),
});

const close = (options: Options) => ({
  label: legal_close_contact({}, options),
  href: localizeHref("/contact", options),
});

export function termsDocument(options?: Options): LegalText {
  return {
    id: "terms",
    tab: terms_title_accent({}, options),
    title: [terms_title_start({}, options), terms_title_accent({}, options)],
    updated: "2026-05",
    short: "",
    sections: [
      section("acceptance", terms_accept_title({}, options), terms_accept_body({}, options)),
      section("service-description", terms_service_title({}, options), terms_service_body({}, options)),
      section("user-responsibilities", terms_user_title({}, options), terms_user_body({}, options)),
      section("limitation-of-liability", terms_liability_title({}, options), terms_liability_body({}, options)),
      section("contact", terms_contact_title({}, options), terms_contact_body({}, options)),
    ],
    other: "",
    history: "",
    close: close(options),
  };
}

function privacySections(options: Options): Section[] {
  return [
    section(
      "information-collection",
      privacy_collect_title({}, options),
      privacy_collect_body({}, options),
      privacy_data_stored({}, options),
    ),
    section("use-of-information", privacy_use_title({}, options), privacy_use_body({}, options)),
    section(
      "analytics",
      privacy_analytics_title({}, options),
      privacy_analytics_body({}, options),
      privacy_analytics_choice({}, options),
    ),
    section("data-protection", privacy_protect_title({}, options), privacy_protect_body({}, options)),
    section("contact", privacy_contact_title({}, options), privacy_contact_body({}, options)),
    section("data-portability", privacy_export_title({}, options), privacy_export_body({}, options)),
    section(
      "data-retention",
      privacy_retain_title({}, options),
      privacy_retain_delete({}, options),
      privacy_retain_deactivate({}, options),
    ),
  ];
}

export function privacyDocument(options?: Options): LegalText {
  return {
    id: "privacy",
    tab: privacy_title_accent({}, options),
    title: [privacy_title_start({}, options), privacy_title_accent({}, options)],
    updated: "2026-12",
    short: "",
    sections: privacySections(options),
    other: "",
    history: "",
    close: close(options),
  };
}
