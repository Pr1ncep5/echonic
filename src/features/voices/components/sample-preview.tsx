"use client";

import { FileAudio, Pause, Play, Scissors, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAudioDuration } from "@/hooks/use-audio-duration";
import { useAudioPlayback } from "@/hooks/use-audio-playback";
import { formatDuration, formatFileSize } from "@/lib/utils";

import { SampleTrimEditor } from "./sample-trim-editor";

/** The chosen sample for Voice cloning: listen to it, trim it, or remove it. */
export function SamplePreview({
  file,
  onFileChange,
  isTrimming,
  onTrimmingChange,
}: {
  file: File;
  onFileChange: (file: File | null) => void;
  /** Whether the trim editor is open. The form holds this, to not submit an unfinished trim. */
  isTrimming: boolean;
  onTrimmingChange: (isTrimming: boolean) => void;
}) {
  const { isPlaying, isLoading, togglePlay } = useAudioPlayback(file);
  const duration = useAudioDuration(file);

  const toggleTrimming = () => {
    // The trim editor has a player of its own. Also stops a sample that is about to play.
    if (isPlaying || isLoading) togglePlay();
    onTrimmingChange(!isTrimming);
  };

  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex items-center gap-3 p-4">
        <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
          <FileAudio className="size-5 text-muted-foreground" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatFileSize(file.size)}
            {duration !== null && ` · ${formatDuration(duration)}`}
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={togglePlay}
          disabled={isTrimming}
          aria-label={isPlaying ? "Pause sample" : "Play sample"}
        >
          {isPlaying ? <Pause /> : <Play />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={toggleTrimming}
          aria-label="Trim sample"
          aria-expanded={isTrimming}
        >
          <Scissors />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onFileChange(null)}
          aria-label="Remove sample"
        >
          <X />
        </Button>
      </div>

      {isTrimming && (
        <SampleTrimEditor
          file={file}
          onApply={onFileChange}
          onCancel={() => onTrimmingChange(false)}
        />
      )}
    </div>
  );
}
