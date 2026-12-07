import { NET } from '../config';
import type { Cmd, Difficulty, Ev } from '../engine/types';
import type { View } from '../engine/view';
import type { RoomMember, ToClient, ToHost } from './protocol';
import type { Link, Net } from './transport';

export type ConnStatus = 'connecting' | 'ok' | 'reconnecting' | 'lost' | 'closed';

export interface ClientOpts {
  net: Net;
  token: string;
  me: { playerId: string; name: string; avatar: number; difficulty: Difficulty };
  seatKey?: string;
  onWelcome: (w: { seat: number; seatKey: string; members: RoomMember[]; started: boolean }) => void;
  onRoster: (members: RoomMember[], started: boolean) => void;
  onState: (view: View, events: Ev[], seat: number) => void;
  onStatus: (s: ConnStatus) => void;
  onReject: (reason: 'started' | 'full' | 'badtoken' | 'badkey') => void;
  onClosed?: () => void;
  onVoicePeers?: (peers: { seat: number; peerId: string }[]) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** One player's connection to the host, with automatic reconnect (page refreshes, flaky mobile data). */
export class ClientConn {
  private link: Link | null = null;
  private stopped = false;
  private n = 0;
  private seatKey: string | undefined;
  private everConnected = false;
  private ping: ReturnType<typeof setInterval> | undefined;

  constructor(private o: ClientOpts) {
    this.seatKey = o.seatKey;
  }

  /** First connection: resolves true once welcomed, false if the room could not be reached or refused us. */
  async join(): Promise<boolean> {
    this.o.onStatus('connecting');
    for (let attempt = 0; attempt < 2 && !this.stopped; attempt++) {
      const ok = await this.dialOnce();
      if (ok) { void this.watch(); return true; }
      await sleep(600);
    }
    this.o.onStatus('lost');
    return false;
  }

  /** After a refresh: keep trying until the host is back. */
  async resume(): Promise<void> {
    this.o.onStatus('reconnecting');
    await this.loop();
  }

  private async dialOnce(): Promise<boolean> {
    try {
      const link = await this.o.net.dial(NET.PEER_PREFIX + this.o.token, 7000);
      let welcomed = false;
      let settle: (v: boolean) => void = () => {};
      const result = new Promise<boolean>((r) => { settle = r; });
      link.onMessage((m: ToClient) => {
        if (m.t === 'REJECT') { this.stopped = m.reason !== 'badkey' ? true : this.stopped; this.o.onReject(m.reason); settle(false); return; }
        if (m.t === 'WELCOME') {
          welcomed = true;
          this.seatKey = m.seatKey;
          this.everConnected = true;
          this.o.onStatus('ok');
          this.o.onWelcome(m);
          settle(true);
          return;
        }
        this.handle(m);
      });
      link.onClose(() => { if (this.link === link) this.link = null; settle(welcomed); });
      this.link = link;
      this.send({ t: 'HELLO', token: this.o.token, playerId: this.o.me.playerId, seatKey: this.seatKey, name: this.o.me.name, avatar: this.o.me.avatar, difficulty: this.o.me.difficulty });
      clearInterval(this.ping);
      this.ping = setInterval(() => this.send({ t: 'PING' }), NET.HEARTBEAT_MS);
      return await result;
    } catch {
      return false;
    }
  }

  private handle(m: ToClient): void {
    switch (m.t) {
      case 'STATE': this.o.onState(m.view, m.events, m.seat); break;
      case 'ROSTER': this.o.onRoster(m.members, m.started); break;
      case 'VOICE_PEERS': this.o.onVoicePeers?.(m.peers); break;
      case 'CLOSED': this.stopped = true; this.o.onStatus('closed'); this.o.onClosed?.(); break;
      default: break;
    }
  }

  /** Reconnect whenever the link drops. */
  private async watch(): Promise<void> {
    while (!this.stopped) {
      await sleep(300);
      if (!this.link) { this.o.onStatus('reconnecting'); await this.loop(); }
    }
  }

  private async loop(): Promise<void> {
    const delays = [1000, 2000, 3000, 5000];
    const started = Date.now();
    for (let i = 0; !this.stopped; i++) {
      if (await this.dialOnce()) { this.send({ t: 'SYNC' }); return; }
      if (this.stopped) return;
      if (Date.now() - started > 120_000) this.o.onStatus('lost');
      await sleep(delays[Math.min(i, delays.length - 1)]);
    }
  }

  send(m: ToHost): void {
    this.link?.send(m);
  }

  command(cmd: Cmd): void {
    this.send({ t: 'CMD', n: ++this.n, cmd });
  }

  announceVoice(peerId: string): void {
    this.send({ t: 'VOICE', peerId });
  }

  leave(): void {
    this.stopped = true;
    clearInterval(this.ping);
    this.send({ t: 'LEAVE' });
    setTimeout(() => this.link?.close(), 50);
  }

  /** Stop without telling the host (tab closing / refresh): the seat stays reserved. */
  detach(): void {
    this.stopped = true;
    clearInterval(this.ping);
    this.link?.close();
  }

  get key(): string | undefined {
    return this.seatKey;
  }

  get connected(): boolean {
    return this.link !== null && this.everConnected;
  }
}
