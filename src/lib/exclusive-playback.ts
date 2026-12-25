// Only one thing plays at a time across the app: starting one pauses the previous.
let currentlyPlaying: HTMLMediaElement | null = null;

/** Call when `audio` starts playing. */
export function claimPlayback(audio: HTMLMediaElement) {
  if (currentlyPlaying && currentlyPlaying !== audio) {
    currentlyPlaying.pause();
  }
  currentlyPlaying = audio;
}

/** Call when `audio` is no longer used, so that it can be freed. */
export function releasePlayback(audio: HTMLMediaElement) {
  if (currentlyPlaying === audio) {
    currentlyPlaying = null;
  }
}
