"use client";

import { useQuery } from "@tanstack/react-query";

import { peaksOf } from "../lib/audio-peaks";

const PEAK_COUNT = 240;
// Enough to draw the waveform, and a fraction of the memory of the original rate.
const DRAWING_SAMPLE_RATE = 8000;

async function loadPeaks(url: string, signal: AbortSignal): Promise<number[]> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Could not load audio (${response.status})`);
  }

  const audio = await new OfflineAudioContext(1, 1, DRAWING_SAMPLE_RATE).decodeAudioData(
    await response.arrayBuffer(),
  );
  return peaksOf(audio.getChannelData(0), PEAK_COUNT);
}

/**
 * The heights of the waveform of the audio at `url`. Needs the whole audio, so pass
 * `enabled: false` where the waveform is not shown.
 */
export function useAudioPeaks(url: string, { enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: ["audio-peaks", url],
    queryFn: ({ signal }) => loadPeaks(url, signal),
    // Stored audio never changes.
    staleTime: Infinity,
    retry: false,
    enabled,
  });
}
