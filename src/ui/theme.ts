import type { Key } from '../i18n/dict';
import type { TileBack } from '../engine/types';

export const TILE_BACK_COLOR: Record<TileBack, string> = {
  jade: '#2E8B66',
  sapphire: '#1F4FB0',
  obsidian: '#23262b',
  ruby: '#A8312E',
};
export const TILE_BACK_KEY: Record<TileBack, Key> = { jade: 'jade', sapphire: 'sapphire', obsidian: 'obsidian', ruby: 'ruby' };
export const WIND = '東南西北';
export const POS = ['me', 'right', 'top', 'left'] as const;
