import "dotenv/config";
import { expect, test } from "@playwright/test";
import { signIn, signUp } from "./helpers";

const ADMIN = {
  name: "Admin",
  email: process.env.ADMIN_EMAIL ?? "admin@resumo.local",
  password: process.env.ADMIN_PASSWORD ?? "",
};

test.describe("AI Gateway /admin", () => {
  test("regular users are blocked from /admin UI and /api/admin/*", async ({ page }) => {
    await signUp(page);
    await expect(page.getByRole("link", { name: "AI Gateway" })).toHaveCount(0);

    await page.goto("/admin");
    await page.waitForURL("**/dashboard");

    const res = await page.request.get("/api/admin/providers");
    expect(res.status()).toBe(403);
  });

  test("admin manages routes, providers, encrypted keys and model test probe", async ({ page }) => {
    test.skip(!ADMIN.password, "ADMIN_PASSWORD not set in .env");

    await signIn(page, ADMIN);
    await expect(page.getByRole("link", { name: "AI Gateway" }).first()).toBeVisible();
    await page.getByRole("link", { name: "AI Gateway" }).first().click();
    await page.waitForURL("**/admin");

    await expect(page.getByRole("heading", { name: "AI Gateway" })).toBeVisible();
    await expect(page.getByText("parse_resume")).toBeVisible();

    // Switch to Providers & models, create a temporary provider with an encrypted key
    await page.getByRole("tab", { name: "Providers & models" }).click();
    const slug = `e2e-prov-${Date.now().toString(36)}`;

    const created = await page.request.post("/api/admin/providers", {
      data: {
        name: slug,
        type: "openai-compatible",
        baseUrl: "http://127.0.0.1:1/v1",
        apiKey: "sk-e2e-secret-9999",
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const createdJson = (await created.json()) as { provider: { id: string; hasStoredKey: boolean; apiKeyEncrypted?: unknown } };
    expect(createdJson.provider.hasStoredKey).toBe(true);
    // Secret must never be echoed back
    expect(createdJson.provider.apiKeyEncrypted).toBeUndefined();
    expect(JSON.stringify(createdJson)).not.toContain("sk-e2e-secret");

    try {
      const modelRes = await page.request.post("/api/admin/models", {
        data: {
          providerId: createdJson.provider.id,
          model: "e2e-dummy-model",
          label: "E2E Dummy",
        },
      });
      expect(modelRes.status(), await modelRes.text()).toBe(201);
      const { model } = (await modelRes.json()) as { model: { id: string } };

      await page.reload();
      await page.getByRole("tab", { name: "Providers & models" }).click();
      await expect(page.getByText(slug)).toBeVisible();
      await expect(page.getByText("e2e-dummy-model")).toBeVisible();

      // Test model probe against closed port fails gracefully and logs the attempt
      const testRes = await page.request.post(`/api/admin/models/${model.id}/test`);
      expect(testRes.status()).toBe(200);
      const { result } = (await testRes.json()) as { result: { ok: boolean; errorCode?: string } };
      expect(result.ok).toBe(false);
      expect(result.errorCode).toBeTruthy();

      // Usage & logs tab shows the logged admin_ping call
      await page.getByRole("tab", { name: "Usage & logs" }).click();
      await page.getByRole("button", { name: "Refresh" }).click();
      await expect(page.getByText("admin_ping").first()).toBeVisible();
    } finally {
      await page.request.delete(`/api/admin/providers/${createdJson.provider.id}`);
    }
  });
});
