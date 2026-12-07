/**
 * Nearest string suggestion (simple Levenshtein) for diagnostic autofixes.
 */

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const row = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) row[j] = j;

  for (let i = 1; i <= m; i++) {
    let prev = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = row[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(
        (row[j] ?? 0) + 1, // deletion
        (row[j - 1] ?? 0) + 1, // insertion
        prev + cost, // substitution
      );
      prev = tmp;
    }
  }
  return row[n] ?? 0;
}

/** Alias used by theme-key suggestion threshold. */
export function distance(a: string, b: string): number {
  return levenshtein(a, b);
}

/**
 * Return the closest option to `input`, or undefined if `options` is empty.
 * Prefer shorter distance; on a tie prefer shorter option then lexicographic.
 */
export function closest(input: string, options: readonly string[]): string | undefined {
  if (options.length === 0) return undefined;
  let best = options[0] ?? "";
  let bestDist = levenshtein(input, best);
  for (let i = 1; i < options.length; i++) {
    const opt = options[i] ?? "";
    const d = levenshtein(input, opt);
    if (d < bestDist || (d === bestDist && (opt.length < best.length || (opt.length === best.length && opt < best)))) {
      best = opt;
      bestDist = d;
    }
  }
  return best;
}
