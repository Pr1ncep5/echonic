"use client";

import type { KeyboardEvent, ReactNode } from "react";

import { cn, formatDuration } from "@/lib/utils";

const SECONDS_PER_KEY: Partial<Record<string, number>> = {
  ArrowRight: 5,
  ArrowUp: 5,
  ArrowLeft: -5,
  ArrowDown: -5,
};

/**
 * Lets the Member move through audio by pointer or keyboard. `children` draw the position;
 * the control is an invisible range input on top of them.
 */
export function SeekBar({
  currentTime,
  duration,
  onSeek,
  className,
  children,
}: {
  currentTime: number;
  /** 0 until known, which disables the control. */
  duration: number;
  onSeek: (seconds: number) => void;
  className?: string;
  children: ReactNode;
}) {
  // Page Up, Page Down, Home and End are left to the browser.
  const handleKeyDown = (event: KeyboardEvent) => {
    const step = SECONDS_PER_KEY[event.key];
    if (step === undefined) return;
    event.preventDefault();
    onSeek(currentTime + step);
  };

  return (
    <div className={cn("relative rounded-md ring-ring has-focus-visible:ring-2", className)}>
      {children}
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}
        min={0}
        max={duration}
        step="any"
        value={currentTime}
        disabled={duration === 0}
        onKeyDown={handleKeyDown}
        onChange={(event) => onSeek(event.target.valueAsNumber)}
        // Half a thumb wider on each side, so that a click lands exactly under the pointer.
        className="absolute inset-y-0 -left-2 m-0 h-full w-[calc(100%+1rem)] cursor-pointer opacity-0 disabled:cursor-default"
      />
    </div>
  );
}
