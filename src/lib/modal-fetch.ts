import { env } from "./env";

/**
 * Sends a request to one of our services on Modal, which all take the same API key. The
 * clients generated from their OpenAPI specs (`bun run sync-api`) end up here.
 */
export async function modalFetch<T>(baseUrl: string, path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("x-api-key", env.CHATTERBOX_API_KEY);

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, { ...init, headers });
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data: unknown = isJson ? await response.json() : await response.blob();

  // The generated code names the response type and expects this shape; nothing checks it
  // at runtime, so callers must not trust `data` without looking.
  return { data, status: response.status, headers: response.headers } as T;
}
