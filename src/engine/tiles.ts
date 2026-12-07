/** Kinds: 0-8 wan, 9-17 bamboo, 18-26 dots, 27-30 winds (E S W N), 31-33 dragons (中 發 白), 34-41 bonus. */
export const N_TILES = 144;

export const kindOf = (id: number): number => (id < 136 ? id >> 2 : 34 + (id - 136));
export const isBonus = (k: number): boolean => k >= 34;
export const isSuit = (k: number): boolean => k < 27;
export const isHonor = (k: number): boolean => k >= 27 && k < 34;

export function countKinds(ids: number[]): number[] {
  const c = new Array<number>(34).fill(0);
  for (const id of ids) {
    const k = kindOf(id);
    if (k < 34) c[k]++;
  }
  return c;
}

export function sortIds(ids: number[]): number[] {
  return ids.slice().sort((a, b) => kindOf(a) - kindOf(b) || a - b);
}
