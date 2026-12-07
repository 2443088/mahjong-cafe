const reduced = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export interface FlyOpts {
  from: DOMRect;
  to: DOMRect;
  color: string;
  duration?: number;
  delay?: number;
  /** how many tiles this clone stands for (dealing flies 4 at a time) */
  stack?: number;
}

/** Lifts a 3D tile-back clone off `from` and carries it in an arc to `to`. Resolves when it lands. */
export function flyTile({ from, to, color, duration = 460, delay = 0, stack = 1 }: FlyOpts): Promise<void> {
  if (reduced()) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(() => {
      const el = document.createElement('div');
      el.className = 'tile back fly';
      el.style.cssText = `position:fixed;left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px;--tw:${to.width}px;--tile-back:${color};z-index:200;pointer-events:none;will-change:transform,opacity;`;
      if (stack > 1) el.dataset.stack = String(stack);
      document.body.appendChild(el);
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const spin = (dx > 0 ? 1 : -1) * 10;
      const anim = el.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.75) rotate(0deg)`, opacity: 0.85, offset: 0 },
          { transform: `translate3d(${dx * 0.48}px, ${dy * 0.48 - 54}px, 0) scale(1.22) rotate(${spin}deg)`, opacity: 1, offset: 0.48 },
          { transform: 'translate3d(0, -4px, 0) scale(1.03) rotate(0deg)', opacity: 1, offset: 0.88 },
          { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 1 },
        ],
        { duration, easing: 'cubic-bezier(0.22, 0.85, 0.32, 1)', fill: 'both' },
      );
      const done = () => { el.remove(); resolve(); };
      anim.onfinish = done;
      anim.oncancel = done;
    }, delay);
  });
}