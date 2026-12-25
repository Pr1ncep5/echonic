"use client";

import { Download, Pause, Play, Redo, Undo } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VoiceAvatar } from "@/components/voice-avatar/voice-avatar";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDuration } from "@/lib/utils";

import { useAudioPeaks } from "../hooks/use-audio-peaks";
import { useGenerationPlayback } from "../hooks/use-generation-playback";
import { downloadGeneration } from "../lib/download-generation";
import { GenerationWaveform } from "./generation-waveform";
import { PlaybackSpeed } from "./playback-speed";
import { SeekBar } from "./seek-bar";

const SKIP_SECONDS = 10;

/** Plays a Generation: a compact bar on a phone, a panel with the waveform on desktop. */
export function GenerationPlayer({
  audioUrl,
  voice,
  text,
}: {
  audioUrl: string;
  voice: { id?: string; name: string };
  text: string;
}) {
  const {
    audioRef,
    isPlaying,
    failed,
    currentTime,
    duration,
    speed,
    togglePlay,
    seekTo,
    changeSpeed,
  } = useGenerationPlayback(audioUrl);
  const isMobile = useIsMobile();
  const { data: peaks, isPending } = useAudioPeaks(audioUrl, {
    // `isMobile` is false on a phone too until the page has hydrated. The duration is only known
    // after that, so waiting for it saves a phone from downloading audio for a hidden waveform.
    enabled: !isMobile && duration > 0,
  });

  const played = duration > 0 ? currentTime / duration : 0;
  const download = () => downloadGeneration(audioUrl, text);

  return (
    <div className="border-t p-4 lg:flex lg:h-full lg:flex-1 lg:flex-col lg:gap-8 lg:p-6">
      <audio ref={audioRef} src={audioUrl} preload="metadata">
        <track kind="captions" />
      </audio>

      <h3 className="hidden font-semibold text-foreground lg:block">Result</h3>

      <div className="hidden flex-1 items-center justify-center lg:flex">
        {failed ? (
          <LoadFailed />
        ) : isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <SeekBar currentTime={currentTime} duration={duration} onSeek={seekTo} className="w-full">
            {/* Without peaks (the browser could not decode it) this is a flat line. */}
            <GenerationWaveform peaks={peaks ?? []} played={played} />
          </SeekBar>
        )}
      </div>

      <p className="hidden text-center text-3xl font-semibold tabular-nums tracking-tight text-foreground lg:block">
        {formatDuration(currentTime)}&nbsp;
        <span className="text-muted-foreground">/&nbsp;{formatDuration(duration)}</span>
      </p>

      <div className="grid grid-cols-[1fr_auto] items-center gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-medium text-foreground">{text}</p>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <VoiceAvatar seed={voice.id ?? voice.name} name={voice.name} className="shrink-0" />
            <span className="truncate">{voice.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:justify-center lg:gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={download}
            aria-label="Download"
          >
            <Download className="size-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon-lg"
            className="hidden flex-col lg:inline-flex"
            onClick={() => seekTo(currentTime - SKIP_SECONDS)}
            disabled={duration === 0}
            aria-label={`Back ${SKIP_SECONDS} seconds`}
          >
            <Undo className="-mb-1 size-4" />
            <span className="text-[10px] font-medium">{SKIP_SECONDS}</span>
          </Button>

          {/* Not disabled until the length is known: a phone may only load audio once it plays. */}
          <Button
            size="icon-lg"
            className="rounded-full"
            onClick={togglePlay}
            disabled={failed}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? (
              <Pause className="fill-background" />
            ) : (
              <Play className="fill-background" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon-lg"
            className="hidden flex-col lg:inline-flex"
            onClick={() => seekTo(currentTime + SKIP_SECONDS)}
            disabled={duration === 0}
            aria-label={`Forward ${SKIP_SECONDS} seconds`}
          >
            <Redo className="-mb-1 size-4" />
            <span className="text-[10px] font-medium">{SKIP_SECONDS}</span>
          </Button>
        </div>

        <div className="hidden items-center justify-end gap-2 lg:flex">
          <PlaybackSpeed speed={speed} onChange={changeSpeed} />
          <Button size="sm" onClick={download}>
            <Download className="size-4" />
            Download
          </Button>
        </div>
      </div>

      <div className="mt-3 lg:hidden">
        {failed ? (
          <LoadFailed />
        ) : (
          <div className="flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
            {formatDuration(currentTime)}
            <SeekBar
              currentTime={currentTime}
              duration={duration}
              onSeek={seekTo}
              className="flex-1 py-3"
            >
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary" style={{ width: `${played * 100}%` }} />
              </div>
            </SeekBar>
            {formatDuration(duration)}
            <PlaybackSpeed speed={speed} onChange={changeSpeed} />
          </div>
        )}
      </div>
    </div>
  );
}

function LoadFailed() {
  return (
    <p className="text-sm text-muted-foreground">
      The audio couldn&apos;t be loaded. Reload the page to try again.
    </p>
  );
}
