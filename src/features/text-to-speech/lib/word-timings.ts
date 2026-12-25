import type { Word } from "@/lib/api/speech";
import { matchWords } from "@/lib/word-match";

/** When a word of a Generation's text is spoken. */
export interface WordTiming {
  /** Where the word is in the text. */
  readonly at: number;
  readonly length: number;
  /** Seconds from the start of the audio. */
  readonly start: number;
}

/** With fewer of its words recognised, the text cannot be followed in the audio. */
const MIN_MATCHED_SHARE = 0.5;

/** The words of the text. Tags such as [laugh] are not spoken, so they are left out. */
function wordsOf(text: string) {
  const withoutTags = text.replace(/\[[^\]]*\]/g, (tag) => " ".repeat(tag.length));
  return [...withoutTags.matchAll(/\S+/g)].map((match) => ({ word: match[0], at: match.index }));
}

/**
 * When each word of `text` is spoken, given the words that were recognised in its audio. The
 * ones that were not share the time between their neighbours. Null if the two differ too much.
 */
export function timeWords(text: string, spoken: readonly Word[]): WordTiming[] | null {
  const written = wordsOf(text);
  const matches = matchWords(
    written.map(({ word }) => word),
    spoken.map((word) => word.text),
  );
  const matched = matches.filter((match) => match !== null).length;
  if (matched === 0 || matched / written.length < MIN_MATCHED_SHARE) return null;

  const timings: WordTiming[] = [];
  let time = 0;
  let missed: typeof written = [];
  /** Spreads the words missed so far, by their length, over the time up to `until`. */
  const placeMissed = (until: number) => {
    const letters = missed.reduce((total, { word }) => total + word.length, 0);
    const perLetter = (until - time) / letters;
    for (const { word, at } of missed) {
      timings.push({ at, length: word.length, start: time });
      time += perLetter * word.length;
    }
    missed = [];
  };

  written.forEach(({ word, at }, index) => {
    const heard = spoken[matches[index] ?? -1];
    if (!heard) {
      missed.push({ word, at });
      return;
    }
    const start = Math.max(time, heard.start);
    placeMissed(start);
    timings.push({ at, length: word.length, start });
    time = Math.max(start, heard.end);
  });
  placeMissed(Math.max(time, spoken.at(-1)?.end ?? 0));

  return timings;
}
