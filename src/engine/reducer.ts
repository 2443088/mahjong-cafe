import { CFG } from '../config';
import { cryptoRng, shuffle, type Rng } from './rng';
import { breakFor, rollDice } from './wall';
import { countKinds, isBonus, kindOf, N_TILES } from './tiles';
import { canWin } from './win';
import { claimOptions, PRI, validateClaim } from './claims';
import type {
  Claim, Cmd, Ev, GameState, Meld, PlayerInit, Result, Reveal,
} from './types';

export interface Out {
  state: GameState;
  events: Ev[];
  changed: boolean;
}

interface Ctx {
  s: GameState;
  ev: Ev[];
  now: number;
  rng: Rng;
}

export const remaining = (s: GameState): number => s.back - s.front + 1;
const bump = (s: GameState): void => { s.ver++; };
const isBonusId = (id: number): boolean => isBonus(kindOf(id));
const removeId = (arr: number[], id: number): void => {
  const i = arr.indexOf(id);
  if (i >= 0) arr.splice(i, 1);
};

export function newGame(inits: PlayerInit[], _rng: Rng = cryptoRng): GameState {
  return {
    schema: 3,
    ver: 0,
    players: inits.map((p, seat) => ({ seat, ...p, hand: [], melds: [], flowers: [] })),
    phase: 'TUTORIAL',
    wall: [],
    front: 0,
    back: -1,
    dealer: 0,
    handNo: 1,
    turn: 0,
    drawnId: null,
    afterKong: false,
    discards: [],
    lastDiscard: null,
    discardSeq: 0,
    claimsOpenAt: 0,
    drawPending: null,
    staging: null,
    lock: null,
    rob: null,
    ready: inits.map((p) => p.isBot),
    points: inits.map(() => CFG.START_POINTS),
    result: null,
    match: { rotations: 0, handsPlayed: 0, final: false },
    startedAt: Date.now(),
    dice: [],
    breakPos: 0,
    actionsOpenAt: 0,
  };
}

/* ------------------------------------------------------------------ dealing */

/** Deal a hand from a given wall order (exported so tests can stack the wall). */
export function dealFromWall(c: Ctx, wall: number[]): void {
  const { s } = c;
  s.wall = wall.slice();
  s.front = 0;
  s.back = N_TILES - 1;
  s.dice = rollDice(c.rng);
  s.breakPos = breakFor(s.dealer, s.dice).pos;
  s.actionsOpenAt = c.now + CFG.DEAL_ANIM_MS;
  for (const p of s.players) { p.hand = []; p.melds = []; p.flowers = []; }
  for (let r = 0; r < 13; r++) for (const p of s.players) p.hand.push(s.wall[s.front++]);
  s.players[s.dealer].hand.push(s.wall[s.front++]);
  s.discards = [];
 s.lastDiscard = null;
  s.drawPending = null;
  s.staging = null;
  s.lock = null;
  s.rob = null;
  s.result = null;
  s.drawnId = null;
  s.afterKong = false;
  for (let i = 0; i < 4; i++) {
    const p = s.players[(s.dealer + i) % 4];
    for (; ;) {
      const bi = p.hand.findIndex(isBonusId);
      if (bi < 0) break;
      const [id] = p.hand.splice(bi, 1);
      p.flowers.push(id);
      c.ev.push({ t: 'FLOWER', seat: p.seat, tileId: id });
      p.hand.push(s.wall[s.back--]);
    }
  }
  s.turn = s.dealer;
  s.phase = 'AWAIT_DISCARD';
  c.ev.push({ t: 'DEALT', dice: s.dice.slice(), breakPos: s.breakPos, dealer: s.dealer });
  bump(s);
}

const dealHand = (c: Ctx): void =>
  dealFromWall(c, shuffle(Array.from({ length: N_TILES }, (_, i) => i), c.rng));

/* ------------------------------------------------------------------ drawing */

function revealAll(s: GameState): Reveal {
  return {
    hands: s.players.map((p) => p.hand.slice()),
    melds: s.players.map((p) => structuredClone(p.melds)),
    flowers: s.players.map((p) => p.flowers.slice()),
  };
}

function endDraw(c: Ctx): void {
  const { s } = c;
  s.phase = 'ROUND_END';
  s.result = { kind: 'draw', delta: [0, 0, 0, 0], reveal: revealAll(s) };
  s.match.handsPlayed++;
  s.match.final = false;
  s.lock = null; s.drawPending = null; s.staging = null; s.rob = null; s.lastDiscard = null;
  c.ev.push({ t: 'DRAW_GAME' });
  bump(s);
}

