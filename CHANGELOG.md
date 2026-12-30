# Changelog

Notable changes to this project. Format: Keep a Changelog.

## [Unreleased]

### Added

- Page views are counted with Firebase Analytics once a visitor accepts. Set `PUBLIC_FIREBASE_CONFIG` to turn it on.
- The daily cleanup deletes abandoned uploads, and sign-in attempts older than 30 days.
- MIT licence. The brand kit packages keep their own licence.
- `/feed.xml` leads to the blog feed.
- `/llms.txt`, and links between the English and Urdu versions of each page for search engines.
- Page titles in the app and the admin area.
- Markdown and plain-text copies of blog posts and of the terms, privacy, about, changelog and automation pages. Add `.md` or `.txt` to the address.
- A social card for each post, tag, section, series and author page.
- Urdu social cards for Urdu pages. A blog post keeps its own card, in the language it is written in.
- Structured data on the home page and on posts.
- `/llms.txt` lists published posts. The blog sitemap lists sections, series and authors, and leaves out tags with no published post.

### Changed

- Brand kit 0.7.1, and type checks on TypeScript 7.1.
- Better Auth 1.7.32, which closes published security advisories. `bun run db:migrate` drops the `account.issuer` column, which it no longer uses.
- Public pages no longer load the login client and the query library up front.
- The interface says "log in" everywhere.
- The API reference loads only when its tab opens, from a pinned version.
- `robots.txt` blocks `/app`, `/admin` and `/api`. The sitemaps list Urdu pages and tag pages, and leave out posts that set a canonical address.

### Fixed

- `/cdn/blog` keeps up to 64 MB of resized images in memory, so a repeated address is not resized again.
- The newsletter confirm and unsubscribe pages are in Urdu for readers who subscribed from an Urdu page.
- Image resizing on `/cdn/blog` and `/api/image` is limited to a fixed set of sizes. `w` and `h` round up to 320, 640, 960, 1280 or 1920, and `q` is ignored. Existing image addresses still load.
- Notifications about organizations and comments are in Urdu under `/ur`.
- The privacy page lists what the app stores.
- The browser tab shows the query on the search page.
- A missing script file is no longer cached for a year.
- The page header fits on phones. The phone menu has the log-in link.
- Search finds the sample post after `bun run db:seed`.
- Link previews show `&` and quotes as written, and load images with a query string.
- A page number too large for the database shows the first page. Before, it was a server error.
- `deploy/deploy.sh` keeps the live database when the backup cannot be copied back.
- Form errors and refused sign-ins under `/ur` are in Urdu.
- The two-factor settings say when the status fails to load. Before, they offered to turn it on again.
- Posts written in the editor show as formatted text on the blog, in the preview and in search. Before, readers saw the saved JSON.
- Admin and app pages under `/ur`, and addresses with encoded letters, are checked for sign-in and role like the plain ones. Before, their data could be read without signing in.
- Links, redirects and the app menus keep the visitor in Urdu.
- The API key form and the docs list only the scopes that open a route. The API still accepts the blog and teams scopes.
- Buttons in billing and welcome emails link to the full address.
- Settings pages say when accounts, passkeys, sessions or activity fail to load.
- The API reference lists the query parameters of the endpoints it covers.

### Removed

- Files, exports, packages and text that nothing used.

## [0.1.0] - 2026-12-22

### Added

- First release: Hyper API on Bun, Drizzle on bun:sqlite, hmziq brand kit.
