"use client";

import { useState } from "react";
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
}: {
  file: File;
  onFileChange: (file: File | null) => void;
}) {
  const { isPlaying, togglePlay } = useAudioPlayback(file);
  const duration = useAudioDuration(file);
  const [isTrimming, setIsTrimming] = useState(false);

  const toggleTrimming = () => {
    // The trim editor has a player of its own.
    if (isPlaying) togglePlay();
    setIsTrimming((open) => !open);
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
          onApply={(trimmed) => {
            onFileChange(trimmed);
            setIsTrimming(false);
          }}
          onCancel={() => setIsTrimming(false)}
        />
      )}
    </div>
  );
}