/** Resolve bonus tiles in a hand by drawing from the back; false if the wall ran out (hand ended). */
function fixFlowers(c: Ctx, seat: number): boolean {
  const { s } = c;
  const p = s.players[seat];
  for (; ;) {
    const bi = p.hand.findIndex(isBonusId);
    if (bi < 0) return true;
    const [id] = p.hand.splice(bi, 1);
    p.flowers.push(id);
    c.ev.push({ t: 'FLOWER', seat, tileId: id });
    if (s.back < s.front) { endDraw(c); return false; }
    const bi2 = s.back;
    const r = s.wall[s.back--];
    p.hand.push(r);
    s.drawnId = r;
    c.ev.push({ t: 'DRAW', seat, idx: bi2, from: 'back' });
  }
}

/** Replacement draw (after a kong). */
function drawReplacement(c: Ctx, seat: number): boolean {
  const { s } = c;
  if (s.back < s.front) { endDraw(c); return false; }
  const ri = s.back;
  const r = s.wall[s.back--];
  s.players[seat].hand.push(r);
  s.drawnId = r;
  c.ev.push({ t: 'DRAW', seat, idx: ri, from: 'back' });
  return fixFlowers(c, seat);
}

function commitDraw(c: Ctx): void {
  const { s } = c;
  const seat = s.turn;
  s.drawPending = null;
  s.lastDiscard = null;
  if (remaining(s) <= CFG.DEAD_WALL) { endDraw(c); return; }
  const fi = s.front;
  const id = s.wall[s.front++];
  s.players[seat].hand.push(id);
  s.drawnId = id;
  s.afterKong = false;
  c.ev.push({ t: 'DRAW', seat, idx: fi, from: 'front' });
  if (!fixFlowers(c, seat)) return;
  s.phase = 'AWAIT_DISCARD';
  bump(s);
}

/* ------------------------------------------------------------------ winning */

function winHand(c: Ctx, seat: number, mode: 'self' | 'discard' | 'rob', from: number, tileId?: number): void {
  const { s } = c;
  const p = s.players[seat];
  if (tileId !== undefined) {
    p.hand.push(tileId);
    const d = s.discards.find((e) => e.id === tileId);
    if (d) d.claimed = true;
  }
  const type = canWin(countKinds(p.hand), p.melds.length)!;
  const matching = p.flowers.filter((id) => (kindOf(id) - 34) % 4 === seat).length;
  const flowerPts = p.flowers.length * 5 + matching * 5;
  const mult = (type === 'sevenPairs' ? 2 : type === 'thirteenOrphans' ? 4 : 1) * (seat === s.dealer ? 2 : 1);
  const delta = [0, 0, 0, 0];
  if (mode === 'self') {
    const pay = (20 + flowerPts) * mult;
    for (let o = 0; o < 4; o++) if (o !== seat) { delta[o] -= pay; delta[seat] += pay; }
  } else {
    const pay = (40 + flowerPts) * mult;
    delta[from] -= pay;
    delta[seat] += pay;
  }
  for (let i = 0; i < 4; i++) s.points[i] += delta[i];
  const result: Result = {
    kind: 'win', winner: seat, mode, from, handType: type,
    flowerCount: p.flowers.length, mult, winTile: tileId ?? s.drawnId ?? undefined,
    delta, reveal: revealAll(s),
  };
  s.result = result;
  s.phase = 'ROUND_END';
  s.match.handsPlayed++;
  s.match.final = s.match.rotations + (seat !== s.dealer ? 1 : 0) >= CFG.ROUND_HANDS;
  s.lock = null; s.drawPending = null; s.staging = null; s.rob = null; s.lastDiscard = null;
  c.ev.push({ t: 'HU', seat, mode });
  bump(s);
}

/* ------------------------------------------------------------------ claims */

const dist = (from: number, seat: number): number => (seat - from + 4) % 4;

function bestClaim(claims: Claim[], from: number): Claim {
  return [...claims].sort((a, b) => PRI[b.kind] - PRI[a.kind] || dist(from, a.seat) - dist(from, b.seat))[0];
}

