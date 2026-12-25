import { Effect } from "effect";
import { z } from "zod";

import { transcribe, type Transcription } from "@/lib/api/speech";
import { isSpeechConfigured } from "@/lib/speech-client";
import { AudioRejectedError, SpeechNotConfiguredError, SpeechServiceError } from "../domain/errors";

/** Covers a GPU cold start, which loads the model before the first answer. */
const TIMEOUT_MS = 90_000;

const transcriptionSchema: z.ZodType<Transcription> = z.object({
  text: z.string(),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
});

export interface TranscribeAudioInput {
  readonly audio: Uint8Array<ArrayBuffer>;
  /** What is spoken, as a locale such as "en-US". Detected from the audio if left out. */
  readonly locale?: string | null;
}

/** Turns speech into text, with the time each word is spoken at. */
export function transcribeAudio(
  { audio, locale }: TranscribeAudioInput,
  { timeoutMs = TIMEOUT_MS }: { readonly timeoutMs?: number } = {},
): Effect.Effect<
  Transcription,
  SpeechNotConfiguredError | AudioRejectedError | SpeechServiceError
> {
  return Effect.gen(function* () {
    if (!isSpeechConfigured()) {
      return yield* Effect.fail(new SpeechNotConfiguredError());
    }

    // "en-US" → "en": the service takes the language without a region.
    const language = locale?.split("-")[0]?.toLowerCase() || undefined;
    const { data, status } = yield* Effect.tryPromise({
      try: (signal) => transcribe(new Blob([audio]), { language }, { signal }),
      catch: (cause) =>
        new SpeechServiceError({ reason: "The speech service could not be reached", cause }),
    }).pipe(
      Effect.timeoutOrElse({
        duration: `${timeoutMs} millis`,
        orElse: () =>
          Effect.fail(new SpeechServiceError({ reason: "The speech service took too long" })),
      }),
    );

    // Any other 4xx, such as a wrong API key, is a mistake of ours and not of the audio.
    if (status === 413 || status === 422) {
      return yield* Effect.fail(new AudioRejectedError({ status }));
    }
    const transcription = transcriptionSchema.safeParse(data);
    if (status !== 200 || !transcription.success) {
      return yield* Effect.fail(
        new SpeechServiceError({
          reason: `The speech service answered ${status} without a transcription`,
          cause: transcription.error,
        }),
      );
    }
    return transcription.data;
  });
}
