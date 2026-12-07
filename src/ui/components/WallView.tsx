import { memo, useMemo } from 'react';
import { presence } from '../../engine/wall';
import { POS } from '../theme';

const PER = 18; // stacks per wall

interface Props {
  front: number;
  back: number;
  breakPos: number;
  mySeat: number;
  /** ring slot to pulse (the wall-break marker during the dice roll) */
  mark?: number | null;
}

function WallTile3D({ gone, slot }: { gone: boolean; slot: number }) {
  return (
    <div className={`wt3 ${gone ? 'gone' : ''}`} data-p={slot}>
      <span className="f f-front" />
      <span className="f f-back" />
      <span className="f f-top" />
      <span className="f f-side" />
    </div>
  );
}

function WallViewImpl({ front, back, breakPos, mySeat, mark }: Props) {
  const here = useMemo(() => presence(front, back, breakPos), [front, back, breakPos]);
  return (
    <>
      {[0, 1, 2, 3].map((k) => {
        const rel = (k - mySeat + 4) % 4;
        return (
          <div key={k} className={`wall-wrap wall-${POS[rel]}`} style={{ transform: `rotateZ(${(2 - rel) * 90}deg)` }} aria-hidden>
            <div className="wall-panel">
              {Array.from({ length: PER }, (_, c) => {
                const s = k * PER + c;
                const brk = mark !== null && mark !== undefined && Math.floor(mark / 2) === s;
                return (
                  <div key={c} className={`col ${brk ? 'brk' : ''}`}>
                    <WallTile3D gone={!here[2 * s]} slot={2 * s} />
                    <WallTile3D gone={!here[2 * s + 1]} slot={2 * s + 1} />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

export const WallView = memo(WallViewImpl);