import { expect, test } from "@playwright/test";
import { createResume, signUp } from "./helpers";

test.describe("ATS check and tailoring", () => {
  test("scores against a pasted JD and applies keyword + bullet tailoring suggestions live", async ({ page }) => {
    await signUp(page);
    const resume = await createResume(page, {
      title: "AppSec Resume",
      content: {
        header: {
          name: "Priya Nair",
          title: "Application Security Engineer",
          email: "priya@example.test",
          phone: "",
          location: "Bengaluru",
          website: "",
          linkedin: "",
        },
        sections: [
          {
            id: "s-exp",
            type: "experience",
            title: "Experience",
            visible: true,
            items: [
              {
                id: "i-exp-1",
                role: "Security Engineer",
                company: "Aegis Cloud",
                location: "Bengaluru",
                link: "",
                dateRange: { start: { year: 2023, month: 3 }, current: true },
                bullets: ["Built dependency scanning gates in GitHub Actions, cutting critical bugs by 65%."],
              },
            ],
          },
          {
            id: "s-skills",
            type: "skills",
            title: "Skills",
            visible: true,
            items: [{ id: "i-sk-1", label: "Security", skills: ["Application Security", "GitHub Actions"] }],
          },
        ],
      },
    });

    await page.route("**/api/ai/tailor", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            suggestions: [
              {
                sectionIndex: 0,
                itemIndex: 0,
                kind: "bullet",
                bulletIndex: 0,
                original: "Built dependency scanning gates in GitHub Actions, cutting critical bugs by 65%.",
                suggested: "Built automated SAST and SCA dependency scanning CI/CD gates in GitHub Actions, cutting critical bugs by 65%.",
                reason: "Surfaces SAST, SCA and CI/CD keywords from the job description.",
              },
            ],
          },
          meta: { provider: "mock", model: "small-model", latencyMs: 31 },
        }),
      });
    });

    await page.goto(`/resumes/${resume.id}`);
    await page.getByRole("button", { name: "ATS & Tailor" }).click();
    const dialog = page.getByRole("dialog", { name: "ATS and Tailor" });

    await dialog.getByLabel("Target job description").fill(
      "Hiring an Application Security Engineer for CI/CD, GitHub Actions, SAST, SCA, and Terraform security controls.",
    );

    const scoreBefore = Number(await dialog.getByTestId("ats-score").textContent());
    expect(scoreBefore).toBeGreaterThan(0);
    await expect(dialog.getByText("Missing keywords")).toBeVisible();

    // One-click add missing keyword Terraform to Skills
    await dialog.getByRole("button", { name: "Add Terraform to Skills" }).click();
    await expect(page.locator(".rs-doc")).toContainText("Terraform");

    // Run AI tailor and apply bullet rewrite
    await dialog.getByRole("button", { name: "Tailor bullets with AI" }).click();
    await expect(dialog.getByText(/SAST and SCA dependency scanning/)).toBeVisible();
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.locator(".rs-doc")).toContainText("automated SAST and SCA dependency scanning CI/CD gates");

    const scoreAfter = Number(await dialog.getByTestId("ats-score").textContent());
    expect(scoreAfter).toBeGreaterThan(scoreBefore);
  });
});
