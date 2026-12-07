import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { Avatar } from '../components/Avatar';
import { LangSwitch, SettingsModal } from '../components/Modals';
import { Icon } from '../components/TopBar';
import { asset, AVATAR_COUNT } from '../assets';
import { useT } from '../useT';

export function Lobby() {
  const t = useT();
  const prefs = useGame((s) => s.prefs);
  const setPrefs = useGame((s) => s.setPrefs);
  const startSolo = useGame((s) => s.startSolo);
  const createRoom = useGame((s) => s.createRoom);
  const joinRoom = useGame((s) => s.joinRoom);
  const busy = useGame((s) => s.busy);
  const err = useGame((s) => s.joinError);
  const [token, setToken] = useState('');
  const [settings, setSettings] = useState(false);

  return (
    <div className="lobby">
      <img className="room-bg" src={asset('cafe-bg.webp')} alt="" draggable={false} />
      <button className="nav-btn lobby-settings" onClick={() => setSettings(true)}>
        <span className="ico"><Icon name="gear" /></span><small>{t('settings')}</small>
      </button>
      <div className="lobby-card">
        <header className="lobby-title">
          <span className="brush">麻將</span>
          <h1>{t('brand')}</h1>
          <p>{t('tagline')}</p>
        </header>
        <div className="lobby-lang"><LangSwitch /></div>

        <div className="lobby-grid">
          <section>
            <label className="field-label" htmlFor="pname">{t('yourName')}</label>
            <input id="pname" className="text-input" value={prefs.name} maxLength={14} placeholder={t('namePlaceholder')} onChange={(e) => setPrefs({ name: e.target.value })} />
            <span className="field-label">{t('avatar')}</span>
            <div className="avatar-grid">
              {Array.from({ length: AVATAR_COUNT }, (_, i) => i + 1).map((n) => (
                <button key={n} className={`avatar-pick ${prefs.avatar === n ? 'on' : ''}`} onClick={() => setPrefs({ avatar: n })} aria-label={`${t('avatar')} ${n}`} aria-pressed={prefs.avatar === n}>
                  <Avatar n={n} name={prefs.name || 'P'} size={44} />
                </button>
              ))}
            </div>
          </section>
          <section>
            <span className="field-label">{t('mode')}</span>
            <div className="segmented" role="group" aria-label={t('mode')}>
              <button className={prefs.difficulty === 'easy' ? 'on' : ''} onClick={() => setPrefs({ difficulty: 'easy' })} aria-pressed={prefs.difficulty === 'easy'}>{t('easyMode')}</button>
              <button className={prefs.difficulty === 'real' ? 'on' : ''} onClick={() => setPrefs({ difficulty: 'real' })} aria-pressed={prefs.difficulty === 'real'}>{t('realMode')}</button>
            </div>
            <p className="hint-text">{prefs.difficulty === 'easy' ? t('easyDesc') : t('realDesc')}</p>
            <div className="join-row">
              <input
                className="text-input token-input"
                inputMode="numeric"
                maxLength={6}
                placeholder={t('tokenPlaceholder')}
                aria-label={t('tokenPlaceholder')}
                value={token}
                onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onKeyDown={(e) => { if (e.key === 'Enter') void joinRoom(token); }}
              />
              <button className="btn" disabled={busy} onClick={() => void joinRoom(token)}>{t('joinRoom')}</button>
            </div>
            {err && <p className="error-text" role="alert">{t(err)}</p>}
          </section>
        </div>

        <footer className="lobby-actions">
          <button className="btn primary big" disabled={busy} onClick={startSolo}>{t('playSolo')}</button>
          <button className="btn big" disabled={busy} onClick={() => void createRoom()}>{busy ? t('creating') : t('createRoom')}</button>
        </footer>
      </div>
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}
