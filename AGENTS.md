# AGENTS.md

vibekit is a SvelteKit SaaS starter. One Bun process on one VPS serves the pages, the Hyper API and the background jobs from one SQLite file. No other runtime, host or adapter is supported.

- Bun only: `bun install`, `bun add`, `bun run <script>`, `bun file.ts`, `bunx`. Never npm, npx, yarn, pnpm or node.
- After every edit run `bun run lint`; before you finish run `bun run check`. Fix what they report; never pass `--fix` or `--write` to a gate, except `--write` to `scripts/gates/hyper-drift.ts` when the Hyper pin changes.
- No other docs: read the code, its types and the check output.
- No parent-relative (`../`) imports: use `#lib/*`, `#src/*`, `#root/*` or `#hyper`. Vendored Hyper is exempt.
- Load `code-comments` before writing, editing or reviewing code; `brand-ui` before UI; `antislop-copy` before site, README or product copy; `agent-browser` for browser work.
- Before building UI run `bunx hmziq-brand find "<need>" --compact`; compose the primitive and driver it names. Run `bunx hmziq-brand families --compact` before adding any component.
- Never add a component that only presets another's prop: use the recipe `bunx hmziq-brand show <Name> --section recipes` lists. Every new shared component needs a family or a job; run `bunx hmziq-brand find` first.

## Map

| Task                                                                | Go to                                                                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A feature: its API, data, rules, own components                     | `src/lib/domains/<domain>/`                                                                   |
| A page                                                              | `src/routes/`; the folder path is the URL                                                     |
| Add an API module, or schedule a job                                | `*routes.server.ts` or `jobs.server.ts` in the domain; both are found by name                 |
| Request pipeline: locale, session, headers, page guards             | `src/hooks.server.ts`                                                                         |
| Database client, storage, email transport, queue, env, HTTP helpers | `src/lib/server/`                                                                             |
| Site name, nav, footer, socials, icons                              | `src/lib/site.ts`                                                                             |
| Theme and global styles                                             | `src/app.css`                                                                                 |
| Interface text                                                      | `messages/`; overrides of kit text in `messages/brand/`                                       |
| Migrations                                                          | edit `src/lib/server/db/tables/<domain>.ts`, then `bun run db:generate`; output in `drizzle/` |
| Seeds, gates                                                        | `scripts/`                                                                                    |
| Browser tests                                                       | `tests/e2e/`                                                                                  |
| Server setup: proxy, service, backup                                | `deploy/`; steps in `README.md`                                                               |

A folder in `src/lib/domains/` is named after its feature. The ones that hold more than their name says: `auth` (sign-in, passwords, sessions, lockout, passkeys, two-factor, trusted devices, impersonation, security events); `users` (profile, onboarding, terms, export, deletion, bans); `orgs` (teams, members, invitations, permissions); `blog` (posts, tags, series, sections; the editor is in `src/lib/editor/`); `media` (uploads, images, virus scan); `notifications` (preferences, push, broadcasts); `webhooks` (outgoing webhooks, event bus); `config` (runtime settings, maintenance mode); `moderation` (reports, appeals); `site-index` (sitemap entries, text of the about, legal and automation pages, Markdown and text copies).

## Domain files

- `contract.ts`: Zod schemas, types and limits both sides share. Field rules several domains use are in `src/lib/validators.ts`. A file without `.server` in its name is loaded by the browser.
- `service.server.ts`: reads and writes, no HTTP. A large domain splits them by topic into `<topic>.server.ts` files beside it. Other domains import only `contract.ts` and `service.server.ts`.
- `routes.server.ts`: Hyper routes, no SQL. `admin-routes.server.ts`: the `/api/admin/**` ones. `org-routes.server.ts`: the `/api/orgs/**` ones a domain adds.
- `page-guard.server.ts` (auth only): access checks for page loads.

Email text is in `src/lib/server/email/templates/`. Tests are in `tests/unit/`, `tests/http/`, `tests/db/`, `tests/ops/` and `tests/auth/`.

## Directions

Routes and components, then domains, then `src/lib/server/`, then `src/lib/server/vendor/hyper/`. A domain writes only its own tables.

## Frozen

Public URLs, `/api/**`, `/cdn/blog/**` and `/sw.js`; applied files in `drizzle/`; env names in `.env.example`; browser storage keys; the `vk_live_` key prefix and `X-Webhook-*` headers. Ask before changing one. `src/lib/server/vendor/hyper/` is never edited by hand.
