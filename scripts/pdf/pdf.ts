/**
 * PDF helpers for the ATS readability test: print a resume route to PDF with headless
 * Chromium and extract its text in reading order (what ATS software sees).
 *
 *   npm run pdf:check            # ATS readability check over every template (Slice 2)
 *   npx tsx scripts/pdf/print <resumeId> <out.pdf>   # just print one resume
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { extractText, getDocumentProxy } from "unpdf";

export const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

export type TestUser = { email: string; password: string };

/** Reads the dev admin/test credentials from .env (ADMIN_*) or falls back to a throwaway. */
export function defaultTestUser(): TestUser {
  return {
    email: process.env.TEST_USER_EMAIL ?? "omkar@resumo.test",
    password: process.env.TEST_USER_PASSWORD ?? "Test-Pass-12345",
  };
}

export async function launch(): Promise<Browser> {
  return chromium.launch();
}

/** Signs in through the real login form, so the test exercises the same path as users. */
export async function signIn(page: Page, user: TestUser) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 15_000 });
}

/** Prints a signed-in page to PDF honouring the page's own @page size/margins. */
export async function printToPdf(page: Page, url: string): Promise<Uint8Array> {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Hide the floating controls exactly like print CSS does
  return new Uint8Array(await page.pdf({ printBackground: true, preferCSSPageSize: true }));
}

export async function pdfText(pdf: Uint8Array): Promise<{ pages: number; text: string; pagesText: string[] }> {
  const document = await getDocumentProxy(pdf);
  const result = await extractText(document, { mergePages: false });
  const pagesText = result.text.map((t) => normalizeWhitespace(t));
  return { pages: result.totalPages, text: pagesText.join("\n"), pagesText };
}

function normalizeWhitespace(s: string): string {
  return s.replace(/\u00A0/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** All the phrases that must appear, in this order, for the PDF to read correctly. */
export function assertReadingOrder(text: string, expectedInOrder: string[]): string[] {
  const problems: string[] = [];
  let cursor = 0;
  const haystack = text.toLowerCase();
  for (const phrase of expectedInOrder) {
    const idx = haystack.indexOf(phrase.toLowerCase(), cursor);
    if (idx === -1) {
      const anywhere = haystack.indexOf(phrase.toLowerCase());
      problems.push(anywhere === -1 ? `missing: "${phrase}"` : `out of order: "${phrase}"`);
    } else {
      cursor = idx + phrase.length;
    }
  }
  return problems;
}
