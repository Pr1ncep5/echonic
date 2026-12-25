"use client";

import { useCallback, useEffect, useState } from "react";

export interface Microphone {
  deviceId: string;
  label: string;
}

// Chrome also lists these, which stand for whichever real microphone currently has the role.
const ALIAS_IDS = new Set(["default", "communications"]);

/** The connected microphones, once the user has allowed access; browsers hide them until then. */
export function useMicrophones() {
  const [microphones, setMicrophones] = useState<Microphone[]>([]);

  const refresh = useCallback(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    setMicrophones(
      devices
        .filter(({ kind, label, deviceId }) => {
          return kind === "audioinput" && label !== "" && !ALIAS_IDS.has(deviceId);
        })
        .map(({ deviceId, label }) => ({ deviceId, label })),
    );
  }, []);

  useEffect(() => {
    // Missing on pages served over plain http.
    if (!("mediaDevices" in navigator)) return;

    const handleChange = () => {
      refresh().catch(() => {});
    };
    handleChange();
    navigator.mediaDevices.addEventListener("devicechange", handleChange);
    return () => navigator.mediaDevices.removeEventListener("devicechange", handleChange);
  }, [refresh]);

  /** Asks for access if needed, to fill the list. Without it the list stays empty. */
  const requestAccess = useCallback(async () => {
    if (microphones.length > 0) return;

    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Before the stream is stopped: Firefox may hide the names again afterwards.
      await refresh();
    } catch {
      // Denied, or there is no microphone. Recording explains that; the default stays selected.
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
    }
  }, [microphones.length, refresh]);

  return { microphones, requestAccess };
}
