"use client";

import { useEffect, useState } from "react";

/** The length of an audio file in seconds, or null until known or if the browser cannot tell. */
export function useAudioDuration(file: File): number | null {
  const [measured, setMeasured] = useState<{ file: File; seconds: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    const measure = () => setMeasured({ file, seconds: audio.duration });
    audio.addEventListener("loadedmetadata", measure);
    audio.src = url;

    return () => {
      audio.removeEventListener("loadedmetadata", measure);
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Another file's length must not show while this one is read. Some formats, such as WebM
  // from a browser recorder, report Infinity.
  if (measured?.file !== file || !Number.isFinite(measured.seconds)) return null;
  return measured.seconds;
}
