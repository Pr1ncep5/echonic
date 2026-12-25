import { describe, expect, it } from "vitest";

import { matchWords } from "./word-match";

const match = (written: string, spoken: string) =>
  matchWords(written.split(" "), spoken.split(" "));

describe("matchWords", () => {
  it("ignores case and punctuation", () => {
    expect(match("Hello, World!", "hello world")).toEqual([0, 1]);
  });

  it("skips words that were misheard, dropped or added", () => {
    expect(match("one two three four", "one tree um four")).toEqual([0, null, null, 3]);
  });

  it("keeps the order when a word is repeated", () => {
    expect(match("the cat and the dog", "the and the dog")).toEqual([0, null, 1, 2, 3]);
  });

  it("does not give up a longer match for an early one", () => {
    expect(match("d a b c", "a b c d")).toEqual([null, 0, 1, 2]);
  });

  it("matches nothing to a word without letters or digits", () => {
    expect(match("one – two", "one - two")).toEqual([0, null, 2]);
  });
});
