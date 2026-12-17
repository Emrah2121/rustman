/**
 * Scores how well `query` matches `text` as a subsequence (case-insensitive).
 * Returns null when not every query character appears in order. Higher is
 * better: consecutive characters, matches at word starts and early matches
 * score more, so "nt" ranks "New tab" above "Environment".
 */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase().replace(/\s+/g, " ").trim();
  if (!q) return 0;
  const t = text.toLowerCase();
  // Initials ("nt" for "New tab") are what people type most deliberately.
  const initials = t.split(/[\s/:._-]+/).filter(Boolean).map((w) => w[0]).join("");
  if (q.length > 1 && !q.includes(" ") && initials.startsWith(q)) return 1500;
  // Whole-substring matches beat scattered ones.
  const at = t.indexOf(q);
  if (at !== -1) return 1000 - at + (at === 0 || /[\s/:._-]/.test(t[at - 1]) ? 200 : 0);

  let score = 0;
  let ti = 0;
  let prev = -2;
  for (const ch of q) {
    if (ch === " ") continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return null;
    const wordStart = found === 0 || /[\s/:._-]/.test(t[found - 1]);
    score += 10 + (found === prev + 1 ? 15 : 0) + (wordStart ? 20 : 0) - Math.min(found - ti, 10);
    prev = found;
    ti = found + 1;
  }
  return score;
}

/** Index ranges of the characters that matched, for highlighting. */
export function fuzzyRanges(query: string, text: string): [number, number][] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const t = text.toLowerCase();
  const at = t.indexOf(q);
  if (at !== -1) return [[at, at + q.length]];
  const out: [number, number][] = [];
  let ti = 0;
  for (const ch of q) {
    if (ch === " ") continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return [];
    const last = out[out.length - 1];
    if (last && last[1] === found) last[1] = found + 1;
    else out.push([found, found + 1]);
    ti = found + 1;
  }
  return out;
}
