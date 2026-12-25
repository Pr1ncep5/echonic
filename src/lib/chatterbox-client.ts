import { env } from "./env";
import { modalFetch } from "./modal-fetch";

/** Sends every request of the generated client in ./api/chatterbox.ts. */
export function chatterboxFetch<T>(path: string, init: RequestInit): Promise<T> {
  return modalFetch(env.CHATTERBOX_API_URL, path, init);
}
