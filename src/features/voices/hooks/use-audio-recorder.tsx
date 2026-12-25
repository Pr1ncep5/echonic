import { useState, useRef, useCallback, useEffect } from "react";
import type RecordRTCType from "recordrtc";
import WaveSurfer from "wavesurfer.js";
import RecordPlugin from "wavesurfer.js/dist/plugins/record.esm.js";

import { readThemeColor, subscribeToThemeClass } from "@/lib/theme-color";

function waveformColor() {
  return readThemeColor("--muted-foreground") || "#71717a";
}

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Set from the click on Record until cleanup. Starting waits for the permission prompt, and
  // by the time it is answered the Member may have left or cancelled.
  const sessionRef = useRef<symbol | null>(null);
  const recorderRef = useRef<RecordRTCType | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const micStreamRef = useRef<{ onDestroy: () => void } | null>(null);

  const destroyWaveSurfer = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.onDestroy();
      micStreamRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.destroy();
      wsRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    sessionRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current) {
      recorderRef.current.destroy();
      recorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    destroyWaveSurfer();
  }, [destroyWaveSurfer]);

  // Leaving in the middle of a recording must turn the microphone off.
  useEffect(() => cleanup, [cleanup]);

  useEffect(() => {
    if (!isRecording || !containerRef.current || !streamRef.current) return;

    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: waveformColor(),
      height: 144,
      barWidth: 1,
      barGap: 2,
      barRadius: 1,
      cursorWidth: 0,
      barMinHeight: 10,
      barHeight: 2,
      normalize: true,
    });

    wsRef.current = ws;

    const record = ws.registerPlugin(
      RecordPlugin.create({
        scrollingWaveform: true,
      }),
    );

    const handle = record.renderMicStream(streamRef.current);
    micStreamRef.current = handle;

    const stopFollowingTheme = subscribeToThemeClass(() =>
      ws.setOptions({ waveColor: waveformColor() }),
    );

    return () => {
      stopFollowingTheme();
      destroyWaveSurfer();
    };
  }, [isRecording, destroyWaveSurfer]);

  /** Records with the given microphone, or with the system's default one. */
  const startRecording = useCallback(
    async (deviceId?: string) => {
      if (sessionRef.current) return;
      const session = Symbol("recording");
      sessionRef.current = session;

      try {
        setError(null);
        setElapsedTime(0);

        const stream = await navigator.mediaDevices.getUserMedia({
          // "exact", so that a missing microphone is an error and not silently another one.
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        });
        if (sessionRef.current !== session) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        const { default: RecordRTC, StereoAudioRecorder } = await import("recordrtc");
        // Cleanup has already stopped the stream in this case.
        if (sessionRef.current !== session) return;

        const recorder = new RecordRTC(stream, {
          recorderType: StereoAudioRecorder,
          mimeType: "audio/wav",
          numberOfAudioChannels: 1,
          desiredSampRate: 44100,
        });

        recorderRef.current = recorder;
        recorder.startRecording();
        setIsRecording(true);

        const startTime = Date.now();
        timerRef.current = setInterval(() => {
          setElapsedTime((Date.now() - startTime) / 1000);
        }, 100);
      } catch (err) {
        if (sessionRef.current !== session) return;
        cleanup();

        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setError(
            "Microphone access denied. Please allow microphone access in your browser settings.",
          );
        } else {
          setError("Failed to access microphone. Please check your device.");
        }
      }
    },
    [cleanup],
  );

  const stopRecording = useCallback(
    (onBlob?: (blob: Blob) => void) => {
      const recorder = recorderRef.current;
      if (!recorder) return;

      recorder.stopRecording(() => {
        // Left while the recording was being finished: the recorder is already destroyed.
        if (recorderRef.current !== recorder) return;

        const blob = recorder.getBlob();
        setIsRecording(false);
        cleanup();
        onBlob?.(blob);
      });
    },
    [cleanup],
  );

  const resetRecording = useCallback(() => {
    cleanup();
    setIsRecording(false);
    setElapsedTime(0);
    setError(null);
  }, [cleanup]);

  return {
    isRecording,
    elapsedTime,
    containerRef,
    error,
    startRecording,
    stopRecording,
    resetRecording,
  };
}
