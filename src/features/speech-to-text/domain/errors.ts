import { Data } from "effect";

/** This deployment has no speech service: SPEECH_API_URL is not set. */
export class SpeechNotConfiguredError extends Data.TaggedError("SpeechNotConfigured") {}

/** The speech service cannot read the audio, or it is too long. Asking again cannot help. */
export class AudioRejectedError extends Data.TaggedError("AudioRejected")<{
  readonly status: number;
}> {}

/** The speech service failed, timed out, or answered with something that is no transcription. */
export class SpeechServiceError extends Data.TaggedError("SpeechService")<{
  readonly reason: string;
  readonly cause?: unknown;
}> {}
