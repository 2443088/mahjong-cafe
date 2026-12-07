import type { CSSProperties, HTMLAttributes, MouseEventHandler } from 'react';
import type { Combo } from '../../engine/analysis';
import { kindOf } from '../../engine/tiles';

const NUM = '一二三四五六七八九';
const GREEN = '#2F7D5B';
const RED = '#B23A31';
const BLUE = '#2D5DA8';

const BAM: Record<number, [number, number, boolean?][]> = {
  2: [[30, 22], [30, 58]],
  3: [[30, 22], [18, 58], [42, 58]],
  4: [[18, 22], [42, 22], [18, 58], [42, 58]],
  5: [[16, 22], [44, 22], [30, 40, true], [16, 58], [44, 58]],
  6: [[16, 22], [30, 22], [44, 22], [16, 58], [30, 58], [44, 58]],
  7: [[30, 14, true], [16, 38], [30, 38], [44, 38], [16, 64], [30, 64], [44, 64]],
  8: [[12, 22], [24, 22], [36, 22], [48, 22], [12, 58], [24, 58], [36, 58], [48, 58]],
  9: [[16, 14], [30, 14, true], [44, 14], [16, 40], [30, 40, true], [44, 40], [16, 66], [30, 66, true], [44, 66]],
};
const DOT: Record<number, [number, number][]> = {
  1: [[30, 40]],
  2: [[30, 22], [30, 58]],
  3: [[16, 18], [30, 40], [44, 62]],
  4: [[18, 24], [42, 24], [18, 56], [42, 56]],
  5: [[18, 22], [42, 22], [30, 40], [18, 58], [42, 58]],
  6: [[18, 18], [42, 18], [18, 40], [42, 40], [18, 62], [42, 62]],
  7: [[14, 12], [30, 20], [46, 28], [18, 50], [42, 50], [18, 66], [42, 66]],
  8: [[18, 12], [42, 12], [18, 32], [42, 32], [18, 52], [42, 52], [18, 72], [42, 72]],
  9: [[14, 16], [30, 16], [46, 16], [14, 40], [30, 40], [46, 40], [14, 64], [30, 64], [46, 64]],
};
const DOT_R = [0, 15, 11, 9, 10, 9, 8, 6.5, 6.5, 7];
const DOT_COLORS = [GREEN, RED, BLUE];

function Bamboo({ n }: { n: number }) {
  if (n === 1) {
    return (
      <svg viewBox="0 0 60 80" className="pips" aria-hidden>
        <path d="M30 62 C20 70 14 74 8 76 C18 66 22 60 24 52" fill={GREEN} />
        <path d="M30 62 C40 70 46 74 52 76 C42 66 38 60 36 52" fill={GREEN} />
        <ellipse cx="30" cy="46" rx="12" ry="17" fill={GREEN} />
        <circle cx="30" cy="25" r="8" fill={RED} />
        <path d="M37 24 L47 27 L37 30 Z" fill="#D9A23A" />
        <circle cx="33" cy="23" r="1.6" fill="#FBF8EE" />
      </svg>
    );
  }
  const h = n <= 6 ? 22 : n === 8 ? 24 : 20;
  return (
    <svg viewBox="0 0 60 80" className="pips" aria-hidden>
      {BAM[n].map(([x, y, red], i) => (
        <g key={i}>
          <rect x={x - 4} y={y - h / 2} width="8" height={h} rx="3.5" fill={red ? RED : GREEN} />
          <line x1={x - 4} x2={x + 4} y1={y} y2={y} stroke="rgba(0,0,0,.28)" strokeWidth="1.4" />
          <line x1={x - 2} x2={x - 2} y1={y - h / 2 + 3} y2={y + h / 2 - 3} stroke="rgba(255,255,255,.28)" strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  );
}

function Dots({ n }: { n: number }) {
  const r = DOT_R[n];
  return (
    <svg viewBox="0 0 60 80" className="pips" aria-hidden>
      {DOT[n].map(([x, y], i) => {
        const c = n === 1 ? GREEN : DOT_COLORS[i % 3];
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={c} />
            <circle cx={x} cy={y} r={r * 0.62} fill="#FBF8EE" />
            <circle cx={x} cy={y} r={r * 0.32} fill={n === 1 ? RED : c} />
          </g>
        );
      })}
    </svg>
  );
}

export function Face({ k }: { k: number }) {
  if (k < 9) {
    return (
      <span className="wan">
        <span className="glyph num">{NUM[k]}</span>
        <span className="glyph suit">萬</span>
      </span>
    );
  }
  if (k < 18) return <Bamboo n={k - 8} />;
  if (k < 27) return <Dots n={k - 17} />;
  if (k < 31) return <span className="glyph wind">{'東南西北'[k - 27]}</span>;
  if (k === 31) return <span className="glyph dragon" style={{ color: RED }}>中</span>;
  if (k === 32) return <span className="glyph dragon" style={{ color: GREEN }}>發</span>;
  if (k === 33) return <span className="whitedragon" aria-label="white dragon" />;
  const b = k - 34;
  return (
    <span className="bonus" style={{ color: b < 4 ? RED : GREEN }}>
      <span className="glyph">{'梅蘭菊竹春夏秋冬'[b]}</span>
      <span className="bnum">{(b % 4) + 1}</span>
    </span>
  );
}

interface TileProps {
  id?: number;
  kind?: number;
  back?: boolean;
  selected?: boolean;
  dot?: boolean;
  gold?: boolean;
  fresh?: boolean;
  dim?: boolean;
  combo?: Combo;
  dom?: HTMLAttributes<HTMLDivElement> & Record<string, unknown>;
  className?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<HTMLDivElement>;
}

export function Tile({ id, kind, back, selected, dot, gold, fresh, dim, combo, dom, className = '', style, onClick }: TileProps) {
  const k = kind ?? (id !== undefined ? kindOf(id) : 0);
  const cls = ['tile', back ? 'back' : '', selected ? 'sel' : '', combo ? `combo combo-${combo}` : '', gold ? 'gold' : '', fresh ? 'fresh' : '', dim ? 'dim' : '', onClick ? 'clickable' : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} style={style} onClick={onClick} role={onClick ? 'button' : undefined} data-tid={id} {...dom}>
      {!back && <Face k={k} />}
      {dot && <i className="hint-dot" />}
    </div>
  );
}
