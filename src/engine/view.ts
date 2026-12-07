import { CFG } from '../config';
import type { ClaimKind } from './claims';
import { remaining } from './reducer';
import { sortIds } from './tiles';
import type { Difficulty, DiscardEntry, GameState, Meld, Phase, Result, TileBack } from './types';

export interface PublicPlayer {
  seat: number;
  name: string;
  avatar: number;
  tileBack: TileBack;
  difficulty: Difficulty;
  isBot: boolean;
  online: boolean;
  concealed: number;
  melds: Meld[];
  flowers: number[];
  points: number;
}

export interface View {
  ver: number;
  phase: Phase;
  mySeat: number;
  difficulty: Difficulty;
  dealer: number;
  handNo: number;
  rotations: number;
  turn: number;
  wallLeft: number;
  players: PublicPlayer[];
  hand: number[];
  drawnId: number | null;
  discards: DiscardEntry[];
  lastDiscard: { id: number; from: number; discardId: number } | null;
  canDrawBase: boolean; // my draw turn, nothing pending
  drawMsLeft: number;
  drawPending: boolean;
  stagingSeat: number | null;
  lock: { msLeft: number; claims: { seat: number; kind: ClaimKind }[] } | null;
  rob: { seat: number } | null;
  ready: boolean[];
  actionsMsLeft: number;
  startedAt: number;
  front: number;
  back: number;
  breakPos: number;
  dice: number[];
  result: Result | null;
  final: boolean;
}

/** Sanitized snapshot for one seat. Opponent hands are reduced to counts. */
export function makeView(s: GameState, mySeat: number, now: number, online?: boolean[]): View {
  const me = s.players[mySeat];
  const ld = s.lastDiscard;
  const myTurnDraw = s.phase === 'AWAIT_DRAW' && s.turn === mySeat;
  const drawMsLeft = myTurnDraw ? Math.max(0, s.claimsOpenAt - now) : 0;

  const drawn = s.drawnId !== null && s.turn === mySeat && s.phase === 'AWAIT_DISCARD' && me.hand.includes(s.drawnId) ? s.drawnId : null;
  const rest = drawn === null ? me.hand : me.hand.filter((id) => id !== drawn);

  return {
    ver: s.ver,
    phase: s.phase,
    mySeat,
    difficulty: me.difficulty,
    dealer: s.dealer,
    handNo: s.handNo,
    rotations: s.match.rotations,
    turn: s.turn,
    wallLeft: Math.max(0, remaining(s) - CFG.DEAD_WALL),
    players: s.players.map((p) => ({
      seat: p.seat, name: p.name, avatar: p.avatar, tileBack: p.tileBack, difficulty: p.difficulty,
      isBot: p.isBot, online: p.isBot || (online ? online[p.seat] !== false : true), concealed: p.hand.length, melds: p.melds, flowers: p.flowers,
      points: s.points[p.seat],
    })),
    hand: me.difficulty === 'easy' ? sortIds(rest) : rest.slice(), // Real Mode keeps the dealt (shuffled) order
    drawnId: drawn,
    discards: s.discards,
    lastDiscard: ld,
    canDrawBase: myTurnDraw && !s.lock && !s.drawPending && !s.staging,
    drawMsLeft,
    drawPending: !!s.drawPending && s.drawPending.seat === mySeat,
    stagingSeat: s.staging ? s.staging.seat : null,
    lock: s.lock ? { msLeft: Math.max(0, s.lock.until - now), claims: s.lock.claims.map((c) => ({ seat: c.seat, kind: c.kind })) } : null,
    rob: s.rob ? { seat: s.rob.seat } : null,
    ready: s.ready,
    actionsMsLeft: Math.max(0, s.actionsOpenAt - now),
    startedAt: s.startedAt,
    front: s.front,
    back: s.back,
    breakPos: s.breakPos,
    dice: s.dice,
    result: s.result,
    final: s.match.final,
  };
}


/** Re-derive the time-dependent fields after `elapsed` ms (clients hold a snapshot between host messages). */
export function adjustView(v: View, elapsed: number): View {
  if (elapsed <= 0) return v;
  const drawMsLeft = Math.max(0, v.drawMsLeft - elapsed);
  return {
    ...v,
    drawMsLeft,
    actionsMsLeft: Math.max(0, v.actionsMsLeft - elapsed),
    lock: v.lock ? { ...v.lock, msLeft: Math.max(0, v.lock.msLeft - elapsed) } : null,
  };
}

export const canDrawNow = (v: View): boolean => v.canDrawBase && v.drawMsLeft <= 0 && v.actionsMsLeft <= 0;
