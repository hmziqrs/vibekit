import { hmziq } from "@hmziqrs/brand-core/presets/hmziq";
import { defineSite } from "@hmziqrs/brand-core/site";

const pages = [
  { label: "Features", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
];

export default defineSite({
  preset: hmziq,
  id: "vibekit",
  url: "https://vibekit.link",
  trailingSlash: "never",
  name: "Vibekit",
  description: "Open-source SvelteKit SaaS starter on Bun.",
  wordmark: "vk",
  theme: { default: "dark" },
  firebase: false,
  credit: true,
  copyright: { holder: "Vibekit" },
  family: { title: "More from hmziq", sites: [] },
  socials: [{ platform: "github", href: "https://github.com/hmziqrs/vibekit" }],
  nav: pages,
  footer: {
    variant: "columns",
    command: "git clone https://github.com/hmziqrs/vibekit.git",
    columns: [
      { title: "Product", links: pages },
      {
        title: "Resources",
        links: [
          { label: "GitHub", href: "https://github.com/hmziqrs/vibekit" },
          { label: "Support", href: "/contact" },
        ],
      },
      {
        title: "Legal",
        links: [
          { label: "Privacy Policy", href: "/privacy" },
          { label: "Terms of Service", href: "/terms" },
        ],
      },
    ],
  },
  feeds: { rss: "/blog/feed.xml" },
  sitemap: "/sitemap-index.xml",
  icons: true,
  og: { image: { src: "/og.png", width: 1200, height: 630, alt: "Vibekit" } },
});
