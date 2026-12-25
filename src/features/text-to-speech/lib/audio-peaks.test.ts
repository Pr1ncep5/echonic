import { describe, expect, it } from "vitest";

import { peaksOf } from "./audio-peaks";

describe("peaksOf", () => {
  it("takes the loudest sample of each slice, whether above or below zero", () => {
    expect(peaksOf(Float32Array.of(0.25, -1, 0.5, 0), 2)).toEqual([1, 0.5]);
  });

  it("scales quiet audio up to the full height", () => {
    expect(peaksOf(Float32Array.of(0.125, 0.25), 2)).toEqual([0.5, 1]);
  });

  it("includes the end when the audio does not divide evenly", () => {
    expect(peaksOf(Float32Array.of(0, 0, 0, 0, 1), 2)).toEqual([0, 1]);
  });

  it("keeps silence flat", () => {
    expect(peaksOf(new Float32Array(4), 2)).toEqual([0, 0]);
  });
});
