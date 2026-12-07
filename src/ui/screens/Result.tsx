import { sortIds } from '../../engine/tiles';
import type { View } from '../../engine/view';
import { useGame } from '../../store/gameStore';
import { Avatar } from '../components/Avatar';
import { Tile } from '../components/Tile';
import { useT } from '../useT';

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function ResultOverlay({ view }: { view: View }) {
  const t = useT();
  const dispatch = useGame((s) => s.dispatch);
  const role = useGame((s) => s.role);
  const startSolo = useGame((s) => s.startSolo);
  const leave = useGame((s) => s.leave);
  const r = view.result;
  const me = view.mySeat;

  if (view.phase === 'MATCH_END') {
    const order = [...view.players].sort((a, b) => b.points - a.points);
    return (
      <div className="overlay">
        <div className="result-card">
          <h2>{t('finalTitle')}</h2>
          <p className="muted">{t('finalNote')}</p>
          <ol className="standings">
            {order.map((p, i) => (
              <li key={p.seat} className={p.seat === me ? 'me' : ''}>
                <span className="rank">{i + 1}</span>
                <Avatar n={p.avatar} name={p.name} size={32} />
                <span className="grow">{p.name}</span>
                <b>{p.points}</b>
              </li>
            ))}
          </ol>
          <div className="row">
            {role === 'solo' && <button className="btn primary" onClick={startSolo}>{t('playAgain')}</button>}
            <button className="btn" onClick={leave}>{t('leaveGame')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (view.phase !== 'ROUND_END' || !r) return null;
  const w = r.winner;
  const typeKey = r.handType === 'sevenPairs' ? 'sevenPairs' : r.handType === 'thirteenOrphans' ? 'thirteenOrphans' : 'standard';
  const modeKey = r.mode === 'self' ? 'selfDraw' : r.mode === 'rob' ? 'robWin' : 'discardWin';
  return (
    <div className="overlay">
      <div className="result-card">
        {r.kind === 'draw' ? (
          <>
            <h2>{t('drawGame')}</h2>
            <p className="muted">{t('drawGameNote')}</p>
          </>
        ) : (
          <>
            <h2>{t('wins', { name: view.players[w!].name })}</h2>
            <p className="muted">
              {t(modeKey)}{r.mode !== 'self' && r.from !== undefined ? t('fromWho', { name: view.players[r.from].name }) : ''} · {t(typeKey)}
              {r.flowerCount ? ` · ${t('bonusTiles', { n: r.flowerCount })}` : ''}
              {r.mult && r.mult > 1 ? ` · x${r.mult}` : ''}
            </p>
            <div className="win-hand">
              {r.reveal.melds[w!].map((m, i) => (
                <span className="meld" key={i}>{m.tiles.map((id) => <Tile key={id} id={id} />)}</span>
              ))}
              <span className="meld">{sortIds(r.reveal.hands[w!]).map((id) => <Tile key={id} id={id} gold={id === r.winTile} />)}</span>
            </div>
          </>
        )}
        <ul className="deltas">
          {view.players.map((p) => (
            <li key={p.seat} className={p.seat === me ? 'me' : ''}>
              <Avatar n={p.avatar} name={p.name} size={26} />
              <span className="grow">{p.name}</span>
              <span className={r.delta[p.seat] > 0 ? 'pos' : r.delta[p.seat] < 0 ? 'neg' : ''}>{r.kind === 'draw' ? '0' : signed(r.delta[p.seat])}</span>
              <b>{p.points}</b>
            </li>
          ))}
        </ul>
        <div className="row">
          <button className="btn primary" onClick={() => dispatch({ type: 'NEXT_HAND' })}>
            {view.final ? t('finalStandings') : t('nextHand')}
          </button>
        </div>
      </div>
    </div>
  );
}
