import { isHttpError } from "@sveltejs/kit";
import { describe, expect, it } from "bun:test";

import { aboutContent } from "#lib/domains/site-index/about.ts";
import { textTwin, textTwinParams } from "#lib/domains/site-index/text-pages.server.ts";
import { terms_accept_body } from "#lib/paraglide/messages/terms_accept_body.js";
import { terms_contact_body } from "#lib/paraglide/messages/terms_contact_body.js";
import { terms_liability_body } from "#lib/paraglide/messages/terms_liability_body.js";
import { terms_service_body } from "#lib/paraglide/messages/terms_service_body.js";
import { terms_user_body } from "#lib/paraglide/messages/terms_user_body.js";
import { changelog } from "#lib/release.ts";
import { blogPost, user } from "#lib/server/db/tables/index.ts";
import { params } from "#src/params.ts";
import { load } from "#src/routes/(blog)/blog/[slug]/+page.server.ts";
import { GET as postMarkdown } from "#src/routes/(blog)/blog/[slug].md/+server.ts";
import { GET as postText } from "#src/routes/(blog)/blog/[slug].txt/+server.ts";
import { GET as pageTwin } from "#src/routes/[...page=textPage].md/+server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const document = JSON.stringify({
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Tide_table" }] },
    { type: "paragraph", content: [{ type: "text", text: "a * b * c", marks: [{ type: "bold" }] }] },
  ],
});

const db = createTestDb();
db.insert(user).values({ id: "author", name: "Ann", email: "ann@example.test" }).run();
const base = { authorId: "author", status: "published" as const, publishedAt: new Date("2026-01-02T00:00:00Z") };
db.insert(blogPost)
  .values([
    { ...base, id: "md", slug: "written", title: "Harbour *lights*", excerpt: "- At night", contentBody: "**Bold**" },
    { ...base, id: "doc", slug: "edited", title: "Tides", contentBody: document },
    { ...base, id: "draft", slug: "draft", title: "Draft", status: "draft" },
    { ...base, id: "gone", slug: "deleted", title: "Deleted", deletedAt: new Date() },
  ])
  .run();

type Handler = (event: never) => Response | Promise<Response>;

const post = (handler: Handler, slug: string) => handler({ locals: { deps: { db } }, params: { slug } } as never);

async function statusOf(run: () => Response | Promise<Response>): Promise<number> {
  try {
    return (await run()).status;
  } catch (error) {
    if (isHttpError(error)) return error.status;
    throw error;
  }
}

const lines = (...parts: string[]) => `${parts.join("\n\n")}\n`;

describe("blog post twins", () => {
  it("serves a Markdown body as stored", async () => {
    const response = await post(postMarkdown, "written");
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300, stale-while-revalidate=60");
    expect(await response.text()).toBe(
      lines(
        "<!-- generated-from: https://vibekit.link/blog/written -->",
        "# Harbour \\*lights\\*",
        "\\- At night",
        "**Bold**",
        "---",
        "More from Vibekit",
        "- [Vibekit](https://vibekit.link/)",
      ),
    );
  });

  it("writes an editor document as Markdown, never as JSON", async () => {
    expect(await (await post(postMarkdown, "edited")).text()).toBe(
      lines(
        "<!-- generated-from: https://vibekit.link/blog/edited -->",
        "# Tides",
        "## Tide\\_table",
        "**a \\* b \\* c**",
        "---",
        "More from Vibekit",
        "- [Vibekit](https://vibekit.link/)",
      ),
    );
  });

  it("serves plain text with the punctuation the author typed", async () => {
    const response = await post(postText, "edited");
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe(
      "Tides\nTide_table\n\na * b * c\n\nMore from Vibekit\nVibekit (https://vibekit.link/)\n",
    );
    expect(await (await post(postText, "written")).text()).toBe(
      "Harbour *lights*\n\n- At night\n\nBold\n\nMore from Vibekit\nVibekit (https://vibekit.link/)\n",
    );
  });

  it.each(["draft", "deleted", "missing"])("answers 404 for the %s post", async (slug) => {
    expect(await statusOf(() => post(postMarkdown, slug))).toBe(404);
    expect(await statusOf(() => post(postText, slug))).toBe(404);
  });

  it("is linked from the post page", async () => {
    const data = (await load({
      locals: { deps: { db } },
      params: { slug: "written" },
      url: new URL("https://vibekit.link/blog/written"),
    } as never)) as { head: { twins: unknown } };
    expect(data.head.twins).toEqual({ md: "/blog/written.md", txt: "/blog/written.txt" });
  });
});

const terms = { locale: "en" as const, termsVersion: "7" };

describe("text page twins", () => {
  it("prerenders each page in the languages it is written in", () => {
    expect(textTwinParams().map(({ page }) => page)).toEqual([
      "docs/automation",
      "ur/docs/automation",
      "about",
      "ur/about",
      "changelog",
      "privacy",
      "ur/privacy",
      "terms",
      "ur/terms",
    ]);
  });

  it("matches only pages that have a copy", () => {
    const accepts = (value: string) => params.textPage["~standard"].validate(value);
    expect(accepts("docs/automation")).toEqual({ value: "docs/automation" });
    expect(accepts("pricing")).toHaveProperty("issues");
    expect(accepts("app/items")).toHaveProperty("issues");
  });

  it("writes the terms from the messages the page shows", async () => {
    expect(await textTwin("md", "/terms", terms).text()).toBe(
      lines(
        "<!-- generated-from: https://vibekit.link/terms -->",
        "# Terms of Service",
        "The rules for using Vibekit.",
        "Version 7.",
        "Last updated May 2026",
        "## Acceptance",
        terms_accept_body(),
        "## Service Description",
        terms_service_body(),
        "## User Responsibilities",
        terms_user_body(),
        "## Limitation of Liability",
        terms_liability_body(),
        "## Contact",
        terms_contact_body(),
        "---",
        "More from Vibekit",
        "- [Vibekit](https://vibekit.link/)",
      ),
    );
  });

  it("writes the Urdu page in Urdu under its Urdu address", async () => {
    const about = aboutContent({ locale: "ur" });
    const body = await textTwin("md", "/about", { ...terms, locale: "ur" }).text();
    expect(body.split("\n\n").slice(0, 2)).toEqual([
      "<!-- generated-from: https://vibekit.link/ur/about -->",
      "# Vibekit کے بارے میں",
    ]);
    expect(body.split("\n\n")[3]).toBe(about.mission);
  });

  it("serves the releases the changelog page shows", async () => {
    const response = await pageTwin({ params: { page: "changelog" } } as never);
    const body = await response.text();
    expect(body).not.toContain("Unreleased");
    expect(body).toBe(
      lines(
        "<!-- generated-from: https://vibekit.link/changelog -->",
        "# Changelog",
        "Changes to Vibekit, release by release.",
        changelog.slice(changelog.indexOf("## [0.")).trim(),
        "---",
        "More from Vibekit",
        "- [Vibekit](https://vibekit.link/)",
      ),
    );
  });

  it.each<[string, "en" | "ur"]>([
    ["/changelog", "ur"],
    ["/pricing", "en"],
  ])("answers 404 for %s in %s", async (path, locale) => {
    expect(await statusOf(() => textTwin("txt", path, { ...terms, locale }))).toBe(404);
  });
});
