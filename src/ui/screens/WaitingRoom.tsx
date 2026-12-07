import { useGame } from '../../store/gameStore';
import { Avatar } from '../components/Avatar';
import { asset } from '../assets';
import { useT } from '../useT';

export function WaitingRoom() {
  const t = useT();
  const role = useGame((s) => s.role);
  const token = useGame((s) => s.token);
  const members = useGame((s) => s.members);
  const conn = useGame((s) => s.conn);
  const startRoom = useGame((s) => s.startRoom);
  const leave = useGame((s) => s.leave);
  const me = useGame((s) => s.prefs.pid);

  return (
    <div className="lobby">
      <img className="room-bg" src={asset('cafe-bg.webp')} alt="" draggable={false} />
      <div className="lobby-card waiting">
        <header className="lobby-title">
          <span className="brush">麻將</span>
          <h1>{t('brand')}</h1>
        </header>
        <div className="token-big" aria-label={`${t('room')} ${token}`}>
          <small>{t('room')}</small>
          <b>{token}</b>
        </div>
        <p className="hint-text">{t('shareHint')}</p>
        <h2 className="field-label">{t('players')}</h2>
        <ul className="roster">
          {members.map((m) => (
            <li key={m.playerId} className={m.connected ? '' : 'off'}>
              <Avatar n={m.avatar} name={m.name} size={36} />
              <span className="grow">{m.name}{m.playerId === me ? ` (${t('you')})` : ''}</span>
              {m.isHost && <em>{t('host')}</em>}
              {!m.connected && <em>{t('offline')}</em>}
            </li>
          ))}
        </ul>
        {(conn === 'reconnecting' || conn === 'connecting') && <p className="hint-text">{conn === 'connecting' ? t('connecting') : t('reconnecting')}</p>}
        <footer className="lobby-actions">
          {role === 'host' ? <button className="btn primary big" onClick={startRoom}>{t('startGame')}</button> : <span className="hint-text">{t('waitingHost')}</span>}
          <button className="btn" onClick={leave}>{t('leave')}</button>
        </footer>
      </div>
    </div>
  );
}
