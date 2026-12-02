import { expect, test } from "@playwright/test";
import { createResume, signUp } from "./helpers";

test.describe("AI writing assistant", () => {
  test("drafts summary, improves bullets with diff apply, and generates a cover letter", async ({ page }) => {
    await signUp(page);
    const resume = await createResume(page, { title: "Assistant Test Resume" });

    await page.route("**/api/ai/generate_summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            paragraphs: ["Security engineer with 6 years securing APIs and cloud infrastructure."],
            questions: ["How many services were in scope?"],
          },
          meta: { provider: "mock", model: "small-model", latencyMs: 42 },
          usage: { used: 1, limit: 20 },
        }),
      });
    });

    await page.route("**/api/ai/improve_bullets", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            bullets: [
              {
                original: "Responsible for testing payment APIs.",
                improved: "Executed penetration tests across core payment APIs.",
              },
            ],
          },
          meta: { provider: "mock", model: "small-model", latencyMs: 38 },
          usage: { used: 2, limit: 20 },
        }),
      });
    });

    await page.route("**/api/ai/cover_letter", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            greeting: "Dear Hiring Manager",
            paragraphs: [
              "My experience testing payment APIs matches Veridian Payments' security needs.",
              "I bring hands-on threat modeling and automated CI/CD gates.",
            ],
            closing: "Sincerely",
          },
          meta: { provider: "mock", model: "small-model", latencyMs: 55 },
          usage: { used: 3, limit: 20 },
        }),
      });
    });

    await page.goto(`/resumes/${resume.id}`);

    // 1. Summary assistant -> apply
    await page.getByRole("button", { name: "Draft summary with AI" }).click();
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.getByText("How many services were in scope?")).toBeVisible();
    await page.getByRole("button", { name: "Apply summary" }).click();
    await expect(page.locator(".rs-doc")).toContainText("Security engineer with 6 years securing APIs");

    // 2. Add a role + bullet on experience -> improve -> apply
    await page.getByRole("button", { name: "Add role" }).click();
    const bulletField = page.getByLabel("Achievements — one per line").first();
    await bulletField.fill("Responsible for testing payment APIs.");
    await page.getByRole("button", { name: "Improve bullets with AI" }).first().click();
    await expect(page.getByText("Executed penetration tests across core payment APIs.")).toBeVisible();
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.locator(".rs-doc")).toContainText("Executed penetration tests across core payment APIs.");

    // 3. Cover letter dialog
    await page.getByRole("button", { name: "Cover letter" }).click();
    const dialog = page.getByRole("dialog", { name: "Cover letter" });
    await dialog.getByLabel("Company").fill("Veridian Payments");
    await dialog.getByLabel("Job description").fill("Hiring a Security Engineer for payment APIs.");
    await dialog.getByRole("button", { name: "Generate cover letter" }).click();
    await expect(dialog.getByLabel("Generated cover letter")).toContainText("Dear Hiring Manager,");
    await expect(dialog.getByLabel("Generated cover letter")).toContainText("Veridian Payments");
  });
});
