"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Sentry from "@sentry/nextjs";

import { isMobileViewport } from "@/hooks/use-mobile";
import { claimPlayback, releasePlayback } from "@/lib/exclusive-playback";

const EVENTS = [
  "play",
  "pause",
  "ended",
  "timeupdate",
  "durationchange",
  "ratechange",
  "loadstart",
  "error",
] as const;

/** Plays the audio at `url` through the `<audio>` element that gets `audioRef`. */
export function useGenerationPlayback(url: string) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  // 0 until known.
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const readState = () => {
      setIsPlaying(!audio.paused);
      setFailed(audio.error !== null);
      setCurrentTime(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setSpeed(audio.playbackRate);
    };
    const handlePlay = () => claimPlayback(audio);
    const handleError = () => {
      Sentry.logger.error("Generation audio failed to load", { url, code: audio.error?.code });
    };

    EVENTS.forEach((event) => audio.addEventListener(event, readState));
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("error", handleError);
    // The server renders the element, so the audio may have loaded before this ran.
    readState();

    // A result starts by itself on desktop only: on a phone, sound nobody asked for is unwelcome.
    if (!isMobileViewport()) {
      // Rejected when the browser blocks it; the button then simply stays on "Play".
      audio.play().catch(() => {});
    }

    return () => {
      EVENTS.forEach((event) => audio.removeEventListener(event, readState));
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("error", handleError);
      audio.pause();
      releasePlayback(audio);
    };
  }, [url]);

  // "timeupdate" fires about four times a second, which makes the position jump in a short clip.
  useEffect(() => {
    if (!isPlaying) return;

    let frame = requestAnimationFrame(function follow() {
      if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      // Rejected when the browser blocks it or the audio cannot be loaded.
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;

    audio.currentTime = Math.max(0, Math.min(audio.duration, seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  const changeSpeed = useCallback((next: number) => {
    // Comes back as "ratechange", like every other change of the element.
    if (audioRef.current) audioRef.current.playbackRate = next;
  }, []);

  return {
    audioRef,
    isPlaying,
    failed,
    currentTime,
    duration,
    speed,
    togglePlay,
    seekTo,
    changeSpeed,
  };
}
