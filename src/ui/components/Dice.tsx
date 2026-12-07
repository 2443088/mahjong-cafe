import { useEffect, useState } from 'react';

const PIPS: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

function Die({ n, rolling }: { n: number; rolling: boolean }) {
  return (
    <span className={`die ${rolling ? 'rolling' : 'settled'}`} aria-label={`die ${n}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[n].includes(i) ? 'pip' : ''} />
      ))}
    </span>
  );
}

/** Three dice that tumble through random faces while `rolling`, then settle on `values`. */
export function Dice({ values, rolling }: { values: number[]; rolling: boolean }) {
  const [faces, setFaces] = useState(values);
  useEffect(() => {
    if (!rolling) { setFaces(values); return; }
    const id = setInterval(() => setFaces(values.map(() => 1 + Math.floor(Math.random() * 6))), 90);
    return () => clearInterval(id);
  }, [rolling, values]);
  return (
    <span className="dice-set">
      {faces.map((n, i) => <Die key={i} n={n} rolling={rolling} />)}
    </span>
  );
}
