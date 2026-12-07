import { describe, expect, it } from 'vitest';
import { BotDriver } from '../bots/driver';
import { CFG } from '../config';
import { mulberry32 } from '../engine/rng';
import { reduce } from '../engine/reducer';
import type { Cmd, GameState } from '../engine/types';
import { checkInvariants, freshGame } from './helpers';

/** Plays whole matches with 4 bots on a simulated clock and checks the invariants after every step. */
function playMatch(seed: number, humansOnAutopilot = false) {
  const rng = mulberry32(seed);
  let s: GameState = freshGame(humansOnAutopilot ? 1 : 0);
  const drv = new BotDriver(rng, [100, 300]);
  let now = 1_000_000;
  const apply = (cmd: Cmd) => { s = reduce(s, cmd, now, rng).state; checkInvariants(s); };
  apply({ type: 'PAHAM', seat: 0 });
  let wins = 0, draws = 0, hands = 0;
  for (let i = 0; i < 400_000; i++) {
    for (const c of drv.step(s, now)) apply(c);
    apply({ type: 'TICK' });
    if (s.phase === 'ROUND_END') {
      hands++;
      if (s.result!.kind === 'win') wins++; else draws++;
      apply({ type: 'NEXT_HAND' });
    }
    if (s.phase === 'MATCH_END') break;
    now += 50;
  }
  return { s, wins, draws, hands };
}

describe('full-match fuzz', () => {
  it('plays 30 seeded matches to completion without breaking an invariant', () => {
    let totalHands = 0, totalWins = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { s, wins, hands } = playMatch(seed);
      expect(s.phase, `seed ${seed} should finish`).toBe('MATCH_END');
      expect(s.points.reduce((a, b) => a + b, 0)).toBe(4 * CFG.START_POINTS);
      // the last rotation is counted when the final hand ends, so a finished match has >= 3 completed rotations
      expect(s.match.rotations).toBeGreaterThanOrEqual(CFG.ROUND_HANDS - 1);
      expect(hands).toBeGreaterThanOrEqual(CFG.ROUND_HANDS);
      totalHands += hands; totalWins += wins;
    }
    // bots should actually be able to win sometimes, not only exhaust the wall
    expect(totalWins).toBeGreaterThan(0);
    console.log(`fuzz: ${totalHands} hands, ${totalWins} wins`);
  });

  it('a human turn never times out: ten minutes of ticks change nothing', () => {
    const rng = mulberry32(7);
    let s: GameState = freshGame(1); // seat 0 human, dealer
    s = reduce(s, { type: 'PAHAM', seat: 0 }, 1000, rng).state;
    const handBefore = s.players[0].hand.slice();
    const verBefore = s.ver;
    const drv = new BotDriver(rng, [100, 300]);
    for (let now = 1000 + CFG.DEAL_ANIM_MS + 1; now < 1000 + 600_000; now += 500) {
      expect(drv.step(s, now)).toEqual([]); // bots never act for a human
      const out = reduce(s, { type: 'TICK' }, now, rng);
      expect(out.events).toEqual([]);
      s = out.state;
    }
    expect(s.ver).toBe(verBefore);
    expect(s.phase).toBe('AWAIT_DISCARD');
    expect(s.players[0].hand).toEqual(handBefore);
  });
});
