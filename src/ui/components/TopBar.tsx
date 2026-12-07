import { useEffect, useState } from 'react';
import { useT } from '../useT';

const I = {
  clock: <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  help: <path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.1 1-1.1 1.8M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  gear: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1.2-2-3.4-2.3.7a7 7 0 0 0-1.4-.8L15 5h-4l-.3 2.3c-.5.2-1 .5-1.4.8L7 7.4 5 10.8 7 12a7 7 0 0 0 0 1.6L5 14.8l2 3.4 2.3-.7c.4.3.9.6 1.4.8L11 20h4l.3-2.3c.5-.2 1-.5 1.4-.8l2.3.7 2-3.4-2-1.2c.1-.5.1-1 0-1.6z" />,
  exit: <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />,
};

export const Icon = ({ name }: { name: keyof typeof I }) => (
  <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{I[name]}</svg>
);

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

interface Props {
  startedAt: number;
  token: string | null;
  handNo: number;
  onHelp: () => void;
  onSettings: () => void;
  onLeave: () => void;
}

export function TopBar({ startedAt, token, handNo, onHelp, onSettings, onLeave }: Props) {
  const t = useT();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return (
    <header className="topbar">
      <div className="top-left">
        <div className="pill timer"><span className="ico"><Icon name="clock" /></span>{fmt(now - startedAt)}</div>
        <div className="pill token" aria-label={`${t('room')} ${token ?? ''}`}>
          <b>{token ?? t('soloLabel')}</b>
          <small>{token ? t('room') : ' '}</small>
        </div>
      </div>
      <div className="brand-chip">
        <b>{t('brand')}</b>
        <small>{t('round', { n: handNo })}</small>
      </div>
      <nav className="top-right">
        <button className="nav-btn" onClick={onHelp}><span className="ico"><Icon name="help" /></span><small>{t('help')}</small></button>
        <button className="nav-btn" onClick={onSettings}><span className="ico"><Icon name="gear" /></span><small>{t('settings')}</small></button>
        <button className="nav-btn leave" onClick={onLeave}><span className="ico"><Icon name="exit" /></span><small>{t('leaveGame')}</small></button>
      </nav>
    </header>
  );
}
