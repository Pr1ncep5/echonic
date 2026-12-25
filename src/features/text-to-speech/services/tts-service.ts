import { Effect, Schedule } from "effect";
import { generateSpeechGeneratePost } from "@/lib/api/chatterbox";
import { TtsInferenceError, TtsTimeoutError } from "../domain/errors";

class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface GenerateSpeechOptions {
  readonly prompt: string;
  readonly voiceKey: string;
  readonly temperature?: number;
  readonly topP?: number;
  readonly topK?: number;
  readonly repetitionPenalty?: number;
  readonly normLoudness?: boolean;
}

/**
 * Covers the longest text (about 2 minutes) after a cold start of the GPU (about 1). Must stay
 * below the `maxDuration` of the tRPC route, or the platform stops the request first.
 */
const TIMEOUT_MS = 240_000;

export interface TtsServiceConfig {
  /** The longest all attempts together may take, in milliseconds. */
  readonly timeoutMs?: number;
  /** Number of retry attempts on transient network or server errors. Defaults to 2. */
  readonly maxRetries?: number;
}

/**
 * Executes text-to-speech generation via the Chatterbox microservice.
 * Wrapped in an Effect that provides:
 * 1. Strict typed errors (TtsInferenceError, TtsTimeoutError).
 * 2. One time limit for all attempts, long enough for a GPU cold start.
 * 3. Automatic retries with exponential backoff on transient network drops.
 */
export function generateSpeech(
  options: GenerateSpeechOptions,
  config?: TtsServiceConfig,
): Effect.Effect<Buffer, TtsInferenceError | TtsTimeoutError> {
  const timeoutMs = config?.timeoutMs ?? TIMEOUT_MS;
  const maxRetries = config?.maxRetries ?? 2;

  // Single inference request attempt
  const singleAttempt = Effect.tryPromise({
    try: async (signal) => {
      const { data, status } = await generateSpeechGeneratePost(
        {
          prompt: options.prompt,
          voice_key: options.voiceKey,
          temperature: options.temperature ?? 0.8,
          top_p: options.topP ?? 0.95,
          top_k: options.topK ?? 1000,
          repetition_penalty: options.repetitionPenalty ?? 1.2,
          norm_loudness: options.normLoudness ?? true,
        },
        { signal },
      );

      if (status !== 200) {
        throw new HttpStatusError(
          status,
          data instanceof Blob
            ? "Chatterbox API rejected the generation request"
            : JSON.stringify(data),
        );
      }

      if (!(data instanceof Blob) || data.size === 0) {
        throw new Error("Chatterbox returned an invalid or empty audio response");
      }

      return Buffer.from(await data.arrayBuffer());
    },
    catch: (cause) =>
      new TtsInferenceError({
        reason: cause instanceof Error ? cause.message : "Failed to generate speech",
        status: cause instanceof HttpStatusError ? cause.status : undefined,
        cause,
      }),
  });

  // Retry schedule: exponential backoff up to maxRetries
  const retrySchedule = Schedule.exponential("500 millis").pipe(
    Schedule.upTo({ times: maxRetries }),
  );

  return singleAttempt.pipe(
    // Retry transient failures with backoff; client errors (4xx) are not retried
    Effect.retry({
      schedule: retrySchedule,
      while: (error) => error.status === undefined || error.status >= 500,
    }),
    // Around the retries: after a timeout the server is still busy with the first attempt, and
    // a second one would only wait behind it.
    Effect.timeoutOrElse({
      duration: `${timeoutMs} millis`,
      orElse: () => Effect.fail(new TtsTimeoutError({ timeoutMs })),
    }),
  );
}
