import type { Ev } from '../../engine/types';
import type { View } from '../../engine/view';

type Listener = (evs: Ev[], view: View) => void;

let listener: Listener | null = null;
let pending: [Ev[], View][] = [];

/** The store emits engine events here. If the table is not mounted yet (the deal fires the moment everyone is ready) they are replayed on subscribe. */
export function emitEvents(evs: Ev[], view: View): void {
  if (!evs.length) return;
  if (listener) listener(evs, view);
  else {
    pending.push([evs, view]);
    if (pending.length > 20) pending.shift();
  }
}

export function onEvents(fn: Listener): () => void {
  listener = fn;
  const queued = pending;
  pending = [];
  queued.forEach(([e, v]) => fn(e, v));
  return () => { if (listener === fn) listener = null; };
}

export function clearEvents(): void {
  pending = [];
}
