import type { Cmd, Ev, Difficulty } from '../engine/types';
import type { View } from '../engine/view';

export interface RoomMember {
  playerId: string;
  name: string;
  avatar: number;
  difficulty: Difficulty;
  seat: number;
  connected: boolean;
  isHost: boolean;
}

export type ToHost =
  | { t: 'HELLO'; token: string; playerId: string; seatKey?: string; name: string; avatar: number; difficulty: Difficulty }
  | { t: 'CMD'; n: number; cmd: Cmd }
  | { t: 'SYNC' }
  | { t: 'PING' }
  | { t: 'VOICE'; peerId: string }
  | { t: 'LEAVE' };

export type ToClient =
  | { t: 'WELCOME'; seat: number; seatKey: string; members: RoomMember[]; started: boolean }
  | { t: 'REJECT'; reason: 'started' | 'full' | 'badtoken' | 'badkey' }
  | { t: 'ROSTER'; members: RoomMember[]; started: boolean }
  | { t: 'STATE'; seat: number; view: View; events: Ev[] }
  | { t: 'PONG' }
  | { t: 'VOICE_PEERS'; peers: { seat: number; peerId: string }[] }
  | { t: 'CLOSED'; reason: 'host-left' };

/** Six numeric digits, never starting with 0 (e.g. 210603). */
export const makeToken = (rand: () => number = Math.random): string => String(100000 + Math.floor(rand() * 900000));
export const isToken = (s: string): boolean => /^[1-9]\d{5}$/.test(s);
