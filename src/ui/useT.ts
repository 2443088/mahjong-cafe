import { useMemo } from 'react';
import { translate, type Key } from '../i18n/dict';
import { useGame } from '../store/gameStore';
import type { View } from '../engine/view';

export type TFn = (key: Key, vars?: Record<string, string | number>) => string;

export function useT(): TFn {
  const lang = useGame((s) => s.prefs.lang);
  return useMemo(() => (key, vars) => translate(lang, key, vars), [lang]);
}

/** The current view for this seat, refreshed ~8x a second so countdowns tick. */
export function useView(): View | null {
  const role = useGame((s) => s.role);
  const game = useGame((s) => s.game);
  const remote = useGame((s) => s.remote);
  const seat = useGame((s) => s.mySeat);
  const rev = useGame((s) => s.rev);
  const bucket = useGame((s) => Math.floor(s.clock / 120));
  return useMemo(() => useGame.getState().getView(), [role, game, remote, seat, rev, bucket]); // eslint-disable-line react-hooks/exhaustive-deps
}
