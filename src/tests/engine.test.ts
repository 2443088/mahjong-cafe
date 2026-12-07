import { describe, expect, it } from 'vitest';
import { CFG } from '../config';
import { claimOptions, validateClaim } from '../engine/claims';
import { mulberry32 } from '../engine/rng';
import { dealFromWall, remaining } from '../engine/reducer';
import { countKinds, kindOf, N_TILES } from '../engine/tiles';
import { canWin, waits } from '../engine/win';
import { checkInvariants, freshGame, run, stage, T } from './helpers';

const counts = (kinds: number[]) => countKinds(kinds.map((k) => T(k, 0)).map((id, i) => kinds.slice(0, i + 1).filter((x) => x === kinds[i]).length - 1 + id));

function cnt(kinds: number[]): number[] {
  const c = new Array(34).fill(0);
  kinds.forEach((k) => c[k]++);
  return c;
}

describe('tiles', () => {
  it('has 144 tiles with the right kind distribution', () => {
    const c = new Array(42).fill(0);
    for (let id = 0; id < N_TILES; id++) c[kindOf(id)]++;
    for (let k = 0; k < 34; k++) expect(c[k]).toBe(4);
    for (let k = 34; k < 42; k++) expect(c[k]).toBe(1);
  });
  void counts;
});

describe('win detection', () => {
  it('accepts a standard hand', () => {
    expect(canWin(cnt([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 27, 27]), 0)).toBe('standard');
  });
  it('accepts triplets, dragons, and melds reducing the concealed size', () => {
    expect(canWin(cnt([9, 9, 9, 10, 11, 12, 31, 31, 31, 27, 27]), 1)).toBe('standard');
  });
  it('accepts seven pairs and thirteen orphans', () => {
    expect(canWin(cnt([0, 0, 2, 2, 9, 9, 11, 11, 18, 18, 20, 20, 27, 27]), 0)).toBe('sevenPairs');
    expect(canWin(cnt([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 33]), 0)).toBe('thirteenOrphans');
  });
  it('rejects non-winning hands and wrong sizes', () => {
    expect(canWin(cnt([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 27, 28]), 0)).toBeNull();
    expect(canWin(cnt([0, 1, 2]), 0)).toBeNull();
    expect(canWin(cnt([0, 0, 0, 0, 2, 2, 9, 9, 11, 11, 18, 18, 20, 20]), 0)).toBeNull();
  });
  it('finds waits', () => {
    expect(waits(cnt([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 27]), 0)).toEqual([27]);
    expect(waits(cnt([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 27]).map((x, i) => (i === 27 ? 0 : x)), 0)).toEqual([]);
  });
});

describe('claims', () => {
  it('allows CHOW only from the previous seat and only on suits', () => {
    const c = cnt([3, 4, 9, 27, 27]);
    expect(claimOptions(c, 0, 5, 1, 0).some((o) => o.kind === 'CHOW')).toBe(true);
    expect(claimOptions(c, 0, 5, 2, 0).some((o) => o.kind === 'CHOW')).toBe(false);
    expect(claimOptions(cnt([27, 28]), 0, 29, 1, 0).some((o) => o.kind === 'CHOW')).toBe(false);
  });
  it('lists every chow shape for an ambiguous discard', () => {
    const o = claimOptions(cnt([2, 3, 5, 6]), 0, 4, 1, 0).find((x) => x.kind === 'CHOW')!;
    expect(o.chows).toHaveLength(3);
  });
  it('validates the exact tiles selected', () => {
    const hand = [T(3, 0), T(5, 0), T(9, 0)];
    expect(validateClaim(hand, 4, 'CHOW', [T(3, 0), T(5, 0)], 1, 0, 0)).toBe(true);
    expect(validateClaim(hand, 4, 'CHOW', [T(3, 0), T(9, 0)], 1, 0, 0)).toBe(false);
    expect(validateClaim(hand, 4, 'CHOW', [T(3, 0), T(5, 0)], 2, 0, 0)).toBe(false);
    expect(validateClaim(hand, 4, 'PONG', [T(3, 0), T(5, 0)], 1, 0, 0)).toBe(false);
  });
});

describe('dealing and flowers', () => {
  it('chains flower replacements from the back of the wall', () => {
    const s = freshGame(1);
    const special = [136, 137, 138];
    const normal = Array.from({ length: N_TILES }, (_, i) => i).filter((i) => !special.includes(i));
    // wall[0] goes to the dealer; the two tiles drawn first from the back are flowers too
    const wall = [136, ...normal.slice(0, 140), normal[140], 138, 137];
    expect(new Set(wall).size).toBe(N_TILES);
    dealFromWall({ s, ev: [], now: 5, rng: mulberry32(1) }, wall);
    const dealer = s.players[0];
    expect(dealer.flowers).toEqual(expect.arrayContaining([136, 137, 138]));
    for (const p of s.players) expect(p.hand.every((id) => kindOf(id) < 34)).toBe(true);
    expect(dealer.hand.length).toBe(14);
    checkInvariants(s);
  });

  it('deals 14/13/13/13 and leaves the dead wall intact', () => {
    const s = freshGame(1);
    const r = run(s, { type: 'PAHAM', seat: 0 }, 1000);
    expect(r.s.phase).toBe('AWAIT_DISCARD');
    expect(r.s.players[0].hand.length + 3 * r.s.players[0].melds.length).toBe(14);
    checkInvariants(r.s);
    expect(remaining(r.s)).toBeGreaterThan(CFG.DEAD_WALL);
  });
});

