import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test.describe("Resumo MCP server", () => {
  test("rejects unauthenticated requests and lets any MCP client create & edit resumes with a user token", async ({ page }) => {
    // 1. Unauthenticated MCP request is rejected with 401
    const unauth = await page.request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    });
    expect(unauth.status()).toBe(401);

    // 2. User signs up and generates an MCP token in /settings
    await signUp(page);
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Connect your own AI (MCP)" })).toBeVisible();

    await page.getByLabel("MCP token label").fill("Playwright MCP Client");
    await page.getByRole("button", { name: "Generate MCP token" }).click();

    const tokenEl = page.getByTestId("mcp-raw-token");
    await expect(tokenEl).toBeVisible();
    const rawToken = (await tokenEl.textContent())?.trim() ?? "";
    expect(rawToken.startsWith("rsm_")).toBe(true);

    const callMcp = async (method: string, params: Record<string, unknown> = {}) => {
      const res = await page.request.post("/api/mcp", {
        headers: {
          Authorization: `Bearer ${rawToken}`,
          Accept: "application/json, text/event-stream",
        },
        data: { jsonrpc: "2.0", id: 1, method, params },
      });
      expect(res.status(), await res.text()).toBe(200);
      return (await res.json()) as { result: { content?: Array<{ text: string }>; tools?: Array<{ name: string }> } };
    };

    // 3. MCP initialize + tools/list
    await callMcp("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "e2e-client", version: "1.0" },
    });
    const tools = await callMcp("tools/list");
    expect(tools.result.tools?.map((t) => t.name)).toContain("create_resume");

    // 4. Create + populate a resume purely via MCP calls
    const created = await callMcp("tools/call", {
      name: "create_resume",
      arguments: { title: "MCP Built Resume", templateId: "editorial" },
    });
    const { resume } = JSON.parse(created.result.content![0].text) as { resume: { id: string } };

    await callMcp("tools/call", {
      name: "update_header",
      arguments: {
        resumeId: resume.id,
        header: { name: "Kira Sato", title: "Principal AI Security Engineer", email: "kira@example.test" },
      },
    });
    await callMcp("tools/call", {
      name: "set_summary",
      arguments: { resumeId: resume.id, text: "Written directly through Resumo MCP without any paid AI tier." },
    });

    // 5. Open in Resumo browser editor and confirm MCP changes are live
    await page.goto(`/resumes/${resume.id}`);
    await expect(page.locator(".rs-doc")).toContainText("Kira Sato");
    await expect(page.locator(".rs-doc")).toContainText("Written directly through Resumo MCP");

    // 6. Revoke the token in /settings and confirm MCP returns 401
    await page.goto("/settings");
    await page.getByRole("button", { name: "Revoke" }).first().click();
    await expect(page.getByText("Playwright MCP Client")).toHaveCount(0);

    const afterRevoke = await page.request.post("/api/mcp", {
      headers: { Authorization: `Bearer ${rawToken}`, Accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    });
    expect(afterRevoke.status()).toBe(401);
  });
});
