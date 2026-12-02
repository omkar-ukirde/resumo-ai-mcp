/**
 * Prints one resume with every template to /tmp/resumo-templates/<template>.pdf for a
 * visual design review.   npx tsx scripts/pdf/all-templates.ts <resumeId>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { TEMPLATE_IDS } from "../../src/lib/resume/schema";
import { BASE_URL, defaultTestUser, launch, printToPdf, signIn } from "./pdf";

async function main() {
  const id = process.argv[2];
  if (!id) throw new Error("usage: all-templates.ts <resumeId>");
  const outDir = "/tmp/resumo-templates";
  mkdirSync(outDir, { recursive: true });

  const browser = await launch();
  try {
    const page = await browser.newPage();
    await signIn(page, defaultTestUser());
    for (const templateId of TEMPLATE_IDS) {
      const current = (await (await page.request.get(`${BASE_URL}/api/resumes/${id}`)).json()).resume;
      const res = await page.request.patch(`${BASE_URL}/api/resumes/${id}`, {
        data: { version: current.version, templateId, theme: { ...current.theme, accent: "#1e3a8a", font: "inter" } },
      });
      if (!res.ok()) throw new Error(`patch failed for ${templateId}: ${await res.text()}`);
      const pdf = await printToPdf(page, `${BASE_URL}/r/${id}/print`);
      const file = `${outDir}/${templateId}.pdf`;
      writeFileSync(file, pdf);
      console.log(`${templateId}: ${file} (${pdf.byteLength} bytes)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
