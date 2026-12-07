import { useEffect, type ReactNode } from 'react';
import type { TileBack } from '../../engine/types';
import type { Lang } from '../../i18n/dict';
import { useGame } from '../../store/gameStore';
import { TILE_BACK_COLOR, TILE_BACK_KEY } from '../theme';
import { useT } from '../useT';
import { Poster } from './Poster';
import { Tile } from './Tile';

function Modal({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {children}
    </div>
  );
}

export function LangSwitch() {
  const lang = useGame((s) => s.prefs.lang);
  const setPrefs = useGame((s) => s.setPrefs);
  return (
    <div className="segmented lang" role="group" aria-label="Language">
      {(['en', 'id'] as Lang[]).map((l) => (
        <button key={l} className={lang === l ? 'on' : ''} onClick={() => setPrefs({ lang: l })} aria-pressed={lang === l}>
          {l === 'en' ? 'English' : 'Bahasa Indonesia'}
        </button>
      ))}
    </div>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const prefs = useGame((s) => s.prefs);
  const setPrefs = useGame((s) => s.setPrefs);
  const game = useGame((s) => s.started);
  return (
    <Modal onClose={onClose} label={t('settings')}>
      <div className="modal-card settings">
        <h2>{t('settings')}</h2>
        <span className="field-label">{t('language2')}</span>
        <LangSwitch />
        <label className="field-label" htmlFor="vol">{t('sfxVolume')}: {prefs.volume}%</label>
        <input id="vol" className="slider" type="range" min={0} max={100} value={prefs.volume} onChange={(e) => setPrefs({ volume: Number(e.target.value) })} />
        <span className="field-label">{t('tileBack')}</span>
        <div className="back-grid">
          {(Object.keys(TILE_BACK_COLOR) as TileBack[]).map((b) => (
            <button key={b} className={`back-pick ${prefs.tileBack === b ? 'on' : ''}`} style={{ ['--tile-back' as string]: TILE_BACK_COLOR[b] }} onClick={() => setPrefs({ tileBack: b })} aria-pressed={prefs.tileBack === b}>
              <Tile back style={{ ['--tw' as string]: '22px' }} />
              <span>{t(TILE_BACK_KEY[b])}</span>
            </button>
          ))}
        </div>
        {game && <p className="hint-text">{t('currentMode')}: <b>{prefs.difficulty === 'easy' ? t('easyMode') : t('realMode')}</b></p>}
        <div className="row"><button className="btn primary" onClick={onClose}>{t('close')}</button></div>
      </div>
    </Modal>
  );
}

export function HelpModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Modal onClose={onClose} label={t('help')}>
      <div className="modal-card help">
        <Poster aside={<button className="btn primary" onClick={onClose}>{t('close')}</button>} />
      </div>
    </Modal>
  );
}
