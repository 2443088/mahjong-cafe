import { useRef, useState } from 'react';
import type { Combo } from '../../engine/analysis';
import { Tile } from './Tile';

interface Props {
  ids: number[]; // the player's own order
  drawnId: number | null; // shown apart, at the right
  sel: number[];
  combos: Map<number, Combo> | null; // Easy Mode colour borders
  draggable: boolean; // Real Mode only
  shown: number; // tiles visible so far (dealing animation)
  onTileTap: (id: number) => void;
  onReorder: (ids: number[]) => void;
  onMergeDrawn: (id: number, index: number) => void;
}

interface DragRef {
  id: number;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
  slots: number[]; // centre x of each main tile at drag start
  origIdx: number;
  curIdx: number;
  isDrawn: boolean;
}

const move = (arr: number[], from: number, to: number): number[] => {
  const a = arr.slice();
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
};

/** Free drag-and-drop ordering with pointer events. A tap without movement triggers selection/discard. */
export function Hand({ ids, drawnId, sel, combos, draggable, shown, onTileTap, onReorder, onMergeDrawn }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragRef | null>(null);
  const didDrag = useRef(false);
  const [lift, setLift] = useState<{ id: number; dx: number } | null>(null);

  const centers = (): number[] =>
    Array.from(rowRef.current?.querySelectorAll<HTMLElement>('[data-main="1"]') ?? []).map((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });

  const down = (e: React.PointerEvent<HTMLDivElement>, id: number, isDrawn: boolean) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    didDrag.current = false;
    if (!draggable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const slots = centers();
    const idx = ids.indexOf(id);
    drag.current = { id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, slots, origIdx: idx, curIdx: idx, isDrawn };
  };

  const moveEv = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.hypot(dx, e.clientY - d.startY) < 6) return;
    d.moved = true;
    didDrag.current = true;
    if (d.isDrawn) {
      setLift({ id: d.id, dx });
      return;
    }
    const center = d.slots[d.origIdx] + dx;
    let best = 0;
    d.slots.forEach((c, i) => { if (Math.abs(c - center) < Math.abs(d.slots[best] - center)) best = i; });
    if (best !== d.curIdx) {
      onReorder(move(ids, d.curIdx, best));
      d.curIdx = best;
    }
    setLift({ id: d.id, dx: dx - (d.slots[d.curIdx] - d.slots[d.origIdx]) });
  };

  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setLift(null);
    if (d.moved && d.isDrawn) {
      const center = e.clientX;
      const at = d.slots.filter((c) => c < center).length;
      if (at < ids.length) onMergeDrawn(d.id, at);
    }
  };

  const cancel = () => { drag.current = null; setLift(null); };

  const handleClick = (id: number) => {
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    onTileTap(id);
  };

  const props = (id: number, isDrawn: boolean) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => down(e, id, isDrawn),
    onPointerMove: moveEv,
    onPointerUp: up,
    onPointerCancel: cancel,
    'data-main': isDrawn ? '0' : '1',
  });

  const style = (id: number, i: number) => ({
    ...(lift?.id === id ? { transform: `translate(${lift.dx}px, -16px)`, zIndex: 30, transition: 'none' } : {}),
    ...(i >= shown ? { visibility: 'hidden' as const } : {}),
  });

  return (
    <div className="hand" ref={rowRef}>
      {ids.map((id, i) => (
        <Tile
          key={id}
          id={id}
          selected={sel.includes(id)}
          combo={combos?.get(id)}
          className={lift?.id === id ? 'dragging' : ''}
          style={style(id, i)}
          dom={props(id, false)}
          onClick={() => handleClick(id)}
        />
      ))}
      {drawnId !== null && (
        <Tile
          key={drawnId}
          id={drawnId}
          className={`drawn ${lift?.id === drawnId ? 'dragging' : ''}`}
          selected={sel.includes(drawnId)}
          combo={combos?.get(drawnId)}
          style={style(drawnId, ids.length)}
          dom={props(drawnId, true)}
          onClick={() => handleClick(drawnId)}
        />
      )}
    </div>
  );
}