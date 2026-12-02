import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@/generated/prisma/client";

/** Error with an HTTP status; thrown from route handlers and mapped by `handle`. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const unauthorized = (message = "You need to sign in.") => new ApiError(401, message, "unauthorized");
export const forbidden = (message = "You do not have access to this.") => new ApiError(403, message, "forbidden");
export const notFound = (message = "Not found.") => new ApiError(404, message, "not_found");
export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, message, "bad_request", details);

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

/** Rejects oversized bodies early using Content-Length (the body itself is never read). */
export function assertBodySize(request: Request, maxBytes: number) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError(413, "That request is too large.", "payload_too_large");
  }
}

/** Parses and validates a JSON body; never echoes more than the validation issues. */
export async function parseBody<T>(request: Request, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: ZodError } }): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest(
      result.error.issues[0]?.message ?? "Invalid request.",
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}

function prismaStatus(error: Prisma.PrismaClientKnownRequestError): number | null {
  switch (error.code) {
    case "P2002":
      return 409;
    case "P2025":
      return 404;
    case "P2003":
      return 400;
    default:
      return null;
  }
}

/**
 * Wraps a route handler: maps ApiError / ZodError / known Prisma errors to JSON responses and
 * logs unexpected errors without leaking their message.
 */
export function handle(handler: (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>) {
  return async (request: Request, ctx: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      return await handler(request, ctx);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: { code: error.code ?? "error", message: error.message, details: error.details } }, { status: error.status });
      }
      if (error instanceof ZodError) {
        return json({ error: { code: "validation_error", message: "Invalid request.", details: error.issues } }, { status: 400 });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        const status = prismaStatus(error);
        if (status) {
          const message = status === 409 ? "Already exists." : status === 404 ? "Not found." : "Invalid reference.";
          return json({ error: { code: error.code, message } }, { status });
        }
      }
      if (error && typeof error === "object" && "digest" in error && (error as { digest?: string }).digest === "HANGING_PROMISE_REJECTION") {
        throw error;
      }
      console.error("[api] unexpected error", error);
      return json({ error: { code: "internal_error", message: "Something went wrong. Please try again." } }, { status: 500 });
    }
  };
}
