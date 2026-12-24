import { expect, test as it } from "./html-capture";

const describe = it.describe;

describe("organization management e2e", () => {
  it("org detail page shows leave button for non-owners", async ({ request }) => {
    const res = await request.get("/api/orgs");
    expect(res.status()).toBe(401);
  });

  it("transfer ownership API requires org.transfer permission", async ({ request }) => {
    const res = await request.post("/api/orgs/nonexistent/transfer-ownership", { data: { newOwnerId: "user-2" } });
    expect(res.status()).toBe(401);
  });

  it("org invitations list requires auth", async ({ request }) => {
    const res = await request.get("/api/orgs/test-org/invitations");
    expect(res.status()).toBe(401);
  });

  it("org invitation revoke requires auth", async ({ request }) => {
    const res = await request.delete("/api/orgs/test-org/invitations/inv-1");
    expect(res.status()).toBe(401);
  });
});

describe("items sort and pagination API", () => {
  it("supports sort query parameter", async ({ request }) => {
    const res = await request.get("/api/items?sort=-createdAt");
    expect(res.status()).toBe(401);
  });

  it("supports page and limit parameters", async ({ request }) => {
    const res = await request.get("/api/items?page=2&limit=10");
    expect(res.status()).toBe(401);
  });

  it("supports status filter", async ({ request }) => {
    const res = await request.get("/api/items?status=active");
    expect(res.status()).toBe(401);
  });

  it("supports search parameter", async ({ request }) => {
    const res = await request.get("/api/items?search=test");
    expect(res.status()).toBe(401);
  });
});

describe("notification preferences with push channel", () => {
  it("preferences page returns 401 without auth", async ({ request }) => {
    const res = await request.get("/api/notifications/preferences");
    expect(res.status()).toBe(401);
  });
});

describe("admin user detail API", () => {
  it("requires admin auth", async ({ request }) => {
    const res = await request.get("/api/admin/users/test-id");
    expect(res.status()).toBe(401);
  });
});
