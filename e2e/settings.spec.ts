import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test.describe("SaaS landing, usage & email verification", () => {
  test("landing page renders free tier highlights and CTAs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Your LinkedIn profile/ })).toBeVisible();
    await expect(page.getByText("Free plan included")).toBeVisible();
    await expect(page.getByRole("link", { name: "Build my resume free" })).toBeVisible();
  });

  test("user views usage quotas and verifies email in dev mode", async ({ page }) => {
    const user = await signUp(page);

    await page.getByRole("link", { name: "Usage" }).first().click();
    await page.waitForURL("**/settings");
    await expect(page.getByRole("heading", { name: "Usage & account" })).toBeVisible();
    await expect(page.getByText("0 / 100")).toBeVisible();
    await expect(page.getByText("0 / 3")).toBeVisible();
    await expect(page.getByText(user.email).first()).toBeVisible();
    await expect(page.getByText("Unverified")).toBeVisible();

    await page.getByRole("button", { name: "Verify email address" }).click();
    const verifyLink = page.getByRole("link", { name: "Confirm email verification now" });
    await expect(verifyLink).toBeVisible();
    await verifyLink.click();

    await page.waitForURL("**/settings?verified=1");
    await expect(page.getByText("Your email address is verified.")).toBeVisible();
    await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  });
});
