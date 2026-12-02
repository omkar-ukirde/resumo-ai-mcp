import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { handle, json } from "@/lib/api/http";
import { createResumoMcpServer } from "@/lib/mcp/server";
import { authenticateMcpRequest } from "@/lib/mcp/tokens";
import { assertRateLimit } from "@/lib/rate-limit";
import { createResume, deleteResume, getResume, listResumes, updateResume } from "@/lib/resumes/service";

const RESUME_SERVICES = {
  listResumes,
  getResume,
  createResume,
  updateResume,
  deleteResume,
};

function requestOrigin(request: Request): string {
  const configured = process.env.AUTH_URL?.trim();
  if (configured) return configured;
  return new URL(request.url).origin;
}

function withCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key, Mcp-Session-Id, MCP-Protocol-Version");
  headers.set("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version");
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleMcpHttp(request: Request): Promise<Response> {
  const { userId } = await authenticateMcpRequest(request);
  assertRateLimit(`mcp:${userId}`, 60, 60_000, "MCP rate limit exceeded (60 calls/minute).");

  const server = createResumoMcpServer({
    userId,
    origin: requestOrigin(request),
    services: RESUME_SERVICES,
  });

  // Stateless Streamable HTTP transport: works across Next.js route invocations and serverless instances.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    return withCorsHeaders(response);
  } finally {
    await server.close();
  }
}

export const POST = handle(async (request) => handleMcpHttp(request));

export const GET = handle(async (request) => {
  // Some MCP clients probe GET before POST; require auth and return 405 cleanly in stateless mode.
  await authenticateMcpRequest(request);
  return withCorsHeaders(
    json(
      {
        jsonrpc: "2.0",
        error: { code: -32000, message: "Stateless MCP endpoint — send JSON-RPC requests via POST." },
        id: null,
      },
      { status: 405 },
    ),
  );
});

export const DELETE = handle(async (request) => {
  await authenticateMcpRequest(request);
  return withCorsHeaders(new Response(null, { status: 204 }));
});

export function OPTIONS() {
  return withCorsHeaders(new Response(null, { status: 204 }));
}
