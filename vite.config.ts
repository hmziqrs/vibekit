import adapter from "@sveltejs/adapter-bun";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { brandI18n, brandLucide, brandTextures } from "@hmziqrs/brand-core/vite";
import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: { exclude: ["better-auth", "@better-auth/core"] },
  build: {
    // why: below Chrome 120, Lightning CSS rewrites :dir(rtl) to :lang(), which also matches dir="ltr" elements on Urdu pages.
    cssTarget: ["chrome120", "safari16.4", "firefox120"],
    assetsInlineLimit: (path) => (path.endsWith(".woff2") || path.endsWith(".woff") ? false : undefined),
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (/@tanstack\/svelte-(query|form)/.test(id)) return "vendor-tanstack";
          if (/@tiptap\/(core|starter-kit|extension-image)/.test(id)) return "vendor-tiptap";
          return undefined;
        },
      },
    },
  },
  ssr: {
    external: ["@resvg/resvg-js", "bun:sqlite", "drizzle-orm/bun-sqlite", "better-auth", "@better-auth/core"],
    noExternal: ["bits-ui", "svelte-sonner", "@hmziqrs/brand-core"],
  },
  plugins: [
    tailwindcss({ optimize: false }),
    brandI18n({ sources: false }),
    brandLucide({ packages: ["@lucide/svelte"] }),
    brandTextures(),
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) => (filename.split(/[/\\]/).includes("node_modules") ? undefined : true),
      },
      adapter: adapter(),
      paths: { relative: false },
      csrf: { trustedOrigins: ["*"] },
      csp: {
        mode: "auto",
        directives: {
          "base-uri": ["self"],
          "connect-src": [
            "self",
            "https://api.stripe.com",
            "https://*.stripe.com",
            "https://firebase.googleapis.com",
            "https://firebaseinstallations.googleapis.com",
            "https://www.googletagmanager.com",
            "https://*.google-analytics.com",
            "https://*.analytics.google.com",
            "https://analytics.google.com",
          ],
          "default-src": ["self"],
          "font-src": ["self", "https://cdn.jsdelivr.net"],
          "form-action": ["self"],
          "frame-ancestors": ["none"],
          "frame-src": ["https://js.stripe.com", "https://hooks.stripe.com"],
          "img-src": ["self", "data:", "blob:", "https:"],
          "object-src": ["none"],
          "script-src": ["self", "https://cdn.jsdelivr.net", "https://www.googletagmanager.com"],
          "style-src": ["self", "unsafe-inline"],
        },
      },
      prerender: {
        handleHttpError: ({ referrer, message }) => {
          if (referrer === "/" && message.startsWith("404")) return;
          throw new Error(message);
        },
      },
    }),
  ],
});
