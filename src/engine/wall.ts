import type { Rng } from './rng';

/** 144 tiles sit on a ring: 4 walls x 18 two-tier stacks. Even ring slots are the top tier, odd are the bottom. */
export const RING = 144;
export const WALL_LEN = 36;

export const ringPos = (idx: number, breakPos: number): number => (breakPos + idx) % RING;

/** Which ring slots still hold a tile, given the draw pointers. */
export function presence(front: number, back: number, breakPos: number): boolean[] {
  const out = new Array<boolean>(RING).fill(false);
  for (let i = front; i <= back; i++) out[ringPos(i, breakPos)] = true;
  return out;
}

export const rollDice = (rng: Rng): number[] => [0, 1, 2].map(() => 1 + Math.floor(rng() * 6));

/** The dealer's roll picks the wall (counted from the dealer) and how far along it the wall is broken. */
export function breakFor(dealer: number, dice: number[]): { wall: number; pos: number } {
  const sum = dice.reduce((a, b) => a + b, 0);
  const wall = (dealer + sum - 1) % 4;
  return { wall, pos: wall * WALL_LEN + Math.min(sum, 17) * 2 };
}
