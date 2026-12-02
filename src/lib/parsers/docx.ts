import mammoth from "mammoth";

/** Extracts plain text from a .docx Word document using mammoth. */
export async function extractDocxText(bytes: Uint8Array): Promise<string> {
  // DOCX files are ZIP archives starting with PK\x03\x04
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("This file does not appear to be a valid .docx document.");
  }

  const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  const text = result.value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) {
    throw new Error("No readable text was found in this Word document.");
  }
  return text;
}
