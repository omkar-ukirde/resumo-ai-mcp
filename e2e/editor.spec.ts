import { expect, test } from "@playwright/test";
import { createResume, patchResume, signUp } from "./helpers";

test("create, edit, autosave, reload, rename, duplicate and delete a resume", async ({ page }) => {
  await signUp(page);
  const resume = await createResume(page);
  await page.goto(`/resumes/${resume.id}`);

  // Header
  await page.getByLabel("Full name").fill("Omkar Ukirde");
  await page.getByLabel("Headline").fill("Offensive AI Security");
  await page.getByLabel("Email", { exact: true }).fill("ukirdeom@gmail.com");
  await page.getByLabel("LinkedIn").fill("linkedin.com/in/omkar-ukirde007");

  // Summary
  await page.getByLabel("Summary", { exact: true }).fill("OSCP certified security professional with 7+ years of experience.");

  // A role with dates and bullets
  await page.getByRole("button", { name: "Add role" }).click();
  await page.getByLabel("Role", { exact: true }).fill("Senior Security Consultant");
  await page.getByLabel("Company", { exact: true }).fill("Payatu");
  await page.getByLabel("Start month").selectOption({ label: "Mar" });
  await page.getByLabel("Start year").fill("2026");
  await page.getByLabel("Currently").check();
  await page.getByLabel("Achievements — one per line").fill("Led AI red teaming.\nBuilt agentic pentest pipelines.");

  // Skills group with tags
  await page.getByRole("button", { name: "Add skill group" }).click();
  await page.getByLabel("Group name").fill("AI Security");
  const skillInput = page.getByLabel(/Skills — press Enter/);
  await skillInput.fill("AI Red Teaming");
  await skillInput.press("Enter");
  await skillInput.fill("LLM Security");
  await skillInput.press("Enter");

  // The live preview reflects every edit (the skills label's ":" is CSS content, so check the parts)
  const preview = page.locator(".rs-doc");
  await expect(preview.getByRole("heading", { level: 1, name: "Omkar Ukirde" })).toBeVisible();
  await expect(preview.getByText("Mar 2026 – Present")).toBeVisible();
  await expect(preview.locator(".rs-skill-label", { hasText: "AI Security" })).toBeVisible();
  await expect(preview.locator(".rs-skill-list", { hasText: "AI Red Teaming, LLM Security" })).toBeVisible();

  // Autosave reports success
  await expect(page.getByRole("status").filter({ hasText: /Saved/ })).toBeVisible({ timeout: 10_000 });

  // Everything survives a full reload
  await page.reload();
  await expect(page.getByLabel("Full name")).toHaveValue("Omkar Ukirde");
  await expect(page.getByLabel("Role", { exact: true })).toHaveValue("Senior Security Consultant");
  await expect(page.getByText("Mar 2026 – Present").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove AI Red Teaming" })).toBeVisible();

  // Rename from the toolbar, then check the dashboard
  await page.getByLabel("Resume title").fill("Omkar — Master resume");
  await page.getByRole("link", { name: "Resumes" }).click();
  await expect(page.getByRole("link", { name: /Omkar — Master resume/ })).toBeVisible();

  // Duplicate from the dashboard card → the copy opens in the editor
  await page.getByRole("button", { name: "Actions for Omkar — Master resume" }).click();
  const [dupResponse] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/duplicate") && r.request().method() === "POST"),
    page.getByRole("menuitem", { name: "Duplicate" }).click(),
  ]);
  expect(dupResponse.status()).toBe(201);
  const copy = ((await dupResponse.json()) as { resume: { id: string; title: string } }).resume;
  expect(copy.title).toBe("Omkar — Master resume (copy)");
  await expect(page).toHaveURL(new RegExp(`/resumes/${copy.id}$`));
  await expect(page.getByRole("textbox", { name: "Resume title" })).toHaveValue("Omkar — Master resume (copy)");

  // Delete the copy from its card menu; the original stays
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Actions for Omkar — Master resume (copy)" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete resume" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("link", { name: /Omkar — Master resume \(copy\)/ })).toHaveCount(0);
  await expect(page.getByText("1 of 3 on the free plan")).toBeVisible();
});

test("a stale version is rejected so two tabs cannot overwrite each other silently", async ({ page }) => {
  await signUp(page);
  const resume = await createResume(page, { title: "Concurrency" });
  const first = await patchResume(page, resume.id, resume.version, { title: "Edited by tab A" });
  expect(first.version).toBe(resume.version + 1);

  const stale = await page.request.patch(`/api/resumes/${resume.id}`, { data: { version: resume.version, title: "Edited by tab B" } });
  expect(stale.status()).toBe(409);
  const body = (await stale.json()) as { error: { code: string; details: { currentVersion: number } } };
  expect(body.error.code).toBe("version_conflict");
  expect(body.error.details.currentVersion).toBe(first.version);

  const current = await (await page.request.get(`/api/resumes/${resume.id}`)).json();
  expect(current.resume.title).toBe("Edited by tab A");
});

test("one user cannot read or change another user's resume", async ({ browser }) => {
  const a = await browser.newContext();
  const pageA = await a.newPage();
  await signUp(pageA);
  const resume = await createResume(pageA, { title: "Private" });

  const b = await browser.newContext();
  const pageB = await b.newPage();
  await signUp(pageB);

  const read = await pageB.request.get(`/api/resumes/${resume.id}`);
  expect(read.status()).toBe(404);
  const write = await pageB.request.patch(`/api/resumes/${resume.id}`, { data: { version: resume.version, title: "Hijacked" } });
  expect(write.status()).toBe(404);
  const del = await pageB.request.delete(`/api/resumes/${resume.id}`);
  expect(del.status()).toBe(404);

  const still = await (await pageA.request.get(`/api/resumes/${resume.id}`)).json();
  expect(still.resume.title).toBe("Private");

  await a.close();
  await b.close();
});
