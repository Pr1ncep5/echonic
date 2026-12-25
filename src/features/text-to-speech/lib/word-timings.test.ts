import { describe, expect, it } from "vitest";

import { timeWords } from "./word-timings";

/** Words heard one second apart, each half a second long. */
function heard(...words: string[]) {
  return words.map((text, index) => ({ text, start: index, end: index + 0.5 }));
}

describe("timeWords", () => {
  it("gives each word its place in the text and the time it was heard", () => {
    expect(timeWords("Hello, World!", heard("hello", "world"))).toEqual([
      { at: 0, length: 6, start: 0 },
      { at: 7, length: 6, start: 1 },
    ]);
  });

  it("shares the gap between two recognised words among the missed ones, by length", () => {
    const timings = timeWords("start ab abcd finish", [
      { text: "start", start: 0, end: 1 },
      { text: "finish", start: 4, end: 5 },
    ]);

    expect(timings?.map(({ start }) => start)).toEqual([0, 1, 2, 4]);
  });

  it("places missed words at the start and at the end", () => {
    const timings = timeWords("well one two bye", [
      { text: "one", start: 1, end: 2 },
      { text: "two", start: 2, end: 3 },
      { text: "by", start: 3.5, end: 4 },
    ]);

    expect(timings?.map(({ start }) => start)).toEqual([0, 1, 2, 3]);
  });

  it("never goes back in time, even if the recogniser does", () => {
    const timings = timeWords("one two", [
      { text: "one", start: 1, end: 2 },
      { text: "two", start: 1.5, end: 2.5 },
    ]);

    expect(timings?.map(({ start }) => start)).toEqual([1, 2]);
  });

  it("leaves out Tags, which are not spoken", () => {
    const timings = timeWords("Hi [clears throat] there", heard("hi", "there"));

    expect(timings?.map(({ at }) => at)).toEqual([0, 19]);
  });

  it("gives up when the audio says something else", () => {
    expect(timeWords("one two three four", heard("completely", "different"))).toBeNull();
    expect(timeWords("one two three", heard("one"))).toBeNull();
    expect(timeWords("one two", [])).toBeNull();
    expect(timeWords("...", heard("one"))).toBeNull();
  });
});
