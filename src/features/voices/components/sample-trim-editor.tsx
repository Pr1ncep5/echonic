"use client";

import { Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatDuration } from "@/lib/utils";

import { MIN_AUDIO_DURATION_SECONDS, RECOMMENDED_SAMPLE_SECONDS } from "../data/upload-limits";
import { useSampleTrimmer } from "../hooks/use-sample-trimmer";
import { SampleSelectionSliders } from "./sample-selection-sliders";

/** Lets the Member cut a sample down to its best stretch before a Voice is cloned from it. */
export function SampleTrimEditor({
  file,
  onApply,
  onCancel,
}: {
  file: File;
  onApply: (trimmed: File) => void;
  onCancel: () => void;
}) {
  const {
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
  } = useSampleTrimmer(file);

  const apply = async () => {
    const trimmed = await trim();
    if (trimmed) onApply(trimmed);
  };

  if (failed) {
    return (
      <div className="flex items-center justify-between gap-3 border-t p-4">
        <p className="text-sm text-muted-foreground">
          This format can&apos;t be trimmed in the browser. You can still use the whole sample.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-t p-4">
      <div className="relative h-24">
        {!isReady && <Skeleton className="absolute inset-0" />}
        <div ref={containerRef} className={cn("h-24", !isReady && "opacity-0")} />
        {limits && (
          <SampleSelectionSliders selection={selection} limits={limits} onSelect={select} />
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Drag the highlighted stretch or its edges
        <span className="pointer-coarse:hidden">
          , or Tab to it and use the arrow keys (Shift for finer steps)
        </span>
        . {MIN_AUDIO_DURATION_SECONDS} to {RECOMMENDED_SAMPLE_SECONDS} seconds of one clear speaker
        works best.
      </p>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="rounded-full"
            disabled={!isReady || isTrimming}
            onClick={toggleSelectionPlayback}
            aria-label={isPlaying ? "Pause selection" : "Play selection"}
          >
            {isPlaying ? <Pause /> : <Play />}
          </Button>
          {/* Not announced: the sliders already say the same. */}
          <output className="text-sm tabular-nums" aria-live="off">
            {formatDuration(selection.start)} – {formatDuration(selection.end)}
            <span className="text-muted-foreground">
              &nbsp;({Math.round(selection.end - selection.start)} s)
            </span>
          </output>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={!isReady || isTrimming} onClick={apply}>
            {isTrimming ? "Trimming..." : "Trim"}
          </Button>
        </div>
      </div>
    </div>
  );
}
