"use client";

/**
 * `fetch` for this app's JSON APIs: reads the body exactly once, turns non-2xx responses into
 * `Error` with the server's message, and never exposes anything else.
 */
export async function apiFetch<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const response = await fetch(url, {
    ...rest,
    headers: {
      Accept: "application/json",
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string; details?: unknown } })
    | null;
  if (!response.ok) {
    throw new Error(data?.error?.message ?? `Request failed (${response.status}).`);
  }
  return data as T;
}
