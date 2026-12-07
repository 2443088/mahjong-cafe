import { CFG } from '../config';
import { mulberry32 } from '../engine/rng';
import { newGame, reduce, type Out } from '../engine/reducer';
import { countKinds, kindOf, N_TILES } from '../engine/tiles';
import type { Cmd, Ev, GameState } from '../engine/types';

export const T = (kind: number, n = 0): number => (kind < 34 ? kind * 4 + n : 136 + (kind - 34) + n);

export function freshGame(humans = 1): GameState {
  const names = ['You', 'Mei', 'Hendra', 'Sari'];
  return newGame(
    names.map((name, i) => ({ name, avatar: i + 1, tileBack: 'jade' as const, difficulty: 'real' as const, isBot: i >= humans })),
  );
}

/** A mid-hand state: everyone has the given hands, wall untouched, seat `turn` about to act. */
export function stage(opts: {
  hands: number[][];
  turn?: number;
  phase?: 'AWAIT_DISCARD' | 'AWAIT_DRAW';
  discard?: { id: number; from: number };
  now?: number;
}): GameState {
  const s = freshGame(4);
  const now = opts.now ?? 1000;
  const used = new Set<number>();
  opts.hands.forEach((h, i) => { s.players[i].hand = h.slice(); h.forEach((id) => used.add(id)); });
  if (opts.discard) used.add(opts.discard.id);
  const rest = Array.from({ length: N_TILES }, (_, i) => i).filter((i) => !used.has(i));
  s.wall = [...rest];
  s.front = 0;
  s.back = rest.length - 1;
  s.phase = opts.phase ?? 'AWAIT_DISCARD';
  s.turn = opts.turn ?? 0;
  if (opts.discard) {
    s.discardSeq = 1;
    s.discards = [{ id: opts.discard.id, from: opts.discard.from, claimed: false }];
    s.lastDiscard = { id: opts.discard.id, from: opts.discard.from, discardId: 1 };
    s.claimsOpenAt = now;
    s.turn = (opts.discard.from + 1) % 4;
    s.phase = 'AWAIT_DRAW';
  }
  return s;
}

export function run(s: GameState, cmd: Cmd, now: number): { s: GameState; ev: Ev[] } {
  const o: Out = reduce(s, cmd, now, mulberry32(1));
  return { s: o.state, ev: o.events };
}

/** Every tile id appears exactly once across wall (live part), hands, melds, flowers, unclaimed discards. */
export function checkInvariants(s: GameState): void {
  if (s.phase === 'TUTORIAL') return;
  const seen = new Map<number, string>();
  const add = (id: number, where: string) => {
    if (seen.has(id)) throw new Error(`tile ${id} duplicated: ${seen.get(id)} and ${where} (ver ${s.ver})`);
    seen.set(id, where);
  };
  for (let i = s.front; i <= s.back; i++) add(s.wall[i], 'wall');
  s.players.forEach((p) => {
    p.hand.forEach((id) => { add(id, `hand${p.seat}`); if (kindOf(id) >= 34) throw new Error('bonus tile in hand'); });
    p.melds.forEach((m) => m.tiles.forEach((id) => add(id, `meld${p.seat}`)));
    p.flowers.forEach((id) => add(id, `flower${p.seat}`));
  });
  s.discards.filter((d) => !d.claimed).forEach((d) => add(d.id, 'discard'));
  // wall slots already consumed by draws are in the other buckets, so total must be 144
  if (seen.size !== N_TILES) throw new Error(`tile count ${seen.size} != 144 (phase ${s.phase})`);
  if (s.phase === 'AWAIT_DISCARD') {
    s.players.forEach((p) => {
      const eq = p.hand.length + 3 * p.melds.length;
      const want = p.seat === s.turn ? 14 : 13;
      if (eq !== want) throw new Error(`seat ${p.seat} hand-equivalent ${eq}, want ${want} (ver ${s.ver})`);
    });
  }
  if (s.phase === 'AWAIT_DRAW') {
    s.players.forEach((p) => {
      const eq = p.hand.length + 3 * p.melds.length;
      if (eq !== 13) throw new Error(`seat ${p.seat} hand-equivalent ${eq}, want 13 in AWAIT_DRAW (ver ${s.ver})`);
    });
  }
  void countKinds; void CFG;
}
