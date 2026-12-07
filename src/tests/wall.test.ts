import { describe, expect, it } from 'vitest';
import { BotDriver } from '../bots/driver';
import { CFG } from '../config';
import { mulberry32 } from '../engine/rng';
import { reduce } from '../engine/reducer';
import { breakFor, presence, ringPos, RING, WALL_LEN } from '../engine/wall';
import type { Cmd, Ev, GameState } from '../engine/types';
import { freshGame, run } from './helpers';

describe('wall ring', () => {
  it('breakFor stays inside the chosen wall', () => {
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
      for (let dealer = 0; dealer < 4; dealer++) {
        const { wall, pos } = breakFor(dealer, [a, b, c]);
        expect(wall).toBe((dealer + a + b + c - 1) % 4);
        expect(Math.floor(pos / WALL_LEN)).toBe(wall);
        expect(pos % 2).toBe(0);
      }
    }
  });

  it('presence() always holds exactly the undrawn tiles', () => {
    for (const bp of [0, 17, 70, 143]) {
      const p = presence(53, 143 - 3, bp);
      expect(p.filter(Boolean).length).toBe(143 - 3 - 53 + 1);
    }
    expect(RING).toBe(144);
  });

  it('a normal draw consumes the ring slot its event names', () => {
    const rng = mulberry32(5);
    let s: GameState = freshGame(0);
    let now = 1000;
    const apply = (cmd: Cmd): Ev[] => { const o = reduce(s, cmd, now, rng); s = o.state; return o.events; };
    apply({ type: 'PAHAM', seat: 0 });
    expect(s.dice).toHaveLength(3);
    const drv = new BotDriver(rng, [100, 300]);
    let checked = 0;
    for (let i = 0; i < 4000 && checked < 12; i++) {
      now += 50;
      const before = presence(s.front, s.back, s.breakPos);
      const evs: Ev[] = [];
      for (const c of drv.step(s, now)) evs.push(...apply(c));
      evs.push(...apply({ type: 'TICK' }));
      const after = presence(s.front, s.back, s.breakPos);
      for (const e of evs) {
        if (e.t === 'DRAW') {
          const p = ringPos(e.idx, s.breakPos);
          expect(before[p]).toBe(true);
          expect(after[p]).toBe(false);
          checked++;
        }
      }
      if (s.phase === 'ROUND_END') break;
    }
    expect(checked).toBeGreaterThan(3);
  });
});

describe('dealing lockout', () => {
  it('rejects actions until the deal animation is over, then allows them', () => {
    let s = freshGame(1);
    s = run(s, { type: 'PAHAM', seat: 0 }, 1000).s;
    const early = run(s, { type: 'DISCARD', seat: 0, tileId: s.players[0].hand[0] }, 1500);
    expect(early.ev.some((e) => e.t === 'NACK' && e.reason === 'DEALING')).toBe(true);
    const ok = run(s, { type: 'DISCARD', seat: 0, tileId: s.players[0].hand[0] }, 1000 + CFG.DEAL_ANIM_MS);
    expect(ok.s.phase).toBe('AWAIT_DRAW');
  });

  it('announces the dice and break position with the deal', () => {
    const o = reduce(freshGame(1), { type: 'PAHAM', seat: 0 }, 1000, mulberry32(3));
    const dealt = o.events.find((e) => e.t === 'DEALT');
    expect(dealt && dealt.t === 'DEALT' && dealt.dice.length === 3 && dealt.breakPos === o.state.breakPos).toBe(true);
  });
});
