import { automation_discovery_body } from "#lib/paraglide/messages/automation_discovery_body.js";
import { automation_discovery_title } from "#lib/paraglide/messages/automation_discovery_title.js";
import { automation_lede } from "#lib/paraglide/messages/automation_lede.js";
import { automation_make_action_1 } from "#lib/paraglide/messages/automation_make_action_1.js";
import { automation_make_action_2 } from "#lib/paraglide/messages/automation_make_action_2.js";
import { automation_make_action_3 } from "#lib/paraglide/messages/automation_make_action_3.js";
import { automation_make_action_4 } from "#lib/paraglide/messages/automation_make_action_4.js";
import { automation_make_action_title } from "#lib/paraglide/messages/automation_make_action_title.js";
import { automation_make_body } from "#lib/paraglide/messages/automation_make_body.js";
import { automation_make_title } from "#lib/paraglide/messages/automation_make_title.js";
import { automation_make_trigger_1 } from "#lib/paraglide/messages/automation_make_trigger_1.js";
import { automation_make_trigger_2 } from "#lib/paraglide/messages/automation_make_trigger_2.js";
import { automation_make_trigger_3 } from "#lib/paraglide/messages/automation_make_trigger_3.js";
import { automation_make_trigger_4 } from "#lib/paraglide/messages/automation_make_trigger_4.js";
import { automation_make_trigger_title } from "#lib/paraglide/messages/automation_make_trigger_title.js";
import { automation_manifest_body } from "#lib/paraglide/messages/automation_manifest_body.js";
import { automation_manifest_note } from "#lib/paraglide/messages/automation_manifest_note.js";
import { automation_manifest_title } from "#lib/paraglide/messages/automation_manifest_title.js";
import { automation_n8n_action_1 } from "#lib/paraglide/messages/automation_n8n_action_1.js";
import { automation_n8n_action_2 } from "#lib/paraglide/messages/automation_n8n_action_2.js";
import { automation_n8n_action_3 } from "#lib/paraglide/messages/automation_n8n_action_3.js";
import { automation_n8n_action_4 } from "#lib/paraglide/messages/automation_n8n_action_4.js";
import { automation_n8n_action_title } from "#lib/paraglide/messages/automation_n8n_action_title.js";
import { automation_n8n_body } from "#lib/paraglide/messages/automation_n8n_body.js";
import { automation_n8n_title } from "#lib/paraglide/messages/automation_n8n_title.js";
import { automation_n8n_trigger_1 } from "#lib/paraglide/messages/automation_n8n_trigger_1.js";
import { automation_n8n_trigger_2 } from "#lib/paraglide/messages/automation_n8n_trigger_2.js";
import { automation_n8n_trigger_3 } from "#lib/paraglide/messages/automation_n8n_trigger_3.js";
import { automation_n8n_trigger_4 } from "#lib/paraglide/messages/automation_n8n_trigger_4.js";
import { automation_n8n_trigger_title } from "#lib/paraglide/messages/automation_n8n_trigger_title.js";
import { automation_payload_title } from "#lib/paraglide/messages/automation_payload_title.js";
import { automation_triggers_body } from "#lib/paraglide/messages/automation_triggers_body.js";
import { automation_triggers_title } from "#lib/paraglide/messages/automation_triggers_title.js";
import { automation_zapier_action_1 } from "#lib/paraglide/messages/automation_zapier_action_1.js";
import { automation_zapier_action_2 } from "#lib/paraglide/messages/automation_zapier_action_2.js";
import { automation_zapier_action_3 } from "#lib/paraglide/messages/automation_zapier_action_3.js";
import { automation_zapier_action_4 } from "#lib/paraglide/messages/automation_zapier_action_4.js";
import { automation_zapier_action_title } from "#lib/paraglide/messages/automation_zapier_action_title.js";
import { automation_zapier_body } from "#lib/paraglide/messages/automation_zapier_body.js";
import { automation_zapier_title } from "#lib/paraglide/messages/automation_zapier_title.js";
import { automation_zapier_trigger_1 } from "#lib/paraglide/messages/automation_zapier_trigger_1.js";
import { automation_zapier_trigger_2 } from "#lib/paraglide/messages/automation_zapier_trigger_2.js";
import { automation_zapier_trigger_3 } from "#lib/paraglide/messages/automation_zapier_trigger_3.js";
import { automation_zapier_trigger_4 } from "#lib/paraglide/messages/automation_zapier_trigger_4.js";
import { automation_zapier_trigger_title } from "#lib/paraglide/messages/automation_zapier_trigger_title.js";
import type { Locale } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

