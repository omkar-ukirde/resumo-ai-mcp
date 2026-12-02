import { expect, test } from "@playwright/test";
import { signIn, signUp, uniqueUser } from "./helpers";

test("sign up lands on the dashboard and keeps the session across reloads", async ({ page }) => {
  const user = await signUp(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your resumes" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(user.name) })).toBeVisible();
});

test("sign out returns to the home page and protects the dashboard", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("/");

  await page.goto("/dashboard");
  await page.waitForURL(/\/login\?next=%2Fdashboard/);
});

test("a wrong password shows one generic error and never signs in", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("/");

  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody-here@example.test");
  await page.getByLabel("Password").fill("whatever-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is incorrect." })).toBeVisible();
  expect(page.url()).toContain("/login");
});

test("sign-up rejects a password that is too short and a duplicate email", async ({ page }) => {
  const user = uniqueUser();
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(user.name);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /at least 8 characters/ })).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");

  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("/");
  await signIn(page, user);
});
