import { defineConfig } from "@hmziqrs/brand-check";

export default defineConfig({
  scopes: [
    {
      name: "web",
      paths: ["src"],
      html: "e2e-html",
      stylesheet: "src/app.css",
      kit: ["node_modules/@hmziqrs/brand-svelte/dist"],
      profile: "hmziq",
      enable: ["comments", "wrapper", "grey-surface", "literal-text", "rtl", "intl", "messages", "locale-links"],
      exempt: {
        "*": ["src/lib/paraglide/**", "src/lib/server/vendor/hyper/**"],
        colors: ["src/lib/server/email/**"],
        scale: ["src/lib/server/email/**", "src/lib/domains/site-index/og-rtl.server.ts"],
      },
    },
    {
      name: "repo",
      paths: ["scripts", "tests", "vite.config.ts", "drizzle.config.ts", "playwright.config.ts", "brand.config.ts"],
      rules: ["suppressions"],
      enable: ["comments"],
    },
  ],
});
