import { expect, type Page } from "@playwright/test";

export type TestUser = { name: string; email: string; password: string };

let counter = 0;

/** A fresh account per test — never reuses one, so the free-plan limits never interfere. */
export function uniqueUser(): TestUser {
  counter += 1;
  const stamp = `${Date.now().toString(36)}${counter}`;
  return { name: "E2E Tester", email: `e2e-${stamp}@example.test`, password: "E2e-Strong-Pass-123" };
}

export async function signUp(page: Page, user = uniqueUser()): Promise<TestUser> {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(user.name);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { name: "Your resumes" })).toBeVisible();
  return user;
}

export async function signIn(page: Page, user: TestUser) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

/** Creates a resume through the API using the browser session's cookies. */
export async function createResume(page: Page, body: Record<string, unknown> = {}) {
  const response = await page.request.post("/api/resumes", { data: body });
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { resume: { id: string; version: number } }).resume;
}

export async function patchResume(page: Page, id: string, version: number, patch: Record<string, unknown>) {
  const response = await page.request.patch(`/api/resumes/${id}`, { data: { version, ...patch } });
  expect(response.status(), await response.text()).toBe(200);
  return ((await response.json()) as { resume: { version: number } }).resume;
}
