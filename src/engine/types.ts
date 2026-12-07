import type { ClaimKind } from './claims';
import type { HandType } from './win';

export type TileBack = 'jade' | 'sapphire' | 'obsidian' | 'ruby';
export type Difficulty = 'easy' | 'real';
export type Phase = 'TUTORIAL' | 'AWAIT_DISCARD' | 'AWAIT_DRAW' | 'ROB_WINDOW' | 'ROUND_END' | 'MATCH_END';

export interface Meld {
  type: 'chow' | 'pong' | 'kong';
  kong?: 'exposed' | 'concealed' | 'added';
  tiles: number[];
  from?: number;
}

export interface Player {
  seat: number;
  name: string;
  avatar: number;
  tileBack: TileBack;
  difficulty: Difficulty;
  isBot: boolean;
  hand: number[];
  melds: Meld[];
  flowers: number[];
}

export interface PlayerInit {
  name: string;
  avatar: number;
  tileBack: TileBack;
  difficulty: Difficulty;
  isBot: boolean;
}

export interface Claim {
  seat: number;
  kind: ClaimKind;
  tileIds: number[];
}

export interface Reveal {
  hands: number[][];
  melds: Meld[][];
  flowers: number[][];
}

export interface Result {
  kind: 'win' | 'draw';
  winner?: number;
  mode?: 'self' | 'discard' | 'rob';
  from?: number;
  handType?: HandType;
  flowerCount?: number;
  mult?: number;
  winTile?: number;
  delta: number[];
  reveal: Reveal;
}

export interface DiscardEntry {
  id: number;
  from: number;
  claimed: boolean;
}

export interface GameState {
  schema: number;
  ver: number;
  players: Player[];
  phase: Phase;
  wall: number[];
  front: number; // next normal draw index
  back: number; // next replacement draw index (counts down)
  dealer: number;
  handNo: number;
  turn: number;
  drawnId: number | null;
  afterKong: boolean;
  discards: DiscardEntry[];
  lastDiscard: { id: number; from: number; discardId: number } | null;
  discardSeq: number;
  claimsOpenAt: number;
  drawPending: { seat: number; commitAt: number } | null;
  staging: { seat: number; discardId: number; until: number } | null;
  lock: { openedAt: number; until: number; claims: Claim[] } | null;
  rob: { seat: number; tileId: number; meldIndex: number; until: number; claims: Claim[] } | null;
  ready: boolean[];
  points: number[];
  result: Result | null;
  match: { rotations: number; handsPlayed: number; final: boolean };
  startedAt: number;
  dice: number[];
  breakPos: number; // ring position where the wall was broken
  actionsOpenAt: number;
}

export type Cmd =
  | { type: 'PAHAM'; seat: number }
  | { type: 'DRAW'; seat: number }
  | { type: 'DISCARD'; seat: number; tileId: number }
  | { type: 'STAGE_CLAIM'; seat: number; discardId: number; active: boolean }
  | { type: 'CLAIM'; seat: number; kind: ClaimKind; discardId: number; tileIds: number[] }
  | { type: 'DECLARE_KONG'; seat: number; kind: 'CONCEALED' | 'ADDED'; tileIds: number[] }
  | { type: 'HU_SELF'; seat: number }
  | { type: 'NEXT_HAND' }
  | { type: 'TICK' };

export type Ev =
  | { t: 'DEALT'; dice: number[]; breakPos: number; dealer: number }
  | { t: 'DRAW_PENDING'; seat: number }
  | { t: 'DRAW_CANCELLED'; seat: number }
  | { t: 'DRAW'; seat: number; idx: number; from: 'front' | 'back' }
  | { t: 'FLOWER'; seat: number; tileId: number }
  | { t: 'DISCARD'; seat: number; tileId: number }
  | { t: 'CLAIM_OPEN'; seat: number; kind: ClaimKind }
  | { t: 'CLAIM_LOST'; seat: number }
  | { t: 'CLAIM'; seat: number; kind: ClaimKind }
  | { t: 'KONG'; seat: number; kong: 'concealed' | 'added' | 'exposed' }
  | { t: 'HU'; seat: number; mode: 'self' | 'discard' | 'rob' }
  | { t: 'DRAW_GAME' }
  | { t: 'NACK'; seat: number; reason: string; action: string; clearSelection: boolean };