type Options = { locale: Locale } | undefined;

interface Platform {
  value: string;
  label: string;
  title: string;
  body: string;
  triggerTitle: string;
  triggers: string[];
  actionTitle: string;
  actions: string[];
  actionCode?: string;
  example?: { title: string; body?: string; code: string; language?: "json" };
}

const ITEMS_URL = `${site.url}/api/items`;
const MANIFEST = `GET ${site.url}/api/automation/manifest`;

const HEADERS = `Authorization: Bearer vk_live_your_api_key
Content-Type: application/json`;

const PAYLOAD = `{
  "eventType": "blog.create",
  "webhookId": "019e1b69...",
  "occurredAt": 1715548800000,
  "data": {
    "id": "post-uuid",
    "title": "New Blog Post",
    "slug": "new-blog-post",
    "status": "published"
  }
}`;

const EVENTS = [
  "blog.create",
  "blog.publish",
  "item.create",
  "item.update",
  "comment.create",
  "organization.create",
  "team.create",
  "user.update",
  "webhook.test",
];

function zapier(options: Options): Platform {
  return {
    value: "zapier",
    label: "Zapier",
    title: automation_zapier_title({}, options),
    body: automation_zapier_body({}, options),
    triggerTitle: automation_zapier_trigger_title({}, options),
    triggers: [
      automation_zapier_trigger_1({}, options),
      automation_zapier_trigger_2({}, options),
      automation_zapier_trigger_3({}, options),
      automation_zapier_trigger_4({}, options),
    ],
    actionTitle: automation_zapier_action_title({}, options),
    actions: [
      automation_zapier_action_1({}, options),
      automation_zapier_action_2({}, options),
      automation_zapier_action_3({}, options),
      automation_zapier_action_4({}, options),
    ],
    actionCode: HEADERS,
    example: { title: automation_payload_title({}, options), code: PAYLOAD, language: "json" },
  };
}

function n8n(options: Options): Platform {
  return {
    value: "n8n",
    label: "n8n",
    title: automation_n8n_title({}, options),
    body: automation_n8n_body({}, options),
    triggerTitle: automation_n8n_trigger_title({}, options),
    triggers: [
      automation_n8n_trigger_1({}, options),
      automation_n8n_trigger_2({}, options),
      automation_n8n_trigger_3({}, options),
      automation_n8n_trigger_4({}, options),
    ],
    actionTitle: automation_n8n_action_title({}, options),
    actions: [
      automation_n8n_action_1({}, options),
      automation_n8n_action_2({ url: ITEMS_URL }, options),
      automation_n8n_action_3({}, options),
      automation_n8n_action_4({}, options),
    ],
    example: {
      title: automation_discovery_title({}, options),
      body: automation_discovery_body({}, options),
      code: MANIFEST,
    },
  };
}

function make(options: Options): Platform {
  return {
    value: "make",
    label: "Make (Integromat)",
    title: automation_make_title({}, options),
    body: automation_make_body({}, options),
    triggerTitle: automation_make_trigger_title({}, options),
    triggers: [
      automation_make_trigger_1({}, options),
      automation_make_trigger_2({}, options),
      automation_make_trigger_3({}, options),
      automation_make_trigger_4({}, options),
    ],
    actionTitle: automation_make_action_title({}, options),
    actions: [
      automation_make_action_1({}, options),
      automation_make_action_2({}, options),
      automation_make_action_3({}, options),
      automation_make_action_4({}, options),
    ],
  };
}

export function automationContent(options?: Options) {
  return {
    lede: automation_lede({}, options),
    platforms: [zapier(options), n8n(options), make(options)],
    triggersTitle: automation_triggers_title({}, options),
    triggersBody: automation_triggers_body({}, options),
    events: EVENTS,
    manifestTitle: automation_manifest_title({}, options),
    manifestBody: automation_manifest_body({}, options),
    manifest: MANIFEST,
    manifestNote: automation_manifest_note({}, options),
  };
}
