/** Letters and digits only, in lower case, so that "Hello," and "hello" are the same word. */
export function comparableWord(word: string): string {
  return word
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * For each written word, the index of the spoken word it corresponds to, or null.
 *
 * Speech recognition mishears, merges and drops words, so the two rarely match one to one, but
 * the words they share are in the same order. This finds the most words that can be paired that
 * way (their longest common subsequence).
 */
export function matchWords(
  written: readonly string[],
  spoken: readonly string[],
): (number | null)[] {
  const a = written.map(comparableWord);
  const b = spoken.map(comparableWord);

  const isMatch = (w: number, s: number) => a[w] !== "" && a[w] === b[s];

  // pairs[w * columns + s]: the most pairs possible from written word w and spoken word s on.
  const columns = b.length + 1;
  const pairs = new Uint16Array((a.length + 1) * columns);

  const pairsFrom = (w: number, s: number) => pairs[w * columns + s] ?? 0;

  for (let w = a.length - 1; w >= 0; w--) {
    for (let s = b.length - 1; s >= 0; s--) {
      pairs[w * columns + s] = isMatch(w, s)
        ? pairsFrom(w + 1, s + 1) + 1
        : Math.max(pairsFrom(w + 1, s), pairsFrom(w, s + 1));
    }
  }

  let s = 0;
  
  return a.map((_, w) => {
    while (s < b.length && !isMatch(w, s) && pairsFrom(w, s + 1) > pairsFrom(w + 1, s)) s++;
    return s < b.length && isMatch(w, s) ? s++ : null;
  });
}
