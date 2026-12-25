"use client";

import { useCallback, useSyncExternalStore } from "react";

import { readThemeColor, subscribeToThemeClass } from "@/lib/theme-color";

/** The current colour of a token such as "--primary", for canvases. Empty on the server. */
export function useThemeColor(token: string): string {
  const read = useCallback(() => readThemeColor(token), [token]);
  return useSyncExternalStore(subscribeToThemeClass, read, () => "");
}
