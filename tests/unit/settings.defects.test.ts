import { describe, expect, it } from "bun:test";

const source = () =>
  Bun.file(new URL("../../src/routes/(app)/_settings/two-factor-setup.svelte", import.meta.url)).text();

describe("two-factor setup", () => {
  it("submits the code field on Enter", async () => {
    const forms = (await source()).match(/<form[\s\S]*?<\/form>/g) ?? [];
    const form = forms.find((candidate) => candidate.includes("bind:value={verifyCode}")) ?? "";

    expect(form).toContain("onsubmit={submitVerification}");
    expect(form).toMatch(/<Button type="submit"/);
  });
});
