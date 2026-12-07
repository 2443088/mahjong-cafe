import { claimOptions, validateClaim, type ClaimKind, type ClaimOpt } from './claims';
import { countKinds, kindOf } from './tiles';
import { canWin } from './win';

export type Combo = 'chow' | 'pong' | 'kong' | 'hu';

/**
 * Easy Mode highlight map for the player's hand: tile id -> combo colour.
 * Kongs (4 alike) are red, pongs (3 alike) blue, chows (runs) yellow, and a winning hand turns green.
 * Runs are found greedily from the lowest rank, which is enough for a visual aid.
 */
export function analyzeHand(hand: number[], melds: number): Map<number, Combo> {
  const out = new Map<number, Combo>();
  const cnt = countKinds(hand);
  if (canWin(cnt.slice(), melds)) {
    for (const id of hand) out.set(id, 'hu');
    return out;
  }
  const byKind = new Map<number, number[]>();
  for (const id of hand) {
    const k = kindOf(id);
    if (k >= 34) continue;
    (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(id);
  }
  const rest = cnt.slice();
  for (let k = 0; k < 34; k++) {
    if (cnt[k] === 4) { byKind.get(k)!.forEach((id) => out.set(id, 'kong')); rest[k] = 0; }
    else if (cnt[k] === 3) { byKind.get(k)!.forEach((id) => out.set(id, 'pong')); rest[k] = 0; }
  }
  const used = new Map<number, number>(); // how many tiles of a kind are already taken by runs
  for (let k = 0; k < 27; k++) {
    while (k % 9 <= 6 && rest[k] > 0 && rest[k + 1] > 0 && rest[k + 2] > 0) {
      for (const j of [k, k + 1, k + 2]) {
        const i = used.get(j) ?? 0;
        out.set(byKind.get(j)![i], 'chow');
        used.set(j, i + 1);
        rest[j]--;
      }
    }
  }
  return out;
}

export interface PickedClaim {
  kind: ClaimKind;
  tileIds: number[];
}

/** Checks if `hand` has at least one legal claim (HU, KONG, PONG, or CHOW) on `discardId`. */
export function canClaimDiscard(hand: number[], melds: number, discardId: number, seat: number, from: number): boolean {
  return claimOptions(countKinds(hand), melds, kindOf(discardId), seat, from).length > 0;
}

/**
 * Validates the exact tiles lifted by the player in Real Mode against `discardId`:
 * - 3 lifted tiles -> checks KONG
 * - 2 lifted tiles -> checks PONG first, then CHOW
 * - 0 lifted tiles (or full winning hand) -> checks HU
 */
export function resolveSelectedClaim(
  hand: number[],
  melds: number,
  discardId: number,
  seat: number,
  from: number,
  selected: number[],
): PickedClaim | null {
  const dk = kindOf(discardId);
  if (selected.length === 3 && validateClaim(hand, dk, 'KONG', selected, seat, from, melds)) {
    return { kind: 'KONG', tileIds: selected };
  }
  if (selected.length === 2) {
    if (validateClaim(hand, dk, 'PONG', selected, seat, from, melds)) return { kind: 'PONG', tileIds: selected };
    if (validateClaim(hand, dk, 'CHOW', selected, seat, from, melds)) return { kind: 'CHOW', tileIds: selected };
  }
  if (selected.length === 0 && validateClaim(hand, dk, 'HU', [], seat, from, melds)) {
    return { kind: 'HU', tileIds: [] };
  }
  return null;
}

/**
 * The best claim available for a discard: HU, then KONG, then PONG, then CHOW.
 * `selected` (tiles the player has lifted) is honoured when it forms a valid claim, which lets a player choose between chow shapes.
 */
export function bestClaim(hand: number[], melds: number, discardId: number, seat: number, from: number, selected: number[] = []): PickedClaim | null {
  const dk = kindOf(discardId);
  const opts: ClaimOpt[] = claimOptions(countKinds(hand), melds, dk, seat, from);
  if (!opts.length) return null;
  const ids = (k: number, n: number) => hand.filter((id) => kindOf(id) === k).slice(0, n);
  const rank: ClaimKind[] = ['HU', 'KONG', 'PONG', 'CHOW'];
  for (const kind of rank) {
    const o = opts.find((x) => x.kind === kind);
    if (!o) continue;
    if (kind === 'HU') return { kind, tileIds: [] };
    if (kind === 'KONG') return { kind, tileIds: ids(dk, 3) };
    if (kind === 'PONG') return { kind, tileIds: ids(dk, 2) };
    const sel = selected.length === 2 ? selected : null;
    if (sel && o.chows!.some(([a, b]) => new Set(sel.map(kindOf)).has(a) && new Set(sel.map(kindOf)).has(b))) return { kind, tileIds: sel };
    const [a, b] = o.chows![0];
    return { kind, tileIds: [hand.find((id) => kindOf(id) === a)!, hand.find((id) => kindOf(id) === b)!] };
  }
  return null;
}

/** Own-turn declaration for Real Mode's centre click: HU, then a kong from the lifted tiles. */
export function ownDeclaration(hand: number[], melds: { type: string; tiles: number[] }[], selected: number[]):
  | { type: 'HU_SELF' }
  | { type: 'DECLARE_KONG'; kind: 'CONCEALED' | 'ADDED'; tileIds: number[] }
  | null {
  if (canWin(countKinds(hand), melds.length)) return { type: 'HU_SELF' };
  if (selected.length === 4) return { type: 'DECLARE_KONG', kind: 'CONCEALED', tileIds: selected };
  if (selected.length === 1) {
    const k = kindOf(selected[0]);
    if (k < 34 && melds.some((m) => m.type === 'pong' && kindOf(m.tiles[0]) === k)) return { type: 'DECLARE_KONG', kind: 'ADDED', tileIds: selected };
  }
  return null;
}