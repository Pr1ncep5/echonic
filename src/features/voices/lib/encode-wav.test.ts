import { describe, expect, it } from "vitest";

import { encodeWav, maxWavSeconds, sliceToMono } from "./encode-wav";

function text(view: DataView, offset: number, length: number) {
  return String.fromCodePoint(
    ...Array.from({ length }, (_, index) => view.getUint8(offset + index)),
  );
}

describe("sliceToMono", () => {
  it("keeps only the samples between the two times", () => {
    const channel = Float32Array.from({ length: 10 }, (_, index) => index / 10);

    const slice = sliceToMono([channel], 10, 0.2, 0.5);

    expect([...slice].map((sample) => Math.round(sample * 10))).toEqual([2, 3, 4]);
  });

  it("averages the channels into one", () => {
    const slice = sliceToMono([Float32Array.of(1, 0), Float32Array.of(0, 0.5)], 2, 0, 1);

    expect([...slice]).toEqual([0.5, 0.25]);
  });

  it("stays inside the audio when the times lie outside it", () => {
    const slice = sliceToMono([Float32Array.of(0.1, 0.2)], 1, -5, 99);

    expect(slice).toHaveLength(2);
  });

  it("keeps the full duration wherever the stretch starts", () => {
    const channel = new Float32Array(20 * 44100);
    const starts = Array.from({ length: 50 }, (_, index) => index * 0.123457);

    const lengths = starts.map((start) => sliceToMono([channel], 44100, start, start + 10).length);

    expect(new Set(lengths)).toEqual(new Set([441000]));
  });
});

describe("maxWavSeconds", () => {
  it("gives the longest audio that still fits", () => {
    const limit = 20 * 1024 * 1024;
    const seconds = maxWavSeconds(limit, 8000);

    expect(encodeWav(new Float32Array(seconds * 8000), 8000).byteLength).toBeLessThanOrEqual(limit);
    expect((seconds + 1) * 8000 * 2 + 44).toBeGreaterThan(limit);
  });
});

describe("encodeWav", () => {
  it("writes a mono 16-bit PCM header that matches the samples", () => {
    const view = new DataView(encodeWav(new Float32Array(100), 44100));

    expect(text(view, 0, 4)).toBe("RIFF");
    expect(text(view, 8, 4)).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(200);
    expect(view.byteLength).toBe(244);
  });

  it("clips samples louder than full scale instead of wrapping them", () => {
    const view = new DataView(encodeWav(Float32Array.of(2, -2, 0), 8000));

    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
    expect(view.getInt16(48, true)).toBe(0);
  });
});
