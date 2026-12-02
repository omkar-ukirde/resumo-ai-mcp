import { extractText, getDocumentProxy } from "unpdf";

/**
 * Extracts readable text from PDF files and detects LinkedIn's "Save to PDF" export layout.
 */

export function looksLikeLinkedInPdf(text: string): boolean {
  const hasLinkedInMarker = /\(LinkedIn\)/i.test(text) || /linkedin\.com\/in\//i.test(text);
  const hasSidebarHeadings = /\bTop Skills\b/.test(text) && /\bContact\b/.test(text);
  const hasPageFooter = /\bPage \d+ of \d+\b/.test(text);
  return (hasLinkedInMarker && hasSidebarHeadings) || (hasLinkedInMarker && hasPageFooter);
}

function cleanExtractedPdfText(pages: string[]): string {
  return pages
    .map((page) =>
      page
        .replace(/\r\n?/g, "\n")
        .replace(/^Page \d+ of \d+\s*$/gim, "")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPdfText(bytes: Uint8Array): Promise<{ text: string; isLinkedInPdf: boolean; pageCount: number }> {
  // Magic header check (%PDF-)
  if (bytes.length < 5 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46 || bytes[4] !== 0x2d) {
    throw new Error("This file does not appear to be a valid PDF.");
  }

  const pdf = await getDocumentProxy(bytes);
  const { totalPages, text: pages } = await extractText(pdf, { mergePages: false });
  const text = cleanExtractedPdfText(Array.isArray(pages) ? pages : [String(pages ?? "")]);

  if (!text) {
    throw new Error("No selectable text was found in this PDF (it may be a scanned image).");
  }

  return {
    text,
    isLinkedInPdf: looksLikeLinkedInPdf(text),
    pageCount: totalPages,
  };
}