/** True when no other seat could still outrank (or out-tie) the best claim in the lock. */
function unbeatable(s: GameState): boolean {
  const ld = s.lastDiscard!;
  const best = bestClaim(s.lock!.claims, ld.from);
  const dk = kindOf(ld.id);
  for (let o = 0; o < 4; o++) {
    if (o === ld.from || o === best.seat) continue;
    const p = s.players[o];
    for (const op of claimOptions(countKinds(p.hand), p.melds.length, dk, o, ld.from)) {
      const pri = PRI[op.kind];
      if (pri > PRI[best.kind]) return false;
      if (pri === 3 && PRI[best.kind] === 3 && dist(ld.from, o) < dist(ld.from, best.seat)) return false;
    }
  }
  return true;
}

function resolveLock(c: Ctx): void {
  const { s } = c;
  const ld = s.lastDiscard!;
  const best = bestClaim(s.lock!.claims, ld.from);
  for (const cl of s.lock!.claims) if (cl !== best && cl.seat !== best.seat) c.ev.push({ t: 'CLAIM_LOST', seat: cl.seat });
  s.lock = null;
  s.drawPending = null;
  s.staging = null;
  const p = s.players[best.seat];
  s.lastDiscard = null;
  if (best.kind === 'HU') { winHand(c, best.seat, 'discard', ld.from, ld.id); return; }
  const d = s.discards.find((e) => e.id === ld.id);
  if (d) d.claimed = true;
  for (const id of best.tileIds) removeId(p.hand, id);
  const tiles = [...best.tileIds, ld.id].sort((a, b) => kindOf(a) - kindOf(b) || a - b);
  const meld: Meld = {
    type: best.kind === 'CHOW' ? 'chow' : best.kind === 'PONG' ? 'pong' : 'kong',
    tiles, from: ld.from,
  };
  if (best.kind === 'KONG') meld.kong = 'exposed';
  p.melds.push(meld);
  s.turn = best.seat;
  s.drawnId = null;
  s.afterKong = false;
  c.ev.push({ t: 'CLAIM', seat: best.seat, kind: best.kind });
  if (best.kind === 'KONG') {
    c.ev.push({ t: 'KONG', seat: best.seat, kong: 'exposed' });
    if (!drawReplacement(c, best.seat)) return;
    s.afterKong = true;
  }
  s.phase = 'AWAIT_DISCARD';
  bump(s);
}

/* ------------------------------------------------------------------ kongs */

function completeAddedKong(c: Ctx): void {
  const { s } = c;
  const rob = s.rob!;
  const p = s.players[rob.seat];
  removeId(p.hand, rob.tileId);
  const m = p.melds[rob.meldIndex];
  m.type = 'kong';
  m.kong = 'added';
  m.tiles.push(rob.tileId);
  s.rob = null;
  c.ev.push({ t: 'KONG', seat: rob.seat, kong: 'added' });
  s.phase = 'AWAIT_DISCARD';
  if (!drawReplacement(c, rob.seat)) return;
  s.afterKong = true;
  bump(s);
}

function robbers(s: GameState, kongSeat: number, kind: number): number[] {
  const out: number[] = [];
  for (let o = 0; o < 4; o++) {
    if (o === kongSeat) continue;
    const p = s.players[o];
    const cnt = countKinds(p.hand);
    cnt[kind]++;
    if (canWin(cnt, p.melds.length)) out.push(o);
  }
  return out;
}

function resolveRob(c: Ctx): void {
  const { s } = c;
  const rob = s.rob!;
  if (rob.claims.length === 0) { completeAddedKong(c); return; }
  const best = bestClaim(rob.claims, rob.seat);
  removeId(s.players[rob.seat].hand, rob.tileId);
  s.phase = 'AWAIT_DISCARD';
  winHand(c, best.seat, 'rob', rob.seat, rob.tileId);
}

/* ------------------------------------------------------------------ timers */

function tick(c: Ctx): void {
  const { s, now } = c;
  if (s.staging && (s.phase !== 'AWAIT_DRAW' || !s.lastDiscard || s.lastDiscard.discardId !== s.staging.discardId || now >= s.staging.until)) {
    s.staging = null;
    bump(s);
  }
  if (s.staging) return; // Hold draw/claim timers while a Real Mode player is picking matching tiles in hand
  if (s.phase === 'AWAIT_DRAW' && s.drawPending && !s.lock && now >= s.drawPending.commitAt) commitDraw(c);
  if (s.phase === 'AWAIT_DRAW' && s.lock && now >= s.lock.until) resolveLock(c);
  if (s.phase === 'ROB_WINDOW' && s.rob && now >= s.rob.until) resolveRob(c);
}

