import { BOT_DELAY } from '../config';
import { claimOptions } from '../engine/claims';
import { randRange, type Rng } from '../engine/rng';
import { countKinds, kindOf } from '../engine/tiles';
import type { Cmd, GameState } from '../engine/types';
import { canWin } from '../engine/win';
import { bestClaim } from '../engine/analysis';
import { canSelfWin, chooseDiscard, decideClaim, PERSONAS } from './brain';

const ASSIST_DELAY: [number, number] = [450, 750];

interface Slot {
  due: number;
  cmd: Cmd | null;
}

/**
 * Turns bots into commands, and does the claiming for Easy Mode humans (assisted claiming, self-draw HU and kongs).
 * Real Mode humans are never driven and there is no idle timer. It only ever emits commands the
 * reducer also accepts from humans, so there is no special bot path in the rules engine.
 */
export class BotDriver {
  private memo = new Map<string, Slot>();

  constructor(
    private rng: Rng,
    private delay: [number, number] = BOT_DELAY,
  ) {}

  private slot(key: string, now: number, range: [number, number], cmd: Cmd | null = null): Slot {
    let m = this.memo.get(key);
    if (!m) {
      m = { due: now + randRange(this.rng, range), cmd };
      this.memo.set(key, m);
    }
    return m;
  }

  reset(): void {
    this.memo.clear();
  }

  step(s: GameState, now: number): Cmd[] {
    const out: Cmd[] = [];
    if (s.phase === 'TUTORIAL' || s.phase === 'ROUND_END' || s.phase === 'MATCH_END') return out;
    if (this.memo.size > 300) for (const [k, v] of this.memo) if (v.due < now - 60000) this.memo.delete(k);

    if (now < s.actionsOpenAt) return out;
    if (s.staging) return out; // Pause all bot draws & claims while a human player is staging a claim in Real Mode

    const tp = s.players[s.turn];
    const acts = tp.isBot;
    const range = this.delay;
    const fastClaimRange: [number, number] = [Math.min(350, range[0]), Math.min(750, range[1])];

    // Bot DRAW: wait until the 3s claim window (s.claimsOpenAt) has passed, plus natural bot reaction delay
    if (s.phase === 'AWAIT_DRAW' && acts && !s.lock && !s.drawPending && now >= s.claimsOpenAt) {
      const m = this.slot(`d${s.discardSeq}`, now, range);
      if (now >= m.due) out.push({ type: 'DRAW', seat: s.turn });
    }

    // Bot DISCARD / self-action
    if (s.phase === 'AWAIT_DISCARD' && acts) {
      const m = this.slot(`x${s.ver}`, now, range);
      if (now >= m.due) out.push(this.turnAction(s));
    }

    // Easy Mode assist for human player
    const me = s.players[s.turn];
    if (s.phase === 'AWAIT_DISCARD' && !me.isBot && me.difficulty === 'easy') {
      const cnt = countKinds(me.hand);
      let cmd: Cmd | null = null;
      if (canSelfWin(s, s.turn)) cmd = { type: 'HU_SELF', seat: s.turn };
      else {
        for (let k = 0; k < 34 && !cmd; k++) {
          if (cnt[k] === 4) cmd = { type: 'DECLARE_KONG', seat: s.turn, kind: 'CONCEALED', tileIds: me.hand.filter((id) => kindOf(id) === k) };
        }
        for (const m of me.melds) {
          if (cmd || m.type !== 'pong') continue;
          const t = me.hand.find((id) => kindOf(id) === kindOf(m.tiles[0]));
          if (t !== undefined) cmd = { type: 'DECLARE_KONG', seat: s.turn, kind: 'ADDED', tileIds: [t] };
        }
      }
      if (cmd) {
        const m = this.slot(`a${s.ver}`, now, ASSIST_DELAY);
        if (now >= m.due) out.push(cmd);
      }
    }

    // Claims on lastDiscard
    if (s.phase === 'AWAIT_DRAW' && s.lastDiscard) {
      const ld = s.lastDiscard;
      for (const p of s.players) {
        if (!p.isBot && p.difficulty === 'easy' && p.seat !== ld.from) {
          const pick = bestClaim(p.hand, p.melds.length, ld.id, p.seat, ld.from);
          if (pick && (!s.lock || pick.kind === 'HU')) {
            const m = this.slot(`e${ld.discardId}:${p.seat}`, now, ASSIST_DELAY, { type: 'CLAIM', seat: p.seat, kind: pick.kind, discardId: ld.discardId, tileIds: pick.tileIds });
            if (m.cmd && now >= m.due) { out.push(m.cmd); m.cmd = null; }
          }
        }
        if (!p.isBot || p.seat === ld.from) continue;

        // Enforce at least 3 seconds (s.claimsOpenAt) before bots can claim a discard
        if (now < s.claimsOpenAt) continue;

        const persona = PERSONAS.find((x) => x.name === p.name) ?? PERSONAS[p.seat % PERSONAS.length];
        const key = `c${ld.discardId}:${p.seat}`;
        const m = this.slot(key, now, this.delay, decideClaim(s, p.seat, persona, this.rng));
        if (m.cmd && now >= m.due) { out.push(m.cmd); m.cmd = null; }

        // Seeing a claim in progress, a bot holding a winning hand calls HU.
        if (s.lock) {
          const hk = `h${ld.discardId}:${p.seat}`;
          const can = claimOptions(countKinds(p.hand), p.melds.length, kindOf(ld.id), p.seat, ld.from).some((o) => o.kind === 'HU');
          if (can) {
            const hm = this.slot(hk, s.lock.openedAt, fastClaimRange, { type: 'CLAIM', seat: p.seat, kind: 'HU', discardId: ld.discardId, tileIds: [] });
            if (hm.cmd && now >= hm.due) { out.push(hm.cmd); hm.cmd = null; }
          }
        }
      }
    }

    if (s.phase === 'ROB_WINDOW' && s.rob) {
      for (const p of s.players) {
        if (!p.isBot || p.seat === s.rob.seat) continue;
        const cnt = countKinds(p.hand);
        cnt[kindOf(s.rob.tileId)]++;
        if (!canWin(cnt, p.melds.length)) continue;
        const m = this.slot(`r${s.ver}:${p.seat}`, now, fastClaimRange, { type: 'CLAIM', seat: p.seat, kind: 'HU', discardId: 0, tileIds: [] });
        if (m.cmd && now >= m.due) { out.push(m.cmd); m.cmd = null; }
      }
    }
    return out;
  }

  private turnAction(s: GameState): Cmd {
    const seat = s.turn;
    const p = s.players[seat];
    if (canSelfWin(s, seat)) return { type: 'HU_SELF', seat };
    {
      const cnt = countKinds(p.hand);
      for (let k = 0; k < 34; k++) {
        if (cnt[k] === 4 && this.rng() < 0.5) {
          return { type: 'DECLARE_KONG', seat, kind: 'CONCEALED', tileIds: p.hand.filter((id) => kindOf(id) === k) };
        }
      }
    }
    return { type: 'DISCARD', seat, tileId: chooseDiscard(p.hand, p.melds, this.rng) };
  }
}