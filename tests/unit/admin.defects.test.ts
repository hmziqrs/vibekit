import { admin, createPost } from "#root/tests/http/blog-client.ts";
import { deps } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { uploadImage } from "#lib/editor/utils/upload-image.ts";
import { auditLog } from "#lib/server/db/tables/index.ts";
import { variantSplitProblem } from "#lib/domains/experiments/contract.ts";
import { errorText, send } from "#src/routes/(admin)/_admin/api.ts";
import { addVariant, defaultVariants } from "#src/routes/(admin)/_admin/variants.ts";
import { load as auditPage } from "#src/routes/(admin)/admin/audit/+page.server.ts";
import { load as previewPage } from "#src/routes/(admin)/admin/blog/[id]/preview/+page.server.ts";

function envelope(message: string, details?: unknown): Response {
  return Response.json({ error: { code: "bad_request", details, message, status: 400 } }, { status: 400 });
}

async function answering<T>(response: Response, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(response)) as unknown as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}

describe("admin defects", () => {
  it("c:B53 reads the message out of the API error envelope", async () => {
    await expect(answering(envelope("Slug is taken"), () => send("/api/blog", "POST", "fallback", {}))).rejects.toThrow(
      "Slug is taken",
    );
    expect(errorText({ error: { details: [{ message: "Too long" }], message: "Validation failed" } }, "x")).toBe(
      "Too long",
    );
    expect(errorText(null, "fallback")).toBe("fallback");
  });

  it("c:B53 reports the envelope message for a failed editor image upload", async () => {
    await expect(
      answering(envelope("File type not allowed"), () => uploadImage(new File(["x"], "a.png"))),
    ).rejects.toThrow("File type not allowed");
  });

  it("b:B23 gives the preview page the draft itself", async () => {
    const { id } = await createPost(admin(), { title: "Unpublished tide table" });
    const data = await previewPage({ locals: { deps }, params: { id } } as never);
    expect(data).toMatchObject({ post: { id, status: "draft", title: "Unpublished tide table" } });
  });

  it("b:B40 treats a wildcard in the audit filter as text", async () => {
    deps.db
      .insert(auditLog)
      .values({ action: "quay.create", entityId: "1", entityType: "item", id: "audit-wildcard" })
      .run();
    const filtered = async (action: string) => {
      const url = new URL(`http://localhost/admin/audit?action=${encodeURIComponent(action)}`);
      return (await auditPage({ locals: { deps }, url } as never)) as { total: number };
    };
    expect((await filtered("quay.create")).total).toBe(1);
    expect((await filtered("quay%create")).total).toBe(0);
  });

  it("c:B35 keeps the traffic split at 100 when a variant is added", () => {
    let variants = defaultVariants();
    for (let count = variants.length; count < 7; count += 1) {
      variants = addVariant(variants);
      expect(variantSplitProblem(variants)).toBeNull();
    }
  });
});
