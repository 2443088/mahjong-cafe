import { useGame } from '../../store/gameStore';
import { Poster } from '../components/Poster';
import { asset } from '../assets';
import { useT, useView } from '../useT';

export function Paham() {
  const t = useT();
  const v = useView();
  const dispatch = useGame((s) => s.dispatch);
  const leave = useGame((s) => s.leave);
  if (!v) return <div className="paham"><img className="room-bg" src={asset('cafe-bg.webp')} alt="" /><div className="center-msg">{t('connecting')}</div></div>;
  const mine = v.ready[v.mySeat];
  const ready = (
    <div className="ready-col">
      <h2>{t('readyCheck')}</h2>
      <ul className="ready-list">
        {v.players.map((p) => (
          <li key={p.seat}>
            <span>{p.name}</span>
            <b className={v.ready[p.seat] ? 'ok' : ''}>{v.ready[p.seat] ? t('readyWord') : t('readingWord')}</b>
          </li>
        ))}
      </ul>
      <button className="btn paham-btn" disabled={mine} onClick={() => dispatch({ type: 'PAHAM', seat: v.mySeat })}>{t('gotIt')}</button>
      <small>{t('dealtWhen')}</small>
      <button className="link-btn" onClick={leave}>{t('backToLobby')}</button>
    </div>
  );
  return (
    <div className="paham">
      <img className="room-bg" src={asset('cafe-bg.webp')} alt="" draggable={false} />
      <div className="scrim" />
      <Poster aside={ready} />
    </div>
  );
}
