# Changelog

Notable changes to this project. Format: Keep a Changelog.

## [Unreleased]

### Added

- Page views are counted with Firebase Analytics once a visitor accepts. Set `PUBLIC_FIREBASE_CONFIG` to turn it on.
- The daily cleanup deletes abandoned uploads, and sign-in attempts older than 30 days.
- MIT licence. The brand kit packages keep their own licence.
- `/llms.txt`, and links between the English and Urdu versions of each page for search engines.
- Page titles in the app and the admin area.

### Changed

- Brand kit 0.7.0, and type checks on TypeScript 7.1.
- The API reference loads only when its tab opens, from a pinned version.
- `robots.txt` blocks `/app`, `/admin` and `/api`. The sitemaps list Urdu pages and tag pages, and leave out posts whose canonical address is on another site.

### Fixed

- A missing script file is no longer cached for a year.

### Removed

- Files, exports, packages and text that nothing used.

## [0.1.0] - 2026-12-22

### Added

- First release: Hyper API on Bun, Drizzle on bun:sqlite, hmziq brand kit.
