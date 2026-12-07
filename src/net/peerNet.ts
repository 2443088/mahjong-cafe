import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { NET } from '../config';
import { NetError, type Link, type Listener, type Net } from './transport';

function peerOptions(): Record<string, unknown> {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const env = import.meta.env as Record<string, string | undefined>;
  const iceServers: RTCIceServer[] = [{ urls: NET.STUN }];
  if (env.VITE_TURN_URL) iceServers.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_PASS });
  const opts: Record<string, unknown> = { config: { iceServers }, debug: 0 };
  // Optional signaling-server override (QA against a local PeerServer, or a self-hosted one).
  const host = q.get('peerHost') ?? env.VITE_PEER_HOST;
  if (host) {
    opts.host = host;
    opts.port = Number(q.get('peerPort') ?? env.VITE_PEER_PORT ?? 443);
    opts.path = q.get('peerPath') ?? env.VITE_PEER_PATH ?? '/';
    opts.secure = (q.get('peerSecure') ?? env.VITE_PEER_SECURE ?? '1') !== '0';
  }
  return opts;
}

function wrap(dc: DataConnection): Link {
  return {
    peerId: dc.peer,
    send: (m) => { if (dc.open) dc.send(m); },
    onMessage: (cb) => { dc.on('data', cb); },
    onClose: (cb) => { dc.on('close', cb); dc.on('error', cb); },
    close: () => dc.close(),
  };
}

/** PeerJS over the free public signaling server (WebRTC data channels). */
export class PeerNet implements Net {
  /** The Peer behind the most recent listen()/dial(), reused for voice calls. */
  peer: Peer | null = null;

  private async open(id?: string): Promise<Peer> {
    const { default: PeerCtor } = await import('peerjs');
    const peer = id ? new PeerCtor(id, peerOptions()) : new PeerCtor(peerOptions());
    await new Promise<void>((resolve, reject) => {
      peer.on('open', () => resolve());
      peer.on('error', (e: { type: string }) => reject(new NetError(e.type === 'unavailable-id' ? 'unavailable-id' : e.type)));
    });
    this.peer = peer;
    return peer;
  }

  async listen(id: string, onLink: (l: Link) => void): Promise<Listener> {
    const peer = await this.open(id);
    peer.on('connection', (dc) => dc.on('open', () => onLink(wrap(dc))));
    return { close: () => peer.destroy() };
  }

  async dial(id: string, timeoutMs = 8000): Promise<Link> {
    const peer = await this.open();
    return new Promise<Link>((resolve, reject) => {
      const dc = peer.connect(id, { reliable: true, serialization: 'json' });
      const timer = setTimeout(() => { peer.destroy(); reject(new NetError('timeout')); }, timeoutMs);
      dc.on('open', () => { clearTimeout(timer); resolve(wrap(dc)); });
      peer.on('error', (e: { type: string }) => { clearTimeout(timer); peer.destroy(); reject(new NetError(e.type)); });
    });
  }
}
