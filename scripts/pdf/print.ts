/**
 * Prints one resume to PDF and dumps its extracted text — a quick manual check.
 *   npx tsx scripts/pdf/print.ts <resumeId> [out.pdf]
 */
import { writeFileSync } from "node:fs";
import { BASE_URL, defaultTestUser, launch, pdfText, printToPdf, signIn } from "./pdf";

async function main() {
  const id = process.argv[2];
  if (!id) throw new Error("usage: print.ts <resumeId> [out.pdf]");
  const out = process.argv[3] ?? `/tmp/resumo-${id}.pdf`;

  const browser = await launch();
  try {
    const page = await browser.newPage();
    await signIn(page, defaultTestUser());
    const pdf = await printToPdf(page, `${BASE_URL}/r/${id}/print`);
    writeFileSync(out, pdf);
    const { pages, text } = await pdfText(pdf);
    console.log(`PDF written to ${out} (${pages} page${pages === 1 ? "" : "s"}, ${pdf.length} bytes)\n--- extracted text ---\n${text}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