describe('draw / claim races', () => {
  // seat0 discards 東(27); seat1 is next; seat2 holds a pair of 東
  const base = () => {
    const h0 = [T(0), T(1), T(2), T(9), T(10), T(11), T(18), T(19), T(20), T(12), T(13), T(14), T(15)];
    const h1 = [T(3), T(4), T(5), T(6), T(7), T(8), T(21), T(22), T(23), T(24), T(25), T(26), T(16)];
    const h2 = [T(27, 0), T(27, 1), T(9, 1), T(10, 1), T(11, 1), T(18, 1), T(19, 1), T(20, 1), T(0, 1), T(1, 1), T(2, 1), T(3, 1), T(4, 1)];
    const h3 = [T(0, 2), T(1, 2), T(2, 2), T(3, 2), T(4, 2), T(5, 2), T(6, 2), T(7, 2), T(8, 2), T(18, 2), T(19, 2), T(20, 2), T(27, 2)];
    return stage({ hands: [h0, h1, h2, h3], discard: { id: T(27, 3), from: 0 }, now: 1000 });
  };

  it('blocks DRAW before the minimum claim window', () => {
    const s = stage({ hands: [[], [], [], []], discard: { id: 0, from: 0 }, now: 1000 });
    s.claimsOpenAt = 2500;
    const r = run(s, { type: 'DRAW', seat: 1 }, 1200);
    expect(r.ev.some((e) => e.t === 'NACK' && e.reason === 'TOO_EARLY')).toBe(true);
  });

  it('a claim inside the draw grace cancels the draw (resolves instantly when nobody can outrank it)', () => {
    let s = base();
    // seat3 no longer waits on 東: swap its 東 for a different tile from the wall
    const i = s.wall.indexOf(T(28, 0));
    s.wall[i] = T(27, 2);
    s.players[3].hand[s.players[3].hand.indexOf(T(27, 2))] = T(28, 0);
    s = run(s, { type: 'DRAW', seat: 1 }, 3000).s;
    expect(s.drawPending).not.toBeNull();
    const r = run(s, { type: 'CLAIM', seat: 2, kind: 'PONG', discardId: 1, tileIds: [T(27, 0), T(27, 1)] }, 3200);
    expect(r.ev.some((e) => e.t === 'DRAW_CANCELLED')).toBe(true);
    // nobody else could outrank the PONG, so it resolves at once
    expect(r.s.turn).toBe(2);
    expect(r.s.players[2].melds[0].type).toBe('pong');
    checkInvariants(r.s);
  });

  it('a claim after the draw committed is stale', () => {
    let s = base();
    s = run(s, { type: 'DRAW', seat: 1 }, 3000).s;
    s = run(s, { type: 'TICK' }, 3500).s;
    expect(s.phase).toBe('AWAIT_DISCARD');
    const r = run(s, { type: 'CLAIM', seat: 2, kind: 'PONG', discardId: 1, tileIds: [T(27, 0), T(27, 1)] }, 3600);
    expect(r.ev.some((e) => e.t === 'NACK' && e.reason === 'STALE_DISCARD')).toBe(true);
  });

  it('HU outranks PONG inside the claim lock', () => {
    let s = base();
    // seat3 waits on 東 (hand is 123m 456m 789m 123p + 東)
    let r = run(s, { type: 'CLAIM', seat: 2, kind: 'PONG', discardId: 1, tileIds: [T(27, 0), T(27, 1)] }, 3000);
    expect(r.s.lock).not.toBeNull(); // HU is possible for seat3, so PONG must wait
    expect(r.s.turn).toBe(1);
    r = run(r.s, { type: 'CLAIM', seat: 3, kind: 'HU', discardId: 1, tileIds: [] }, 3400);
    expect(r.s.phase).toBe('ROUND_END');
    expect(r.s.result?.winner).toBe(3);
    expect(r.s.result?.mode).toBe('discard');
    checkInvariants(r.s);
    expect(r.s.points.reduce((a, b) => a + b, 0)).toBe(4 * CFG.START_POINTS);
  });

  it('PONG wins on its own once the lock expires if the HU holder stays quiet', () => {
    let r = run(base(), { type: 'CLAIM', seat: 2, kind: 'PONG', discardId: 1, tileIds: [T(27, 0), T(27, 1)] }, 3000);
    r = run(r.s, { type: 'TICK' }, 3000 + CFG.CLAIM_LOCK_MS + 10);
    expect(r.s.turn).toBe(2);
    expect(r.s.phase).toBe('AWAIT_DISCARD');
  });

  it('rejects an invalid claim and asks the client to clear its selection (Real Mode toast)', () => {
    const r = run(base(), { type: 'CLAIM', seat: 2, kind: 'PONG', discardId: 1, tileIds: [T(9, 1), T(10, 1)] }, 3000);
    const n = r.ev.find((e) => e.t === 'NACK');
    expect(n && n.t === 'NACK' && n.reason === 'INVALID_CLAIM' && n.clearSelection).toBe(true);
  });
});

