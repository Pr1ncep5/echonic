"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin, { type Region } from "wavesurfer.js/dist/plugins/regions.esm.js";

import { readThemeColor, subscribeToThemeClass } from "@/lib/theme-color";

import {
  MAX_UPLOAD_SIZE_BYTES,
  MIN_AUDIO_DURATION_SECONDS,
  RECOMMENDED_SAMPLE_SECONDS,
} from "../data/upload-limits";
import { encodeWav, maxWavSeconds, sliceToMono } from "../lib/encode-wav";
import type { SampleSelection, SelectionLimits } from "../lib/sample-selection";

/** The same rate the recorder uses. */
const TRIMMED_SAMPLE_RATE = 44_100;

function waveformColors() {
  return {
    waveColor: readThemeColor("--border") || "#d4d4d8",
    progressColor: readThemeColor("--muted-foreground") || "#71717a",
    cursorColor: readThemeColor("--primary") || "#c2410c",
  };
}

/**
 * Shows an audio sample as a waveform with one selected stretch that can be dragged,
 * resized and played, and cuts the sample down to that stretch.
 */
export function useSampleTrimmer(file: File) {
  const containerRef = useRef<HTMLDivElement>(null);
  const waveSurferRef = useRef<WaveSurfer | null>(null);
  const regionRef = useRef<Region | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isTrimming, setIsTrimming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selection, setSelection] = useState<SampleSelection>({ start: 0, end: 0 });
  const [limits, setLimits] = useState<SelectionLimits | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    let destroyed = false;
    const waveSurfer = WaveSurfer.create({
      container: containerRef.current,
      ...waveformColors(),
      cursorWidth: 2,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      height: 96,
      normalize: true,
    });
    const regions = waveSurfer.registerPlugin(RegionsPlugin.create());
    waveSurferRef.current = waveSurfer;

    waveSurfer.on("decode", (length) => {
      const end = Math.min(length, RECOMMENDED_SAMPLE_SECONDS);
      // Shorter cannot be cloned; longer would not fit the upload limit as a WAV.
      const minLength = Math.min(length, MIN_AUDIO_DURATION_SECONDS);
      const maxLength = maxWavSeconds(MAX_UPLOAD_SIZE_BYTES, TRIMMED_SAMPLE_RATE);
      regionRef.current = regions.addRegion({
        start: 0,
        end,
        minLength,
        maxLength,
        // Regions are elements, not canvas, so they can use the token directly.
        color: "color-mix(in oklab, var(--primary) 22%, transparent)",
        drag: true,
        resize: true,
      });
      setSelection({ start: 0, end });
      setLimits({ duration: length, minLength, maxLength });
      setIsReady(true);
    });
    const stopFollowingRegion = regions.on("region-update", (region) =>
      setSelection({ start: region.start, end: region.end }),
    );
    waveSurfer.on("play", () => setIsPlaying(true));
    waveSurfer.on("pause", () => setIsPlaying(false));
    waveSurfer.on("finish", () => setIsPlaying(false));

    // The browser cannot decode this format; the sample can still be used untrimmed.
    waveSurfer.on("error", () => {
      if (!destroyed) setFailed(true);
    });

    // Failures arrive as the event above: for an unreadable file this never settles.
    waveSurfer.loadBlob(file).catch(() => {});

    const stopFollowingTheme = subscribeToThemeClass(() => waveSurfer.setOptions(waveformColors()));

    return () => {
      destroyed = true;
      stopFollowingTheme();
      stopFollowingRegion();
      regionRef.current = null;
      waveSurferRef.current = null;
      waveSurfer.destroy();
    };
  }, [file]);

  /** Selects another stretch. The caller keeps it within `limits`. */
  const select = useCallback((next: SampleSelection) => {
    // Does not emit "region-update", which is only for the pointer.
    regionRef.current?.setOptions(next);
    setSelection(next);
  }, []);

  /** Plays the selected stretch from its start, or stops it. */
  const toggleSelectionPlayback = useCallback(() => {
    const waveSurfer = waveSurferRef.current;
    if (!waveSurfer) return;

    if (waveSurfer.isPlaying()) {
      waveSurfer.pause();
    } else {
      regionRef.current?.play(true);
    }
  }, []);

  /**
   * The selected stretch as a new mono WAV file. Null if the audio cannot be decoded, or if the
   * editor was closed in the meantime.
   */
  const trim = useCallback(async (): Promise<File | null> => {
    const region = regionRef.current;
    if (!region) return null;
    const { start, end } = region;

    waveSurferRef.current?.pause();
    setIsTrimming(true);
    try {
      // Decoded again rather than taken from the waveform, which wavesurfer.js decodes at
      // 8 kHz: enough to draw it, but it would clone a voice that sounds like a phone call.
      const audio = await new OfflineAudioContext(1, 1, TRIMMED_SAMPLE_RATE).decodeAudioData(
        await file.arrayBuffer(),
      );
      // Closed while decoding: the Member may have removed or replaced this sample since.
      if (regionRef.current !== region) return null;

      const channels = Array.from({ length: audio.numberOfChannels }, (_, index) =>
        audio.getChannelData(index),
      );
      const samples = sliceToMono(channels, audio.sampleRate, start, end);
      const baseName = file.name.replace(/(-trimmed)?\.[^.]+$/, "") || "sample";

      return new File([encodeWav(samples, audio.sampleRate)], `${baseName}-trimmed.wav`, {
        type: "audio/wav",
      });
    } catch {
      setFailed(true);
      return null;
    } finally {
      setIsTrimming(false);
    }
  }, [file]);

  return {
    containerRef,
    isReady,
    isPlaying,
    isTrimming,
    failed,
    selection,
    limits,
    select,
    toggleSelectionPlayback,
    trim,
  };
}
