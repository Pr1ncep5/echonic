import "dotenv/config";
import { defineConfig } from "orval";
import { env } from "./src/lib/env";

export default defineConfig({
  chatterbox: {
    input: `${env.CHATTERBOX_API_URL.replace(/\/$/, "")}/openapi.json`,
    output: {
      target: "./src/lib/api/chatterbox.ts",
      client: "fetch",
      override: {
        mutator: { path: "./src/lib/chatterbox-client.ts", name: "chatterboxFetch" },
      },
    },
  },
});
