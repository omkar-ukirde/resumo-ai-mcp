import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { describe, expect, it } from "vitest";
import { createBlankResume } from "@/lib/resume/defaults";
import type { ResumeDocument, ResumePatch } from "@/lib/resume/schema";
import { createResumoMcpServer, type McpResumeServices } from "./server";
import { generateRawMcpToken, hashMcpToken, MCP_TOKEN_PREFIX } from "./tokens";

function makeInMemoryServices(): McpResumeServices {
  const store = new Map<string, ResumeDocument>();
  let seq = 0;

  return {
    async listResumes() {
      return Array.from(store.values()).map((r) => ({
        id: r.id,
        title: r.title,
        templateId: r.templateId,
        updatedAt: new Date().toISOString(),
        version: r.version,
      }));
    },
    async getResume(_userId, id) {
      const doc = store.get(id);
      if (!doc) throw new Error("Resume not found.");
      return structuredClone(doc);
    },
    async createResume(_userId, input) {
      seq += 1;
      const id = `res_${seq}`;
      const doc = createBlankResume(id, input.title ?? "Untitled resume");
      if (input.templateId) doc.templateId = input.templateId;
      if (input.content) doc.content = structuredClone(input.content);
      store.set(id, doc);
      return structuredClone(doc);
    },
    async updateResume(_userId, id, patch: ResumePatch) {
      const current = store.get(id);
      if (!current) throw new Error("Resume not found.");
      if (current.version !== patch.version) throw new Error("Version conflict.");
      const next: ResumeDocument = {
        ...current,
        title: patch.title ?? current.title,
        templateId: patch.templateId ?? current.templateId,
        theme: patch.theme ?? current.theme,
        page: patch.page ?? current.page,
        content: patch.content ?? current.content,
        version: current.version + 1,
      };
      store.set(id, next);
      return structuredClone(next);
    },
    async deleteResume(_userId, id) {
      if (!store.delete(id)) throw new Error("Resume not found.");
    },
  };
}

async function rpc(services: McpResumeServices, body: Record<string, unknown>) {
  const server = createResumoMcpServer({
    userId: "u_test",
    origin: "http://localhost:3000",
    services,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const req = new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
    });
    const res = await transport.handleRequest(req);
    expect(res.status).toBe(200);
    return (await res.json()) as { result?: Record<string, unknown>; error?: Record<string, unknown> };
  } finally {
    await server.close();
  }
}

describe("MCP tokens", () => {
  it("generates prefixed tokens and deterministic SHA-256 hashes", () => {
    const t = generateRawMcpToken();
    expect(t.raw.startsWith(MCP_TOKEN_PREFIX)).toBe(true);
    expect(t.prefix).toBe(t.raw.slice(0, 12));
    expect(t.tokenHash).toBe(hashMcpToken(t.raw));
    expect(t.tokenHash).toHaveLength(64);
  });
});

describe("Resumo MCP server", () => {
  it("advertises full read+write tools, resources, and prompts", async () => {
    const services = makeInMemoryServices();
    const init = await rpc(services, {
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "vitest", version: "1.0" } },
    });
    expect(init.error).toBeUndefined();

    const toolsRes = await rpc(services, { method: "tools/list", params: {} });
    const names = ((toolsRes.result?.tools as Array<{ name: string }>) ?? []).map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "list_resumes",
        "get_resume",
        "create_resume",
        "update_header",
        "set_summary",
        "add_section",
        "upsert_section_item",
        "replace_resume_content",
        "update_design",
        "analyze_ats",
        "export_resume_text",
      ]),
    );
  });

  it("creates, edits, designs, and ATS-scores a resume end-to-end via MCP tools", async () => {
    const services = makeInMemoryServices();

    const created = await rpc(services, {
      method: "tools/call",
      params: { name: "create_resume", arguments: { title: "AppSec Resume", templateId: "modern" } },
    });
    const createdData = JSON.parse(((created.result?.content as Array<{ text: string }>)[0]).text) as {
      resume: ResumeDocument;
    };
    const resumeId = createdData.resume.id;
    expect(resumeId).toBe("res_1");

    await rpc(services, {
      method: "tools/call",
      params: {
        name: "update_header",
        arguments: {
          resumeId,
          header: { name: "Priya Nair", title: "Staff AppSec Engineer", email: "priya@example.test" },
        },
      },
    });

    await rpc(services, {
      method: "tools/call",
      params: {
        name: "set_summary",
        arguments: { resumeId, text: "Application security engineer securing payment APIs and CI/CD pipelines." },
      },
    });

    const expSection = createdData.resume.content.sections.find((s) => s.type === "experience")!;
    await rpc(services, {
      method: "tools/call",
      params: {
        name: "upsert_section_item",
        arguments: {
          resumeId,
          sectionId: expSection.id,
          fields: {
            role: "Staff AppSec Engineer",
            company: "Aegis Cloud",
            dateRange: { start: { year: 2023, month: 3 }, current: true },
            bullets: ["Built GitHub Actions SAST gates cutting critical bugs by 65%."],
          },
        },
      },
    });

    const ats = await rpc(services, {
      method: "tools/call",
      params: {
        name: "analyze_ats",
        arguments: {
          resumeId,
          jobDescription: "Looking for Application Security, GitHub Actions, SAST, and Terraform.",
        },
      },
    });
    const atsData = JSON.parse(((ats.result?.content as Array<{ text: string }>)[0]).text) as {
      report: { score: number; matchedKeywords: string[]; missingKeywords: string[] };
    };
    expect(atsData.report.matchedKeywords.map((k) => k.toLowerCase())).toEqual(
      expect.arrayContaining(["application security", "github actions", "sast"]),
    );
    expect(atsData.report.missingKeywords.map((k) => k.toLowerCase())).toContain("terraform");
  });
});
