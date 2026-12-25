"use client";

import { Waveform } from "@/components/ui/eleven-labs/waveform";
import { useThemeColor } from "@/hooks/use-theme-color";

const BARS = { barWidth: 3, barGap: 2, barRadius: 2, fadeEdges: false, height: "100%" };

/** A Generation's waveform, with the part already played (0 to 1) in the brand colour. */
export function GenerationWaveform({ peaks, played }: { peaks: number[]; played: number }) {
  const restColor = useThemeColor("--muted-foreground");
  const playedColor = useThemeColor("--primary");

  return (
    <div className="relative h-32 w-full">
      <Waveform data={peaks} barColor={restColor} {...BARS} />
      {/* The same drawing on top, uncovered from the left as it plays. */}
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${(1 - played) * 100}% 0 0)` }}>
        <Waveform data={peaks} barColor={playedColor} {...BARS} />
      </div>
      <div
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-primary"
        style={{ left: `${played * 100}%` }}
      />
    </div>
  );
}
