import { z } from "zod";
import { ApiError, assertBodySize, badRequest, handle, json, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { normalizeParsedResume } from "@/lib/ai/normalize";
import { runAiTask } from "@/lib/ai/router";
import { MAX_SOURCE_CHARS } from "@/lib/ai/schemas";
import { FREE_LIMITS } from "@/lib/limits";
import { extractDocxText } from "@/lib/parsers/docx";
import { parseLinkedInZip } from "@/lib/parsers/linkedin-zip";
import { parseResumeLocally } from "@/lib/parsers/local-parse";
import { extractPdfText, looksLikeLinkedInPdf } from "@/lib/parsers/pdf";
import { assertRateLimit } from "@/lib/rate-limit";

const jsonImportSchema = z
  .object({
    text: z.string().trim().min(20, "Paste at least a few lines of resume or LinkedIn text.").max(40_000),
    source: z.enum(["text", "linkedin-pdf"]).optional(),
    mode: z.enum(["auto", "local"]).default("auto"),
  })
  .strict();

function inferExt(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1).toLowerCase();
}

async function parseTextWithAiOrLocal(
  text: string,
  source: "text" | "pdf" | "docx" | "linkedin-pdf",
  mode: "auto" | "local",
  userId: string,
) {
  if (mode === "local") {
    const local = parseResumeLocally(text);
    return {
      content: local.content,
      warnings: local.warnings,
      source,
      usedAi: false as const,
      meta: null,
    };
  }

  try {
    const res = await runAiTask(
      "parse_resume",
      { text: text.slice(0, MAX_SOURCE_CHARS), source },
      { userId },
    );
    const normalized = normalizeParsedResume(res.output);
    const warnings = [...normalized.warnings];
    if (text.length > MAX_SOURCE_CHARS) {
      warnings.unshift(`Input was longer than ${MAX_SOURCE_CHARS.toLocaleString()} characters and was trimmed before AI parsing.`);
    }
    return {
      content: normalized.content,
      warnings,
      source,
      usedAi: true as const,
      meta: res.meta,
    };
  } catch (error) {
    // If no provider key is configured yet, fall back cleanly to local parsing with a clear warning.
    if (error instanceof ApiError && error.code === "no_models_configured") {
      const local = parseResumeLocally(text);
      return {
        content: local.content,
        warnings: [
          "No AI provider key is configured yet, so this file was parsed locally. Configure a provider in /admin for higher-accuracy AI parsing.",
          ...local.warnings,
        ],
        source,
        usedAi: false as const,
        meta: null,
      };
    }
    throw error;
  }
}

export const POST = handle(async (request) => {
  const user = await requireUser();
  assertRateLimit(`import:${user.id}`, 15, 10 * 60_000, "Too many imports in a short time. Please try again in a few minutes.");
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    assertBodySize(request, FREE_LIMITS.importFileBytes + 64_000);
    const form = await request.formData();
    const file = form.get("file");
    const rawMode = form.get("mode");
    const mode = rawMode === "local" ? "local" : "auto";

    if (!(file instanceof File)) {
      throw badRequest("Attach a file to import (.pdf, .docx, .txt, or LinkedIn .zip).");
    }
    if (file.size === 0) {
      throw badRequest("The uploaded file is empty.");
    }
    if (file.size > FREE_LIMITS.importFileBytes) {
      throw new ApiError(413, `Files must be under ${Math.round(FREE_LIMITS.importFileBytes / 1_000_000)} MB.`, "file_too_large");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = inferExt(file.name);

    try {
      if (ext === "zip" || file.type === "application/zip" || file.type === "application/x-zip-compressed") {
        const parsed = parseLinkedInZip(bytes);
        return json({
          content: parsed.content,
          warnings: parsed.warnings,
          source: "linkedin-zip",
          usedAi: false,
          filesFound: parsed.filesFound,
          suggestedTitle: parsed.content.header.name ? `${parsed.content.header.name} — LinkedIn` : "LinkedIn import",
        });
      }

      if (ext === "pdf" || file.type === "application/pdf") {
        const { text, isLinkedInPdf } = await extractPdfText(bytes);
        const result = await parseTextWithAiOrLocal(text, isLinkedInPdf ? "linkedin-pdf" : "pdf", mode, user.id);
        return json({
          ...result,
          suggestedTitle:
            result.content.header.name
              ? `${result.content.header.name}${isLinkedInPdf ? " — LinkedIn" : ""}`
              : file.name.replace(/\.pdf$/i, ""),
        });
      }

      if (
        ext === "docx" ||
        file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const text = await extractDocxText(bytes);
        const result = await parseTextWithAiOrLocal(text, "docx", mode, user.id);
        return json({
          ...result,
          suggestedTitle: result.content.header.name || file.name.replace(/\.docx$/i, ""),
        });
      }

      if (ext === "txt" || ext === "md" || file.type.startsWith("text/")) {
        const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();
        if (text.length < 20) throw badRequest("The text file is too short to parse.");
        const source = looksLikeLinkedInPdf(text) ? "linkedin-pdf" : "text";
        const result = await parseTextWithAiOrLocal(text, source, mode, user.id);
        return json({
          ...result,
          suggestedTitle: result.content.header.name || file.name.replace(/\.(txt|md)$/i, ""),
        });
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw badRequest(error instanceof Error ? error.message : "Could not read that file.");
    }

    throw badRequest("Unsupported file type. Upload a PDF, DOCX, TXT, or LinkedIn data export ZIP.");
  }

  assertBodySize(request, 200_000);
  const input = await parseBody(request, jsonImportSchema);
  const detectedSource = input.source ?? (looksLikeLinkedInPdf(input.text) ? "linkedin-pdf" : "text");
  const result = await parseTextWithAiOrLocal(input.text, detectedSource, input.mode, user.id);
  return json({
    ...result,
    suggestedTitle: result.content.header.name || "Imported resume",
  });
});
