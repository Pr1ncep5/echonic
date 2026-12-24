import createClient from "openapi-fetch";
import type { paths } from "@/types/chatterbox-api";
import { env } from "./env";

export const chatterbox = createClient<paths>({
  baseUrl: env.CHATTERBOX_API_URL,
  headers: {
    "x-api-key": env.CHATTERBOX_API_KEY,
  },
});

/**
 * Sends every request of the generated client in ./api/chatterbox.ts (`bun run sync-api`),
 * adding what the generated code does not know: the service's URL and API key.
 */
export async function chatterboxFetch<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("x-api-key", env.CHATTERBOX_API_KEY);

  const response = await fetch(`${env.CHATTERBOX_API_URL.replace(/\/$/, "")}${path}`, {
    ...init,
    headers,
  });
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data: unknown = isJson ? await response.json() : await response.blob();

  // The generated code names the response type and expects this shape; nothing checks it
  // at runtime, so callers must not trust `data` without looking.
  return { data, status: response.status, headers: response.headers } as T;
}
