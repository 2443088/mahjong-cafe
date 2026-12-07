import type { PublicPlayer } from '../../engine/view';
import { Avatar } from './Avatar';

export function MicIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

export function SpeakerIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10v4h4l5 4V6l-5 4H4z" />
      {off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  );
}

interface Props {
  p: PublicPlayer;
  pos: 'top' | 'left' | 'right';
  turn: boolean;
  dealer: boolean;
  speaking: boolean;
}

/** Circular avatar with a mic badge; a green ring and sound waves pulse while the player talks. */
export function SeatAvatar({ p, pos, turn, dealer, speaking }: Props) {
  return (
    <div className={`seat-avatar seat-${pos} ${turn ? 'turn' : ''} ${p.online ? '' : 'offline'}`}>
      <div className={`av-wrap ${speaking ? 'speaking' : ''}`}>
        {speaking && <><i className="wave" /><i className="wave w2" /></>}
        <Avatar n={p.avatar} name={p.name} size={64} />
        <span className={`mic-dot ${speaking ? 'live' : ''}`}>
          <MicIcon off={p.isBot || !speaking} />
        </span>
      </div>
      <span className="seat-name">
        {p.name}
        {dealer ? <em className="dealer-mark">東</em> : null}
      </span>
    </div>
  );
}
