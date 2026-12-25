import type { KeyboardEvent } from "react";

import { cn, formatDuration } from "@/lib/utils";

import {
  moveSelection,
  selectionRange,
  type SampleSelection,
  type SelectionLimits,
  type SelectionPart,
} from "../lib/sample-selection";

const PARTS: { part: SelectionPart; label: string }[] = [
  { part: "whole", label: "Move selection" },
  { part: "start", label: "Selection start" },
  { part: "end", label: "Selection end" },
];

const SECONDS_PER_KEY: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
  PageUp: 10,
  PageDown: -10,
};

/**
 * Keyboard and screen reader control of the selection. Lies over the waveform, where the pointer
 * passes through it to the region that wavesurfer.js draws and lets you drag.
 *
 * Plain inputs because they are never seen, only focused: `ui/input` is a styled text field, and
 * `ui/slider` draws its own track and cannot name its thumbs separately.
 */
export function SampleSelectionSliders({
  selection,
  limits,
  onSelect,
}: {
  selection: SampleSelection;
  limits: SelectionLimits;
  onSelect: (selection: SampleSelection) => void;
}) {
  const percent = (seconds: number) => `${(seconds / limits.duration) * 100}%`;
  const seconds = Math.round(selection.end - selection.start);

  return PARTS.map(({ part, label }) => {
    const value = part === "end" ? selection.end : selection.start;
    const moveTo = (to: number) => onSelect(moveSelection(part, to, selection, limits));

    // Home and End are left to the browser, which moves to the ends of the range.
    const handleKeyDown = (event: KeyboardEvent) => {
      const step = SECONDS_PER_KEY[event.key];
      if (step === undefined) return;
      event.preventDefault();
      moveTo(value + (event.shiftKey ? step / 10 : step));
    };

    return (
      <div
        key={part}
        className={cn(
          "pointer-events-none absolute inset-y-0 z-10 rounded-sm ring-ring has-focus-visible:ring-2",
          part !== "whole" && "w-1.5 -translate-x-1/2 has-focus-visible:bg-ring",
        )}
        style={{
          left: percent(value),
          width: part === "whole" ? percent(selection.end - selection.start) : undefined,
        }}
      >
        <input
          type="range"
          className="m-0 block size-full opacity-0"
          aria-label={label}
          aria-valuetext={
            part === "whole"
              ? `${formatDuration(selection.start)} to ${formatDuration(selection.end)}`
              : `${formatDuration(value)}, ${seconds} seconds selected`
          }
          {...selectionRange(part, selection, limits)}
          step="any"
          value={value}
          onKeyDown={handleKeyDown}
          onChange={(event) => moveTo(event.target.valueAsNumber)}
        />
      </div>
    );
  });
}
