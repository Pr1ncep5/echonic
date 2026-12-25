import { describe, expect, it } from "vitest";

import { moveSelection } from "./sample-selection";

const limits = { duration: 60, minLength: 10, maxLength: 40 };
const selection = { start: 5, end: 35 };

describe("moveSelection", () => {
  it("moves the whole selection without changing its length", () => {
    expect(moveSelection("whole", 12, selection, limits)).toEqual({ start: 12, end: 42 });
  });

  it("keeps the whole selection inside the sample", () => {
    expect(moveSelection("whole", -3, selection, limits)).toEqual({ start: 0, end: 30 });
    expect(moveSelection("whole", 99, selection, limits)).toEqual({ start: 30, end: 60 });
  });

  it("moves one edge and leaves the other", () => {
    expect(moveSelection("start", 8, selection, limits)).toEqual({ start: 8, end: 35 });
    expect(moveSelection("end", 30, selection, limits)).toEqual({ start: 5, end: 30 });
  });

  it("never makes the selection shorter than the minimum", () => {
    expect(moveSelection("start", 34, selection, limits)).toEqual({ start: 25, end: 35 });
    expect(moveSelection("end", 0, selection, limits)).toEqual({ start: 5, end: 15 });
  });

  it("never makes the selection longer than the maximum", () => {
    expect(moveSelection("end", 60, selection, limits)).toEqual({ start: 5, end: 45 });
    expect(moveSelection("start", 0, { start: 20, end: 55 }, limits)).toEqual({
      start: 15,
      end: 55,
    });
  });

  it("keeps a sample at the minimum length whole", () => {
    const short = { duration: 10, minLength: 10, maxLength: 40 };
    for (const part of ["whole", "start", "end"] as const) {
      expect(moveSelection(part, 5, { start: 0, end: 10 }, short)).toEqual({ start: 0, end: 10 });
    }
  });
});
