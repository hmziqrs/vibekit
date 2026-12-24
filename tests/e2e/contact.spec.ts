import { expect, test } from "./html-capture";

test.describe("contact form", () => {
  test("submit valid form shows success message", async ({ page }) => {
    await page.goto("/contact", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: /contact/i })).toBeVisible();

    await page.getByRole("textbox", { name: "Name" }).fill("Test User");
    await page.getByRole("textbox", { exact: true, name: "Email" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "Subject" }).fill("Test inquiry");
    await page.getByRole("textbox", { name: "Message" }).fill("This is a test message from the E2E suite.");
    await page.getByRole("button", { name: "Send message" }).click();

    await expect(page.getByText("Message sent!")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Thank you for reaching out.")).toBeVisible();
  });

  test("empty submit shows validation errors", async ({ page }) => {
    await page.goto("/contact", { waitUntil: "load" });
    await page.getByRole("button", { name: "Send message" }).click();

    await expect(page.getByText("Name is required")).toBeVisible();
    await expect(page.getByText("Please enter a valid email address")).toBeVisible();
    await expect(page.getByText("Subject is required")).toBeVisible();
    await expect(page.getByText("Message must be at least 10 characters")).toBeVisible();
  });
});
