import { describe, expect, it } from 'vitest';
import { BotDriver } from '../bots/driver';
import { analyzeHand, bestClaim, ownDeclaration } from '../engine/analysis';
import { mulberry32 } from '../engine/rng';
import { reduce } from '../engine/reducer';
import { makeView } from '../engine/view';
import { run, stage, T } from './helpers';
import type { GameState } from '../engine/types';

describe('Easy Mode highlights (colour only)', () => {
  it('marks kongs red, pongs blue, chows yellow, and a winning hand green', () => {
    const hand = [T(0, 0), T(0, 1), T(0, 2), T(0, 3), T(5, 0), T(5, 1), T(5, 2), T(9), T(10), T(11), T(20), T(27)];
    const m = analyzeHand(hand, 0);
    expect(m.get(T(0, 0))).toBe('kong');
    expect(m.get(T(5, 1))).toBe('pong');
    expect([T(9), T(10), T(11)].map((id) => m.get(id))).toEqual(['chow', 'chow', 'chow']);
    expect(m.has(T(20))).toBe(false);
    const win = [0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 27, 27].map((k, i) => T(k, i % 2));
    const w = analyzeHand(win, 0);
    expect(win.every((id) => w.get(id) === 'hu')).toBe(true);
  });
});

describe('best claim / own declaration', () => {
  const hand = [T(3), T(4), T(3, 1), T(3, 2), T(9), T(10)];
  it('prefers KONG over PONG and honours a selected chow shape', () => {
    expect(bestClaim(hand, 0, T(3, 3), 2, 1)?.kind).toBe('KONG');
    const h = [T(2), T(3), T(5), T(6)];
    const pick = bestClaim(h, 0, T(4), 1, 0, [T(5), T(6)])!;
    expect(pick.kind).toBe('CHOW');
    expect(pick.tileIds.sort()).toEqual([T(5), T(6)].sort());
  });
  it('returns null when nothing is claimable', () => {
    expect(bestClaim([T(9), T(20), T(27)], 0, T(31), 1, 0)).toBeNull();
  });
  it('own-turn declarations need a real combination', () => {
    expect(ownDeclaration([T(9), T(20)], [], [])).toBeNull();
    expect(ownDeclaration([T(5, 0), T(5, 1), T(5, 2), T(5, 3)], [], [T(5, 0), T(5, 1), T(5, 2), T(5, 3)])?.type).toBe('DECLARE_KONG');
  });
});

describe('assisted claiming', () => {
  function setup(difficulty: 'easy' | 'real'): GameState {
    const h = [
      [T(9), T(10), T(11), T(18), T(19), T(20), T(21), T(22), T(23), T(12), T(13), T(14), T(15)],
      [T(0, 1), T(1, 1), T(2, 1), T(3, 1), T(4, 1), T(5, 1), T(6, 1), T(7, 1), T(8, 1), T(24), T(25), T(26), T(16)],
      [T(27, 0), T(27, 1), T(0, 2), T(1, 2), T(2, 2), T(3, 2), T(4, 2), T(5, 2), T(6, 2), T(7, 2), T(8, 2), T(28), T(29)],
      [T(0, 3), T(1, 3), T(2, 3), T(3, 3), T(4, 3), T(5, 3), T(6, 3), T(7, 3), T(8, 3), T(30), T(31), T(32), T(33)],
    ];
    const s = stage({ hands: h, discard: { id: T(27, 3), from: 0 }, now: 1000 });
    s.players[2].isBot = false;
    s.players[2].difficulty = difficulty;
    return s;
  }
  it('Easy: the pong is claimed and opened for the human without any click', () => {
    let s = setup('easy');
    const drv = new BotDriver(mulberry32(1), [60000, 60000]); // bots stay quiet
    let now = 1000;
    for (let i = 0; i < 40 && s.phase === 'AWAIT_DRAW'; i++) {
      now += 100;
      for (const c of drv.step(s, now)) s = reduce(s, c, now, mulberry32(2)).state;
      s = run(s, { type: 'TICK' }, now).s;
    }
    expect(s.players[2].melds[0]?.type).toBe('pong');
    expect(s.turn).toBe(2);
  });
  it('Real: nothing is claimed automatically', () => {
    let s = setup('real');
    const drv = new BotDriver(mulberry32(1), [60000, 60000]);
    for (let now = 1000; now < 5000; now += 100) {
      for (const c of drv.step(s, now)) s = reduce(s, c, now, mulberry32(2)).state;
    }
    expect(s.players[2].melds).toHaveLength(0);
  });
  it('Real Mode views keep the dealt order; Easy Mode views are sorted', () => {
    const s = setup('real');
    const hand = s.players[2].hand.slice();
    expect(makeView(s, 2, 1000).hand).toEqual(hand);
    s.players[2].difficulty = 'easy';
    const sorted = makeView(s, 2, 1000).hand;
    expect(sorted).toEqual(sorted.slice().sort((a, b) => Math.floor(a / 4) - Math.floor(b / 4) || a - b));
  });
});
