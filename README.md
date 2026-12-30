<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/lockup.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/readme/lockup-light.svg" />
    <img src="./assets/readme/lockup.svg" alt="vibekit" height="56" />
  </picture>
</p>

<h1 align="center">vibekit</h1>

<p align="center">
  <a href="https://github.com/hmziqrs/vibekit/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/hmziqrs/vibekit/ci.yml?branch=master&label=ci" alt="CI status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT" /></a>
</p>

vibekit is a SaaS starter for people who want to run the whole product on one server. It has accounts, organizations, billing, a blog and an admin area, in English and Urdu. One Bun process serves the pages, the API and the background jobs from one SQLite file on one Linux VPS. No other runtime, host or adapter is supported.

The code is MIT licensed, but the brand packages it installs need a paid license for commercial use. See [License](#license).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./src/lib/assets/home/app-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="./src/lib/assets/home/app-light.webp" />
    <img src="./src/lib/assets/home/app-dark.webp" alt="The vibekit dashboard with its sidebar, recent items and activity" width="100%" />
  </picture>
</p>

## Quick start

You need Bun 1.5.0.

```sh
git clone https://github.com/hmziqrs/vibekit.git
cd vibekit
bun install
cp .env.example .env
bun run db:migrate
bun run dev
```

Open http://localhost:5173. The values in `.env.example` are for local use only: set your own `ORIGIN` and `BETTER_AUTH_SECRET` before you put the app online.

The database is `data/vibekit.db`. With `SMTP_URL` empty, emails print to the terminal. `bun run db:seed` adds a sample blog post and its author, an admin account `seed@vibekit.local` with no password; `bun run db:seed:clean` removes both.

## Optional services

Each one is off until its variables in `.env.example` are set.

- Stripe: to receive test webhooks locally, run `stripe listen --forward-to localhost:5173/api/billing/webhooks/stripe` and put the printed secret in `STRIPE_WEBHOOK_SECRET`.
- S3 storage: `docker compose -f docker-compose.s3.yml up -d` starts a local server. Set `S3_ENDPOINT=http://localhost:9000`, `S3_BUCKET=vibekit-media` and the keys from that file.

### Firebase Analytics

It runs only when `PUBLIC_FIREBASE_CONFIG` is set and the visitor accepts it. In the Firebase console, add a web app with Google Analytics enabled, then put its config on one line of JSON:

```sh
PUBLIC_FIREBASE_CONFIG='{"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…","measurementId":"G-…"}'
```

In Google Analytics, turn off "Page changes based on browser history events" under Enhanced measurement. The app reports page changes itself, without tokens or record ids.

## Deploy

One Linux VPS with systemd, Caddy, curl, git and Bun 1.5.0 at `/usr/local/bin/bun`. Run these steps as root.

### First install

1. Create the user and put the repository in `/opt/vibekit`:

   ```sh
   useradd --system --create-home --home-dir /home/vibekit vibekit
   git clone https://github.com/hmziqrs/vibekit.git /opt/vibekit
   chown -R vibekit:vibekit /opt/vibekit
   install -d -o vibekit -g vibekit -m 0750 /var/lib/vibekit /var/lib/vibekit/uploads /var/lib/vibekit/chunks
   install -d -o vibekit -g vibekit -m 0700 /var/lib/vibekit/backups
   ```

2. Write `/etc/vibekit/env`, owned by root with mode 0600, one `NAME=value` per line. The server refuses to start without `ORIGIN`, `BETTER_AUTH_SECRET`, `VISITOR_HASH_KEY`, `SMTP_URL` and `EMAIL_FROM`. Use `ORIGIN=https://vibekit.link`, and make each secret with `openssl rand -hex 32`.

3. Install the proxy and the units:

   ```sh
   cd /opt/vibekit
   cp deploy/Caddyfile /etc/caddy/Caddyfile
   cp deploy/vibekit.service deploy/vibekit-backup.service deploy/vibekit-backup.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl restart caddy
   deploy/deploy.sh
   systemctl enable vibekit.service
   systemctl enable --now vibekit-backup.timer
   ```

For another domain, change it in `deploy/Caddyfile` (two places), `ORIGIN`, `src/lib/site.ts` and `static/openapi.yaml` (two places). The Caddyfile turns off Caddy's admin API, so apply changes with `systemctl restart caddy`.

### Update

```sh
/opt/vibekit/deploy/deploy.sh
```

The script pulls, stops the service, installs, builds, backs up the database, migrates, starts and checks `/api/health`. The site is down while it installs and builds. If a step fails after the stop, it restores the database, the previous commit and the previous build, then starts the service again. The first run has nothing to return to, so a failure leaves the service stopped. Backups made by the script are in `/var/lib/vibekit/backups/deploy/`; the newest seven are kept.

If you copy the code with rsync, leave out `.git` and `build`. The script then skips the pull, and a rollback restores the build and database but not the source or `node_modules`.

### First admin

Register on the site and verify the email address, then run:

```sh
cd /opt/vibekit
runuser -u vibekit -- bun -e 'import { Database } from "bun:sqlite"; new Database("/var/lib/vibekit/vibekit.db").run("UPDATE user SET role = ? WHERE email = ?", ["admin", process.argv.at(-1)])' you@example.com
```

Admin pages need two-factor authentication, which you turn on in the account settings.

### Backup and restore

A timer writes `/var/lib/vibekit/backups/<date>.db` each night and keeps seven. These are on the same disk as the database, and uploads in `/var/lib/vibekit/uploads` are not included.

To restore, replace `<date>` and run:

```sh
systemctl stop vibekit
rm -f /var/lib/vibekit/vibekit.db-wal /var/lib/vibekit/vibekit.db-shm
install -o vibekit -g vibekit -m 0640 /var/lib/vibekit/backups/<date>.db /var/lib/vibekit/vibekit.db
systemctl start vibekit
```

## License

vibekit is [MIT licensed](LICENSE). The `@hmziqrs/brand-*` packages it installs are under the [hmziq Brand Kit License](https://github.com/hmziqrs/brand/blob/HEAD/LICENSE): personal use is free with a visible credit, and commercial use needs a paid license. The Hyper code in `src/lib/server/vendor/hyper/` is MIT licensed by its authors; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<details>
<summary><b>Working on this repo</b></summary>

| Command               | Does                                   |
| --------------------- | -------------------------------------- |
| `bun run dev`         | Start the dev server                   |
| `bun run build`       | Build icons and the production server  |
| `bun run lint`        | Lint                                   |
| `bun run check`       | Format, lint, type and message checks  |
| `bun run test`        | Unit and HTTP tests                    |
| `bun run test:e2e`    | Browser tests against a build          |
| `bun run db:generate` | Write a migration from the table files |
| `bun run db:migrate`  | Apply migrations                       |

`bun run start` serves the last build, and `bun run preview` builds and serves it on port 4173. The server reads these limits:

| Name                      | Meaning                                                  | Value in `.env.example` |
| ------------------------- | -------------------------------------------------------- | ----------------------- |
| `BODY_SIZE_LIMIT`         | Largest request body. Uploads need 52M.                  | `52M`                   |
| `SHUTDOWN_TIMEOUT`        | Seconds to finish running work on stop, from 1 to 25     | `25`                    |
| `CONNECTION_IDLE_TIMEOUT` | Seconds before an idle connection is closed, at most 255 | `60`                    |

`start` and `preview` set `BODY_SIZE_LIMIT` to 52M when it is unset. If you run `bun build/index.js` yourself, set it, or the server caps every request at 512K.

`bun run gate` runs every check, build and test. `bun run check:tla` checks the TLA+ models in `tla/` with [everystate](https://github.com/mattzcarey/everystate), and is part of `bun run check`. The browser tests need Chromium once: `bunx playwright install chromium`.

[AGENTS.md](AGENTS.md) maps the source folders and the rules a change has to follow.

</details>
