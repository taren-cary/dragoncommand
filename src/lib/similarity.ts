/** Rough title similarity for "looks like this already exists" hints. */
const STOP = new Set(["the", "a", "an", "to", "for", "of", "and", "my", "on", "at", "in"]);

function tokens(s: string) {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w && !STOP.has(w)),
  );
}

export function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

export function findDuplicate<T extends { title: string }>(title: string, pool: T[], threshold = 0.6): T | null {
  let best: T | null = null;
  let bestScore = threshold;
  for (const item of pool) {
    const s = similarity(title, item.title);
    if (s >= bestScore) {
      best = item;
      bestScore = s;
    }
  }
  return best;
}
