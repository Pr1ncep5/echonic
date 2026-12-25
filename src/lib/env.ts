import { z } from "zod";
import { createEnv } from "@t3-oss/env-nextjs";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),

    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),

    GITHUB_CLIENT_ID: z.string().min(1),
    GITHUB_CLIENT_SECRET: z.string().min(32),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(32),

    APP_URL: z.url(),

    R2_ACCOUNT_ID: z.string().min(1),
    R2_ACCESS_KEY_ID: z.string().min(1),
    R2_SECRET_ACCESS_KEY: z.string().min(32),
    R2_BUCKET_NAME: z.string().min(1),

    CHATTERBOX_API_KEY: z.string().min(1),
    CHATTERBOX_API_URL: z.url(),
    // The speech-to-text service, which takes the same API key as Chatterbox. Optional: what
    // needs it is switched off without it.
    SPEECH_API_URL: z.url().optional(),

    SENTRY_DSN: z.url(),

    POLAR_ACCESS_TOKEN: z.string().min(32),
    POLAR_SERVER: z.enum(["sandbox", "production"]).default("sandbox"),
    POLAR_PRODUCT_ID: z.string().min(1),
    // Only for end-to-end tests, which point this at a local fake. Leave unset otherwise:
    // POLAR_SERVER chooses between Polar's sandbox and production.
    POLAR_API_URL: z.url().optional(),

    CRON_SECRET: z.string().min(32).optional(),

    // Optional so the app boots without it; email-based auth flows fail until it is set.
    RESEND_API_KEY: z.string().min(32).optional(),
    // resend.dev can only deliver to the Resend account owner; need a verified domain in production.
    EMAIL_FROM: z.string().min(1).default("Echonic <onboarding@resend.dev>"),
  },
  client: {
    NEXT_PUBLIC_BETTER_AUTH_URL: z.url(),
    NEXT_PUBLIC_SENTRY_DSN: z.url(),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_BETTER_AUTH_URL: process.env.NEXT_PUBLIC_BETTER_AUTH_URL,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
