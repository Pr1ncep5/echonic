import { env } from "./env";
import { modalFetch } from "./modal-fetch";

/** Whether this deployment has the speech service, which is optional. */
export function isSpeechConfigured(): boolean {
  return env.SPEECH_API_URL !== undefined;
}

/** Sends every request of the generated client in ./api/speech.ts. */
export async function speechFetch<T>(path: string, init: RequestInit): Promise<T> {
  if (!env.SPEECH_API_URL) {
    throw new Error("SPEECH_API_URL is not set");
  }
  return modalFetch(env.SPEECH_API_URL, path, init);
}