/* ------------------------------------------------------------------ reducer */

export function reduce(prev: GameState, cmd: Cmd, now: number, rng: Rng = cryptoRng): Out {
  const s: GameState = structuredClone(prev);
  const ev: Ev[] = [];
  const c: Ctx = { s, ev, now, rng };
  const nack = (seat: number, reason: string, clear = false): void => {
    ev.push({ t: 'NACK', seat, reason, clearSelection: clear, action: 'kind' in cmd ? cmd.kind : cmd.type });
  };

  switch (cmd.type) {
    case 'TICK':
      tick(c);
      break;

    case 'PAHAM': {
      if (s.phase !== 'TUTORIAL') break;
      s.ready[cmd.seat] = true;
      bump(s);
      if (s.players.every((p, i) => p.isBot || s.ready[i])) dealHand(c);
      break;
    }

    case 'DRAW': {
      if (s.phase !== 'AWAIT_DRAW' || s.turn !== cmd.seat) { nack(cmd.seat, 'NOT_YOUR_TURN'); break; }
      if (s.lock) { nack(cmd.seat, 'CLAIM_LOCKED'); break; }
      if (s.drawPending) break;
      if (now < s.claimsOpenAt) { nack(cmd.seat, 'TOO_EARLY'); break; }
      s.drawPending = { seat: cmd.seat, commitAt: now + CFG.DRAW_GRACE_MS };
      ev.push({ t: 'DRAW_PENDING', seat: cmd.seat });
      bump(s);
      break;
    }

    case 'DISCARD': {
      if (now < s.actionsOpenAt) { nack(cmd.seat, 'DEALING'); break; }
      if (s.phase !== 'AWAIT_DISCARD' || s.turn !== cmd.seat) { nack(cmd.seat, 'NOT_YOUR_TURN'); break; }
      const p = s.players[cmd.seat];
      if (!p.hand.includes(cmd.tileId)) { nack(cmd.seat, 'NO_TILE'); break; }
      removeId(p.hand, cmd.tileId);
      s.discardSeq++;
      s.discards.push({ id: cmd.tileId, from: cmd.seat, claimed: false });
      s.lastDiscard = { id: cmd.tileId, from: cmd.seat, discardId: s.discardSeq };
      s.turn = (cmd.seat + 1) % 4;
      s.phase = 'AWAIT_DRAW';
      s.claimsOpenAt = now + CFG.MIN_CLAIM_MS;
      s.drawnId = null;
      s.afterKong = false;
      ev.push({ t: 'DISCARD', seat: cmd.seat, tileId: cmd.tileId });
      bump(s);
      break;
    }

    case 'STAGE_CLAIM': {
      const seat = cmd.seat;
      const ld = s.lastDiscard;
      if (!cmd.active) {
        if (s.staging && s.staging.seat === seat) {
          s.staging = null;
          bump(s);
        }
        break;
      }
      if (s.phase !== 'AWAIT_DRAW' || !ld || ld.discardId !== cmd.discardId || seat === ld.from) {
        nack(seat, 'STALE_DISCARD');
        break;
      }
      if (s.staging && s.staging.seat !== seat) {
        nack(seat, 'CLAIM_LOCKED');
        break;
      }
      const p = s.players[seat];
      if (claimOptions(countKinds(p.hand), p.melds.length, kindOf(ld.id), seat, ld.from).length === 0) {
        nack(seat, 'INVALID_CLAIM', true);
        break;
      }
      if (s.drawPending) {
        ev.push({ t: 'DRAW_CANCELLED', seat: s.drawPending.seat });
        s.drawPending = null;
      }
      s.staging = { seat, discardId: ld.discardId, until: now + 15000 };
      bump(s);
      break;
    }

    case 'CLAIM': {
      const seat = cmd.seat;
      if (s.phase === 'ROB_WINDOW' && s.rob) {
        const rob = s.rob;
        const k = kindOf(rob.tileId);
        const pot = robbers(s, rob.seat, k);
        if (cmd.kind !== 'HU' || seat === rob.seat || !pot.includes(seat)) { nack(seat, 'INVALID_CLAIM', true); break; }
        rob.claims = rob.claims.filter((x) => x.seat !== seat);
        rob.claims.push({ seat, kind: 'HU', tileIds: [] });
        ev.push({ t: 'CLAIM_OPEN', seat, kind: 'HU' });
        bump(s);
        const nearest = pot.sort((a, b) => dist(rob.seat, a) - dist(rob.seat, b))[0];
        if (seat === nearest) resolveRob(c);
        break;
      }
      const ld = s.lastDiscard;
      if (s.phase !== 'AWAIT_DRAW' || !ld || ld.discardId !== cmd.discardId) { nack(seat, 'STALE_DISCARD'); break; }
      if (seat === ld.from) { nack(seat, 'OWN_DISCARD'); break; }
      const p = s.players[seat];
      if (!validateClaim(p.hand, kindOf(ld.id), cmd.kind, cmd.tileIds, seat, ld.from, p.melds.length)) {
        nack(seat, 'INVALID_CLAIM', true);
        break;
      }
      if (s.staging && s.staging.seat === seat) s.staging = null;
      if (s.drawPending) { ev.push({ t: 'DRAW_CANCELLED', seat: s.drawPending.seat }); s.drawPending = null; }
      if (!s.lock) s.lock = { openedAt: now, until: now + CFG.CLAIM_LOCK_MS, claims: [] };
      s.lock.claims = s.lock.claims.filter((x) => x.seat !== seat);
      s.lock.claims.push({ seat, kind: cmd.kind, tileIds: cmd.tileIds });
      ev.push({ t: 'CLAIM_OPEN', seat, kind: cmd.kind });
      bump(s);
      if (unbeatable(s)) resolveLock(c);
      break;
    }

    case 'DECLARE_KONG': {
      const seat = cmd.seat;
      if (now < s.actionsOpenAt) { nack(seat, 'DEALING'); break; }
      if (s.phase !== 'AWAIT_DISCARD' || s.turn !== seat) { nack(seat, 'NOT_YOUR_TURN'); break; }
      const p = s.players[seat];
      const ids = cmd.tileIds;
      if (new Set(ids).size !== ids.length || !ids.every((id) => p.hand.includes(id))) { nack(seat, 'INVALID_CLAIM', true); break; }
      if (cmd.kind === 'CONCEALED') {
        const k = ids.length ? kindOf(ids[0]) : -1;
        if (ids.length !== 4 || k < 0 || k >= 34 || !ids.every((id) => kindOf(id) === k)) { nack(seat, 'INVALID_CLAIM', true); break; }
        for (const id of ids) removeId(p.hand, id);
        p.melds.push({ type: 'kong', kong: 'concealed', tiles: ids.slice().sort((a, b) => a - b) });
        ev.push({ t: 'KONG', seat, kong: 'concealed' });
        if (!drawReplacement(c, seat)) break;
        s.afterKong = true;
        bump(s);
      } else {
        const k = ids.length === 1 ? kindOf(ids[0]) : -1;
        const mi = k < 0 || k >= 34 ? -1 : p.melds.findIndex((m) => m.type === 'pong' && kindOf(m.tiles[0]) === k);
        if (ids.length !== 1 || mi < 0) { nack(seat, 'INVALID_CLAIM', true); break; }
        s.rob = { seat, tileId: ids[0], meldIndex: mi, until: now + CFG.CLAIM_LOCK_MS, claims: [] };
        if (robbers(s, seat, k).length === 0) completeAddedKong(c);
        else { s.phase = 'ROB_WINDOW'; bump(s); }
      }
      break;
    }

    case 'HU_SELF': {
      if (now < s.actionsOpenAt) { nack(cmd.seat, 'DEALING'); break; }
      if (s.phase !== 'AWAIT_DISCARD' || s.turn !== cmd.seat) { nack(cmd.seat, 'NOT_YOUR_TURN'); break; }
      const p = s.players[cmd.seat];
      if (!canWin(countKinds(p.hand), p.melds.length)) { nack(cmd.seat, 'INVALID_CLAIM', true); break; }
      winHand(c, cmd.seat, 'self', cmd.seat);
      break;
    }

    case 'NEXT_HAND': {
      if (s.phase !== 'ROUND_END') break;
      if (s.match.final) { s.phase = 'MATCH_END'; bump(s); break; }
      const r = s.result;
      if (r && r.kind === 'win' && r.winner !== s.dealer) {
        s.dealer = (s.dealer + 1) % 4;
        s.match.rotations++;
      }
      s.handNo++;
      s.result = null;
      s.ready = s.players.map((p) => p.isBot);
      s.phase = 'TUTORIAL';
      bump(s);
      break;
    }
  }

  return { state: s, events: ev, changed: s.ver !== prev.ver };
}

export type { Ctx };
