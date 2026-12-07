import { isSuit } from './tiles';

export type HandType = 'standard' | 'sevenPairs' | 'thirteenOrphans';

const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

function sets(c: number[], start: number): boolean {
  let i = start;
  while (i < 34 && c[i] === 0) i++;
  if (i >= 34) return true;
  if (c[i] >= 3) {
    c[i] -= 3;
    const ok = sets(c, i);
    c[i] += 3;
    if (ok) return true;
  }
  if (isSuit(i) && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
    c[i]--; c[i + 1]--; c[i + 2]--;
    const ok = sets(c, i);
    c[i]++; c[i + 1]++; c[i + 2]++;
    if (ok) return true;
  }
  return false;
}

/**
 * Is this concealed hand (kind counts) a winning hand?
 * `melds` = number of exposed/declared melds (kongs count as one set).
 * Expects 14 - 3*melds tiles in total.
 */
export function canWin(c: number[], melds: number): HandType | null {
  let total = 0;
  for (let k = 0; k < 34; k++) total += c[k];
  if (total !== 14 - 3 * melds) return null;

  for (let p = 0; p < 34; p++) {
    if (c[p] >= 2) {
      c[p] -= 2;
      const ok = sets(c, 0);
      c[p] += 2;
      if (ok) return 'standard';
    }
  }
  if (melds === 0) {
    let pairs = 0;
    let clean = true;
    for (let k = 0; k < 34; k++) {
      if (c[k] === 2) pairs++;
      else if (c[k] !== 0) { clean = false; break; }
    }
    if (clean && pairs === 7) return 'sevenPairs';

    let all = true;
    let dup = false;
    for (const k of ORPHANS) {
      if (c[k] === 0) { all = false; break; }
      if (c[k] === 2) dup = true;
    }
    if (all && dup) return 'thirteenOrphans';
  }
  return null;
}

/** Kinds that would complete a (13 - 3*melds)-tile hand. */
export function waits(c: number[], melds: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < 34; k++) {
    if (c[k] >= 4) continue;
    c[k]++;
    if (canWin(c, melds)) out.push(k);
    c[k]--;
  }
  return out;
}
