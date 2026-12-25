import "dotenv/config";
import { defineConfig } from "orval";
import { env } from "./src/lib/env";

/** The client of one service, sent through `<name>Fetch` in src/lib/<name>-client.ts. */
function client(name: string, url: string) {
  return {
    input: `${url.replace(/\/$/, "")}/openapi.json`,
    output: {
      target: `./src/lib/api/${name}.ts`,
      client: "fetch" as const,
      override: {
        mutator: { path: `./src/lib/${name}-client.ts`, name: `${name}Fetch` },
      },
    },
  };
}

export default defineConfig({
  chatterbox: client("chatterbox", env.CHATTERBOX_API_URL),
  // Optional: without it, the committed client is left as it is.
  ...(env.SPEECH_API_URL ? { speech: client("speech", env.SPEECH_API_URL) } : {}),
});
