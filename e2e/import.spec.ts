import { strToU8, zipSync } from "fflate";
import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test.describe("Import flow", () => {
  test("imports a LinkedIn data-export ZIP, previews it, and opens in the editor", async ({ page }) => {
    await signUp(page);

    await page.getByRole("link", { name: "Import" }).first().click();
    await page.waitForURL("**/import");
    await expect(page.getByRole("heading", { name: "Import a resume or LinkedIn profile" })).toBeVisible();

    const zipBytes = zipSync({
      "Profile.csv": strToU8(
        'First Name,Last Name,Headline,Summary,Geo Location,Websites\nMaya,Patel,Principal Platform Engineer,"Builds resilient Kubernetes platforms.","London, UK",""\n',
      ),
      "Email Addresses.csv": strToU8("Email Address,Confirmed,Primary\nmaya.patel@example.test,Yes,Yes\n"),
      "Positions.csv": strToU8(
        'Company Name,Title,Description,Location,Started On,Finished On\nCloudforge,Principal Platform Engineer,"- Cut p99 deploy latency by 45%\n- Led multi-region failover drills",London,Feb 2022,\n',
      ),
      "Skills.csv": strToU8("Name\nKubernetes\nTerraform\nGo\n"),
    });

    await page.locator("#import-file").setInputFiles({
      name: "Basic_LinkedInDataExport.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipBytes),
    });

    await page.getByRole("button", { name: "Parse & review" }).click();
    await expect(page.getByRole("heading", { name: "Review your import" })).toBeVisible();
    await expect(page.getByText(/Parsed directly from LinkedIn ZIP/)).toBeVisible();
    await expect(page.locator("#hdr-name")).toHaveValue("Maya Patel");
    await expect(page.locator(".rs-doc")).toContainText("Cloudforge");
    await expect(page.locator(".rs-doc")).toContainText("Cut p99 deploy latency by 45%");

    await page.getByRole("button", { name: "Create resume & open editor" }).click();
    await page.waitForURL("**/resumes/*");
    await expect(page.locator(".rs-doc")).toContainText("Maya Patel");
    await expect(page.locator(".rs-doc")).toContainText("Cloudforge");
  });

  test("imports pasted resume text locally when local-only is checked", async ({ page }) => {
    await signUp(page);
    await page.goto("/import");

    await page.getByRole("tab", { name: "Paste text" }).click();
    await page.getByLabel("Resume or LinkedIn profile text").fill(`ALEX KIM
Backend Engineer
alex.kim@example.test

SUMMARY
Builds fast TypeScript APIs.

EXPERIENCE
Orbit Labs — Backend Engineer (Mar 2021 – Present)
- Maintained payment webhooks for 120k daily events.

SKILLS
Languages: TypeScript, Go, SQL`);

    await page.getByLabel(/Parse locally without using AI quota/).check();
    await page.getByRole("button", { name: "Parse & review" }).click();

    await expect(page.getByRole("heading", { name: "Review your import" })).toBeVisible();
    await expect(page.locator("#hdr-name")).toHaveValue("ALEX KIM");
    await expect(page.locator(".rs-doc")).toContainText("payment webhooks for 120k daily events");
  });
});
