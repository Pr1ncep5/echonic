/** The stretch of a sample that is kept when it is trimmed, in seconds. */
export interface SampleSelection {
  start: number;
  end: number;
}

export interface SelectionLimits {
  duration: number;
  minLength: number;
  maxLength: number;
}

export type SelectionPart = "whole" | "start" | "end";

/** How far one part of the selection can move, in seconds, while the rest stays valid. */
export function selectionRange(
  part: SelectionPart,
  { start, end }: SampleSelection,
  { duration, minLength, maxLength }: SelectionLimits,
): { min: number; max: number } {
  switch (part) {
    case "whole":
      return { min: 0, max: duration - (end - start) };
    case "start":
      return { min: Math.max(0, end - maxLength), max: end - minLength };
    case "end":
      return { min: start + minLength, max: Math.min(duration, start + maxLength) };
  }
}

/** Moves one part of the selection to the given second, or as close to it as the limits allow. */
export function moveSelection(
  part: SelectionPart,
  to: number,
  selection: SampleSelection,
  limits: SelectionLimits,
): SampleSelection {
  const { min, max } = selectionRange(part, selection, limits);
  const position = Math.max(min, Math.min(max, to));

  switch (part) {
    case "whole":
      return { start: position, end: position + (selection.end - selection.start) };
    case "start":
      return { ...selection, start: position };
    case "end":
      return { ...selection, end: position };
  }
}
