import { Effect } from "effect";
import { eq } from "drizzle-orm";
import * as Sentry from "@sentry/nextjs";

import { db } from "@/db";
import { generation, voice } from "@/db/schema";
import { DatabaseError } from "@/db/errors";
import type { SpeechServiceError } from "@/features/speech-to-text/domain/errors";
import { transcribeAudio } from "@/features/speech-to-text/services/speech-service";
import { downloadAudio, type StorageDownloadError } from "@/lib/r2";
import { timeWords } from "../lib/word-timings";

/**
 * Finds out when each word of a Generation is spoken and stores it for Read-along.
 *
 * Run from the outbox, so it fails only when trying again can help. Otherwise the Generation
 * simply stays without Read-along: it was deleted meanwhile, the speech service is gone or
 * cannot read the audio, or what was heard is too different from the text.
 */
export function timeWordsWorkflow(
  generationId: string,
): Effect.Effect<void, DatabaseError | StorageDownloadError | SpeechServiceError> {
  return Effect.gen(function* () {
    const [record] = yield* Effect.tryPromise({
      try: () =>
        db
          .select({
            text: generation.text,
            r2ObjectKey: generation.r2ObjectKey,
            locale: voice.language,
          })
          .from(generation)
          .leftJoin(voice, eq(voice.id, generation.voiceId))
          .where(eq(generation.id, generationId))
          .limit(1),
      catch: (cause) => new DatabaseError({ operation: "select", entity: "generation", cause }),
    });
    if (!record?.r2ObjectKey) return;

    const audio = yield* downloadAudio(record.r2ObjectKey);
    const transcription = yield* transcribeAudio({ audio, locale: record.locale }).pipe(
      Effect.catchTag("SpeechNotConfigured", () => Effect.succeed(null)),
      Effect.catchTag("AudioRejected", ({ status }) => {
        Sentry.logger.warn("The speech service cannot read a Generation", { generationId, status });
        return Effect.succeed(null);
      }),
    );

    const wordTimings = transcription && timeWords(record.text, transcription.words);
    if (!wordTimings) return;

    yield* Effect.tryPromise({
      try: () => db.update(generation).set({ wordTimings }).where(eq(generation.id, generationId)),
      catch: (cause) => new DatabaseError({ operation: "update", entity: "generation", cause }),
    });
  });
}
