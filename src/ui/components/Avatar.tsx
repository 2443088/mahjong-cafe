import { useEffect, useState } from 'react';
import { avatarSrc } from '../assets';

const TINTS = ['#9DB8AA', '#D9B98A', '#8E9296', '#C9A98F', '#A7BFA0', '#B8B09A'];

/** Shows custom avatar PNGs (ag-1..3, ab-1..3); falls back to an initial on a tinted circle if missing. */
export function Avatar({ n, name, size = 40 }: { n: number; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [n]);

  const style = { width: size, height: size, fontSize: size * 0.45, objectFit: 'cover' as const };
  if (broken) {
    return (
      <span className="avatar avatar-fallback" style={{ ...style, background: TINTS[(n - 1) % TINTS.length] }}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return <img className="avatar" style={style} src={avatarSrc(n)} alt="" onError={() => setBroken(true)} draggable={false} />;
}