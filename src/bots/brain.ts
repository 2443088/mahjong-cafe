import { claimOptions, type ClaimKind } from '../engine/claims';
import type { Rng } from '../engine/rng';
import { countKinds, isHonor, isSuit, kindOf } from '../engine/tiles';
import type { Cmd, GameState, Meld } from '../engine/types';
import { canWin, waits } from '../engine/win';

export interface Persona {
  name: string;
  avatar: number; // 1: ag-1, 2: ag-2, 3: ag-3, 4: ab-1, 5: ab-2, 6: ab-3
  /** probability of taking each claim when available (HU is always taken) */
  pong: number;
  chow: number;
  kong: number;
}

export const PERSONAS: Persona[] = [
  { name: 'Wendy', avatar: 1, pong: 0.45, chow: 0.5, kong: 0.35 },
  { name: 'Adel', avatar: 2, pong: 0.55, chow: 0.4, kong: 0.45 },
  { name: 'Kathrine', avatar: 3, pong: 0.6, chow: 0.3, kong: 0.5 },
  { name: 'Jeno', avatar: 4, pong: 0.7, chow: 0.25, kong: 0.6 },
  { name: 'Rafa', avatar: 5, pong: 0.5, chow: 0.45, kong: 0.4 },
  { name: 'Axel', avatar: 6, pong: 0.8, chow: 0.15, kong: 0.7 },
];

/** Heuristic tile value: higher = keep. */
function keepScore(c: number[], k: number): number {
  let v = 0;
  if (c[k] >= 3) v += 6;
  else if (c[k] === 2) v += 4;
  if (isSuit(k)) {
    const r = k % 9;
    if (r >= 1 && c[k - 1] > 0) v += 2;
    if (r <= 7 && c[k + 1] > 0) v += 2;
    if (r >= 2 && c[k - 2] > 0) v += 1;
    if (r <= 6 && c[k + 2] > 0) v += 1;
    if (r === 0 || r === 8) v -= 0.5;
    else v += 0.5;
  } else if (isHonor(k) && c[k] === 1) {
    v -= 1;
  }
  return v;
}

/** Pick a discard: prefer any discard that leaves a waiting hand (max waits), else drop the least useful tile. */
export function chooseDiscard(hand: number[], melds: Meld[], rng: Rng): number {
  const c = countKinds(hand);
  let bestId = hand[0];
  let bestWaits = -1;
  const seen = new Set<number>();
  for (const id of hand) {
    const k = kindOf(id);
    if (seen.has(k)) continue;
    seen.add(k);
    c[k]--;
    const w = waits(c, melds.length).length;
    c[k]++;
    if (w > bestWaits) { bestWaits = w; bestId = id; }
  }
  if (bestWaits > 0) return bestId;

  let low = Infinity;
  let pool: number[] = [];
  for (const id of hand) {
    const v = keepScore(c, kindOf(id)) + rng() * 0.3;
    if (v < low - 1e-9) { low = v; pool = [id]; } else if (Math.abs(v - low) < 1e-9) pool.push(id);
  }
  return pool[Math.floor(rng() * pool.length)] ?? bestId;
}

export function decideClaim(s: GameState, seat: number, persona: Persona, rng: Rng): Cmd | null {
  const ld = s.lastDiscard;
  if (!ld) return null;
  const p = s.players[seat];
  const dk = kindOf(ld.id);
  const opts = claimOptions(countKinds(p.hand), p.melds.length, dk, seat, ld.from);
  const has = (k: ClaimKind) => opts.find((o) => o.kind === k);
  const idsOf = (k: number, n: number) => p.hand.filter((id) => kindOf(id) === k).slice(0, n);
  if (has('HU')) return { type: 'CLAIM', seat, kind: 'HU', discardId: ld.discardId, tileIds: [] };
  if (has('KONG') && rng() < persona.kong) return { type: 'CLAIM', seat, kind: 'KONG', discardId: ld.discardId, tileIds: idsOf(dk, 3) };
  if (has('PONG') && rng() < persona.pong) return { type: 'CLAIM', seat, kind: 'PONG', discardId: ld.discardId, tileIds: idsOf(dk, 2) };
  const chow = has('CHOW');
  if (chow && rng() < persona.chow) {
    const pick = chow.chows![Math.floor(rng() * chow.chows!.length)];
    const ids = [p.hand.find((id) => kindOf(id) === pick[0])!, p.hand.find((id) => kindOf(id) === pick[1])!];
    return { type: 'CLAIM', seat, kind: 'CHOW', discardId: ld.discardId, tileIds: ids };
  }
  return null;
}

export function canSelfWin(s: GameState, seat: number): boolean {
  const p = s.players[seat];
  return canWin(countKinds(p.hand), p.melds.length) !== null;
}
