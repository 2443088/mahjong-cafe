import { canWin } from './win';
import { countKinds, isSuit, kindOf } from './tiles';

export type ClaimKind = 'CHOW' | 'PONG' | 'KONG' | 'HU';

/** HU outranks PONG/KONG, which outrank CHOW. */
export const PRI: Record<ClaimKind, number> = { HU: 3, KONG: 2, PONG: 2, CHOW: 1 };

export interface ClaimOpt {
  kind: ClaimKind;
  chows?: [number, number][];
}

/** What can `seat` claim on a discard of kind `dk` thrown by `from`? */
export function claimOptions(c: number[], melds: number, dk: number, seat: number, from: number): ClaimOpt[] {
  const o: ClaimOpt[] = [];
  c[dk]++;
  if (canWin(c, melds)) o.push({ kind: 'HU' });
  c[dk]--;
  if (c[dk] >= 3) o.push({ kind: 'KONG' });
  if (c[dk] >= 2) o.push({ kind: 'PONG' });
  if (seat === (from + 1) % 4 && isSuit(dk)) {
    const r = dk % 9;
    const ch: [number, number][] = [];
    if (r >= 2 && c[dk - 2] > 0 && c[dk - 1] > 0) ch.push([dk - 2, dk - 1]);
    if (r >= 1 && r <= 7 && c[dk - 1] > 0 && c[dk + 1] > 0) ch.push([dk - 1, dk + 1]);
    if (r <= 6 && c[dk + 1] > 0 && c[dk + 2] > 0) ch.push([dk + 1, dk + 2]);
    if (ch.length) o.push({ kind: 'CHOW', chows: ch });
  }
  return o;
}

/** Strict validation of a claim attempt, including the exact tiles the player selected. */
export function validateClaim(
  hand: number[],
  dk: number,
  kind: ClaimKind,
  tileIds: number[],
  seat: number,
  from: number,
  melds: number,
): boolean {
  if (kind === 'HU') {
    const c = countKinds(hand);
    c[dk]++;
    return canWin(c, melds) !== null;
  }
  if (new Set(tileIds).size !== tileIds.length) return false;
  if (!tileIds.every((id) => hand.includes(id))) return false;
  const ks = tileIds.map(kindOf);
  if (kind === 'PONG') return ks.length === 2 && ks.every((k) => k === dk);
  if (kind === 'KONG') return ks.length === 3 && ks.every((k) => k === dk);
  // CHOW
  if (seat !== (from + 1) % 4 || !isSuit(dk) || ks.length !== 2) return false;
  const run = [ks[0], ks[1], dk].sort((a, b) => a - b);
  const suit = Math.floor(dk / 9);
  return run.every((k) => Math.floor(k / 9) === suit) && run[1] - run[0] === 1 && run[2] - run[1] === 1;
}
