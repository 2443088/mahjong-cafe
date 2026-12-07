import { useMemo, useState } from 'react';
import { kindOf } from '../../engine/tiles';
import type { DiscardEntry } from '../../engine/types';
import { useT } from '../useT';
import { Tile } from './Tile';

/** The "Draft" panel: every discarded tile (white faces) grouped by kind, with a count badge per kind. */
export function DiscardHistory({ discards }: { discards: DiscardEntry[] }) {
  const t = useT();
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const groups = useMemo(() => {
    const m = new Map<number, number>();
    for (const d of discards) m.set(kindOf(d.id), (m.get(kindOf(d.id)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [discards]);

  return (
    <aside className="draft" aria-label={t('draft')}>
      <button className="draft-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>{t('draft')}</span>
        <b>{discards.length}</b>
        <span className="caret">{open ? t('hide') : t('show')}</span>
      </button>
      {open && (
        <div className="draft-grid">
          {groups.length === 0 && <span className="draft-empty">{t('draftEmpty')}</span>}
          {groups.map(([k, n]) => (
            <span className="hist-item" key={k}>
              <Tile kind={k} />
              <span className="count" aria-label={`${n}`}>{n}</span>
            </span>
          ))}
        </div>
      )}
    </aside>
  );
}