describe('kongs', () => {
  it('exposed kong draws the replacement from the back of the wall', () => {
    const h2 = [T(27, 0), T(27, 1), T(27, 2), T(9, 1), T(10, 1), T(11, 1), T(18, 1), T(19, 1), T(20, 1), T(0, 1), T(1, 1), T(2, 1), T(3, 1)];
    const others = [
      [T(0), T(1), T(2), T(9), T(10), T(11), T(18), T(19), T(20), T(12), T(13), T(14), T(15)],
      [T(3, 2), T(4, 2), T(5, 2), T(6, 2), T(7, 2), T(8, 2), T(21), T(22), T(23), T(24), T(25), T(26), T(16)],
      h2,
      [T(0, 3), T(1, 3), T(2, 3), T(4, 3), T(5, 3), T(6, 3), T(7, 3), T(8, 3), T(3, 3), T(9, 3), T(11, 3), T(17, 3), T(26, 3)],
    ];
    const s = stage({ hands: others, discard: { id: T(27, 3), from: 0 }, now: 1000 });
    const back = s.back;
    const r = run(s, { type: 'CLAIM', seat: 2, kind: 'KONG', discardId: 1, tileIds: [T(27, 0), T(27, 1), T(27, 2)] }, 3000);
    expect(r.s.players[2].melds[0]).toMatchObject({ type: 'kong', kong: 'exposed' });
    expect(r.s.back).toBeLessThan(back);
    expect(r.s.phase).toBe('AWAIT_DISCARD');
    checkInvariants(r.s);
  });

  it('concealed kong needs four identical tiles and draws a replacement', () => {
    const h0 = [T(5, 0), T(5, 1), T(5, 2), T(5, 3), T(9), T(10), T(11), T(18), T(19), T(20), T(12), T(13), T(14), T(15)];
    const hs = [h0,
      [T(0, 1), T(1, 1), T(2, 1), T(3, 1), T(4, 1), T(6, 1), T(7, 1), T(8, 1), T(21), T(22), T(23), T(24), T(25)],
      [T(0, 2), T(1, 2), T(2, 2), T(3, 2), T(4, 2), T(6, 2), T(7, 2), T(8, 2), T(26), T(27), T(28), T(29), T(30)],
      [T(0, 3), T(1, 3), T(2, 3), T(3, 3), T(4, 3), T(6, 3), T(7, 3), T(8, 3), T(31), T(32), T(33), T(16, 3), T(17, 3)]];
    const s = stage({ hands: hs, turn: 0, phase: 'AWAIT_DISCARD' });
    const bad = run(s, { type: 'DECLARE_KONG', seat: 0, kind: 'CONCEALED', tileIds: [T(5, 0), T(5, 1), T(5, 2), T(9)] }, 1000);
    expect(bad.ev.some((e) => e.t === 'NACK')).toBe(true);
    const ok = run(s, { type: 'DECLARE_KONG', seat: 0, kind: 'CONCEALED', tileIds: [T(5, 0), T(5, 1), T(5, 2), T(5, 3)] }, 1000);
    expect(ok.s.players[0].melds[0].kong).toBe('concealed');
    checkInvariants(ok.s);
  });
});

describe('end of wall', () => {
  it('ends the hand as a draw when only the dead wall is left', () => {
    const s = stage({ hands: [[], [], [], []], discard: { id: 0, from: 0 }, now: 1000 });
    // rebuild proper hands so invariants hold
    const full = freshGame(1);
    let r = run(full, { type: 'PAHAM', seat: 0 }, 1000);
    let st = r.s;
    st.front = st.back - CFG.DEAD_WALL + 1; // exactly 14 live tiles
    st.players[0].hand.splice(0, 1);
    st.discards = []; st.lastDiscard = { id: 0, from: 0, discardId: 1 }; st.phase = 'AWAIT_DRAW'; st.turn = 1; st.claimsOpenAt = 0;
    r = run(st, { type: 'DRAW', seat: 1 }, 5000);
    r = run(r.s, { type: 'TICK' }, 6000);
    expect(r.s.phase).toBe('ROUND_END');
    expect(r.s.result?.kind).toBe('draw');
    void s;
  });
});
