import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  givenNoSpeechService,
  givenSpeechFails,
  givenTranscript,
  speechPost,
} from "@/tests/external";
import { AudioRejectedError, SpeechNotConfiguredError, SpeechServiceError } from "../domain/errors";
import { transcribeAudio } from "./speech-service";

const audio = new TextEncoder().encode("recording");

function transcribeFailure(options?: { timeoutMs: number }) {
  return Effect.runPromise(Effect.flip(transcribeAudio({ audio }, options)));
}

describe("transcribeAudio", () => {
  it("returns the text and the time of each word", async () => {
    givenTranscript("Hello", "world");

    const transcription = await Effect.runPromise(transcribeAudio({ audio }));

    expect(transcription).toEqual({
      text: "Hello world",
      words: [
        { text: "Hello", start: 0, end: 0.5 },
        { text: "world", start: 1, end: 1.5 },
      ],
    });
  });

  it("sends the audio, and the language without its region", async () => {
    await Effect.runPromise(transcribeAudio({ audio, locale: "en-US" }));

    const [path, init] = speechPost.mock.calls[0] ?? [];
    expect(path).toBe("/transcribe?language=en");
    expect(await new Response(init?.body).text()).toBe("recording");
  });

  it("leaves the language to the service when it is not known", async () => {
    await Effect.runPromise(transcribeAudio({ audio, locale: null }));

    expect(speechPost).toHaveBeenCalledExactlyOnceWith("/transcribe", expect.anything());
  });

  it.each([413, 422])("tells audio the service refuses (%i) from a failure", async (status) => {
    givenSpeechFails(status);

    expect(await transcribeFailure()).toBeInstanceOf(AudioRejectedError);
  });

  it.each([403, 404, 500])("treats any other status (%i) as a failure", async (status) => {
    givenSpeechFails(status);

    expect(await transcribeFailure()).toBeInstanceOf(SpeechServiceError);
  });

  it("fails when the answer is not a transcription", async () => {
    speechPost.mockResolvedValue({ data: { text: "Hello" }, status: 200, headers: new Headers() });

    expect(await transcribeFailure()).toBeInstanceOf(SpeechServiceError);
  });

  it("fails when the service cannot be reached", async () => {
    speechPost.mockRejectedValue(new TypeError("fetch failed"));

    expect(await transcribeFailure()).toBeInstanceOf(SpeechServiceError);
  });

  it("fails when the service does not answer in time", async () => {
    speechPost.mockImplementation(() => new Promise(() => {}));

    expect(await transcribeFailure({ timeoutMs: 20 })).toBeInstanceOf(SpeechServiceError);
  });

  it("sends nothing when there is no speech service", async () => {
    givenNoSpeechService();

    expect(await transcribeFailure()).toBeInstanceOf(SpeechNotConfiguredError);
    expect(speechPost).not.toHaveBeenCalled();
  });
});
