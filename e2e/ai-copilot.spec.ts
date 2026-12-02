import { expect, test } from "@playwright/test";
import { createResume, signUp } from "./helpers";

test.describe("Heavy AI suite (Copilot, Fix Mistakes, Bullet Generator, Build with AI)", () => {
  test("AI Copilot applies multi-action edits, Fix Mistakes repairs bullets, and blank roles generate starter bullets", async ({ page }) => {
    await signUp(page);
    const resume = await createResume(page, {
      title: "Copilot Resume",
      content: {
        header: {
          name: "Rohan Desai",
          title: "Security Engineer",
          email: "rohan@example.test",
          phone: "",
          location: "Pune",
          website: "",
          linkedin: "",
        },
        sections: [
          {
            id: "s-sum",
            type: "summary",
            title: "Summary",
            visible: true,
            items: [{ id: "i-sum", text: "Security engineer working on cloud APIs." }],
          },
          {
            id: "s-exp",
            type: "experience",
            title: "Experience",
            visible: true,
            items: [
              {
                id: "i-exp-1",
                role: "Security Engineer",
                company: "Veridian",
                location: "Pune",
                link: "",
                dateRange: { start: { year: 2022, month: 6 }, current: true },
                bullets: ["Responsible for running Burp Suite tests on APIs."],
              },
            ],
          },
        ],
      },
    });

    await page.route("**/api/ai/copilot_chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            reply: "Your experience is concrete, but the headline and bullet are passive. Apply these edits to sharpen them.",
            actions: [
              {
                kind: "update_header_title",
                sectionIndex: -1,
                itemIndex: -1,
                bulletIndex: -1,
                original: "Security Engineer",
                value: "Application Security Engineer · API & Cloud Security",
                reason: "Makes specialization immediately clear.",
              },
              {
                kind: "add_skills",
                sectionIndex: -1,
                itemIndex: -1,
                bulletIndex: -1,
                original: "",
                value: "Burp Suite, API Security",
                reason: "Surfaces skills already evidenced in your experience.",
              },
            ],
            followUpQuestions: ["How many APIs did you test at Veridian?"],
          },
          meta: { provider: "mock", model: "gemini-2.0-flash", latencyMs: 35 },
          usage: { used: 1, limit: 100 },
        }),
      });
    });

    await page.route("**/api/ai/review_resume", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            verdict: "Clean foundation; remove passive opening in Experience.",
            strengths: ["Clear role chronology"],
            issues: [
              {
                category: "concision",
                severity: "high",
                sectionIndex: 1,
                itemIndex: 0,
                kind: "bullet",
                bulletIndex: 0,
                original: "Responsible for running Burp Suite tests on APIs.",
                suggested: "Executed Burp Suite penetration tests across production APIs.",
                explanation: "Replaces passive 'Responsible for' with a direct action verb.",
              },
            ],
          },
          meta: { provider: "mock", model: "gemini-2.0-flash", latencyMs: 40 },
          usage: { used: 2, limit: 100 },
        }),
      });
    });

    await page.route("**/api/ai/generate_bullets", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {
            bullets: [
              "Built automated SAST pipelines in GitHub Actions covering [N] repositories.",
              "Triaged vulnerability reports with backend engineers to shorten remediation time by [X%].",
            ],
            metricPrompts: ["How many repositories did your SAST pipeline cover?"],
          },
          meta: { provider: "mock", model: "llama-3.1-8b-instant", latencyMs: 25 },
          usage: { used: 3, limit: 100 },
        }),
      });
    });

    await page.goto(`/resumes/${resume.id}`);

    // 1. Open AI Copilot -> ask -> apply all proposed actions
    await page.getByRole("button", { name: "AI Copilot" }).click();
    const copilot = page.getByRole("complementary", { name: "AI Resume Copilot" });
    await expect(copilot.getByText("Live diagnosis")).toBeVisible();
    await copilot.getByRole("button", { name: /Would this resume get me an interview/ }).click();
    await expect(copilot.getByText(/headline and bullet are passive/)).toBeVisible();
    await copilot.getByRole("button", { name: "Apply all" }).click();
    await expect(page.locator(".rs-doc")).toContainText("Application Security Engineer · API & Cloud Security");
    await expect(page.locator(".rs-doc")).toContainText("Burp Suite");
    await copilot.getByRole("button", { name: "Close AI Copilot" }).click();

    // 2. Whole-resume Fix Mistakes -> apply fix
    await page.getByRole("button", { name: "Fix Mistakes" }).click();
    const reviewDialog = page.getByRole("dialog", { name: "AI Fix Mistakes" });
    await reviewDialog.getByRole("button", { name: "Scan entire resume" }).click();
    await expect(reviewDialog.getByText("Executed Burp Suite penetration tests across production APIs.")).toBeVisible();
    await reviewDialog.getByRole("button", { name: "Apply fix" }).click();
    await expect(page.locator(".rs-doc")).toContainText("Executed Burp Suite penetration tests across production APIs.");
    await reviewDialog.getByRole("button", { name: "Close Fix Mistakes panel" }).click();

    // 3. Add a blank role -> Generate bullets with AI -> Add all
    await page.getByRole("button", { name: "Add role" }).click();
    await page.getByRole("button", { name: "Generate bullets with AI" }).first().click();
    await page.getByRole("button", { name: "Draft bullets" }).click();
    await expect(page.getByText(/Built automated SAST pipelines/)).toBeVisible();
    await page.getByRole("button", { name: "Add all" }).click();
    await expect(page.locator(".rs-doc")).toContainText("Built automated SAST pipelines in GitHub Actions");
  });

  test("/import Build with AI tab generates a full draft from rough notes", async ({ page }) => {
    await signUp(page);

    await page.route("**/api/ai/build_from_prompt", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          output: {},
          normalized: {
            content: {
              header: {
                name: "Neha Kulkarni",
                title: "Full-Stack TypeScript Engineer",
                email: "",
                phone: "",
                location: "Bengaluru",
                website: "",
                linkedin: "",
              },
              sections: [
                {
                  id: "s-1",
                  type: "summary",
                  title: "Summary",
                  visible: true,
                  items: [{ id: "i-1", text: "Full-stack engineer building Next.js and PostgreSQL SaaS platforms." }],
                },
              ],
            },
            warnings: ["Add your email address in the header."],
          },
          meta: { provider: "mock", model: "gemini-2.0-flash", latencyMs: 48, costUsd: 0.0002 },
        }),
      });
    });

    await page.goto("/import");
    await page.getByRole("tab", { name: "Build with AI" }).click();
    await page.getByLabel("Target role").fill("Full-Stack TypeScript Engineer");
    await page
      .getByLabel(/Your work history/)
      .fill("I am Neha Kulkarni from Bengaluru. 4 years building Next.js and PostgreSQL SaaS apps.");
    await page.getByRole("button", { name: "Generate resume draft" }).click();

    await expect(page.getByRole("heading", { name: "Review your import" })).toBeVisible();
    await expect(page.locator("#hdr-name")).toHaveValue("Neha Kulkarni");
    await expect(page.getByText("Add your email address in the header.")).toBeVisible();
  });
});
