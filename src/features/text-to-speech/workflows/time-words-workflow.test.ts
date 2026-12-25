import { Effect } from "effect";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { generation } from "@/db/schema";
import { drainOutbox } from "@/features/outbox/services/outbox-service";
import { downloadAudio, StorageDownloadError } from "@/lib/r2";
import {
  givenNoSpeechService,
  givenSpeechFails,
  givenSubscription,
  givenTranscript,
  speechPost,
} from "@/tests/external";
import {
  createGeneration,
  createMember,
  createOrganization,
  createSystemVoice,
} from "@/tests/factories";
import { queuedTasks, queuedUsageEvents, queueTask } from "@/tests/outbox";
import { callerAs } from "@/tests/trpc";

/** A Generation whose words are about to be timed. */
async function queuedGeneration(overrides: Parameters<typeof createGeneration>[1] = {}) {
  const org = await createOrganization();
  const made = await createGeneration(org.id, { text: "Hello, world!", ...overrides });
  await queueTask({ kind: "WORD_TIMINGS", payload: { generationId: made.id } });
  return made;
}

async function wordTimingsOf(id: string) {
  const [row] = await db
    .select({ wordTimings: generation.wordTimings })
    .from(generation)
    .where(eq(generation.id, id));
  return row?.wordTimings;
}

const drain = () => Effect.runPromise(drainOutbox());

describe("the speech service never delays, fails or bills a Generation", () => {
  async function generate() {
    const org = await createOrganization();
    const systemVoice = await createSystemVoice();
    const caller = await callerAs(await createMember(org.id));
    givenSubscription();
    return caller.generations.create({
      text: "Hello world",
      voiceId: systemVoice.id,
      idempotencyKey: crypto.randomUUID(),
    });
  }

  it("makes the Generation first and leaves the word timings to the outbox", async () => {
    givenSpeechFails(500);

    const { id } = await generate();

    expect(speechPost).not.toHaveBeenCalled();
    expect(await wordTimingsOf(id)).toBeNull();
    expect(await queuedTasks()).toContainEqual(
      expect.objectContaining({ kind: "WORD_TIMINGS", payload: { generationId: id } }),
    );
    expect(await queuedUsageEvents()).toHaveLength(1);
  });

  it("queues nothing when there is no speech service", async () => {
    givenNoSpeechService();

    await generate();

    expect((await queuedTasks()).map((task) => task.kind)).toEqual(["USAGE_EVENT"]);
  });
});

describe("timing the words of a Generation", () => {
  it("stores when each word is spoken, listening in the Voice's language", async () => {
    const systemVoice = await createSystemVoice({ language: "de-DE" });
    const { id, r2ObjectKey } = await queuedGeneration({ voiceId: systemVoice.id });
    givenTranscript("hello", "world");

    expect(await drain()).toEqual({ processed: 1, failed: 0 });

    expect(downloadAudio).toHaveBeenCalledExactlyOnceWith(r2ObjectKey);
    expect(speechPost.mock.calls[0]?.[0]).toBe("/transcribe?language=de");
    expect(await wordTimingsOf(id)).toEqual([
      { at: 0, length: 6, start: 0 },
      { at: 7, length: 6, start: 1 },
    ]);
    expect(await queuedTasks()).toEqual([]);
  });

  it("tries again later when the speech service or the storage is down", async () => {
    const { id } = await queuedGeneration();
    givenSpeechFails(500);
    expect(await drain()).toEqual({ processed: 0, failed: 1 });

    await queuedGeneration();
    vi.mocked(downloadAudio).mockReturnValueOnce(
      Effect.fail(new StorageDownloadError({ key: "key", cause: "down" })),
    );
    expect(await drain()).toEqual({ processed: 0, failed: 1 });

    expect(await wordTimingsOf(id)).toBeNull();
    expect(await queuedTasks()).toMatchObject([{ attempts: 1 }, { attempts: 1 }]);
  });

  it.each([
    ["the audio cannot be read", () => givenSpeechFails(422)],
    ["something else is heard", () => givenTranscript("no", "idea")],
    ["the speech service has been removed", () => givenNoSpeechService()],
  ])("leaves the Generation without them when %s", async (_, given) => {
    const { id } = await queuedGeneration();
    given();

    expect(await drain()).toEqual({ processed: 1, failed: 0 });

    expect(await wordTimingsOf(id)).toBeNull();
    expect(await queuedTasks()).toEqual([]);
  });

  it("does nothing for a Generation that was deleted meanwhile", async () => {
    const { id } = await queuedGeneration();
    await db.delete(generation).where(eq(generation.id, id));

    expect(await drain()).toEqual({ processed: 1, failed: 0 });

    expect(speechPost).not.toHaveBeenCalled();
  });
});
