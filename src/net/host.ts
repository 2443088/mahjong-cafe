import { PERSONAS } from '../bots/brain';
import { BotDriver } from '../bots/driver';
import { NET } from '../config';
import { cryptoRng, type Rng } from '../engine/rng';
import { newGame, reduce } from '../engine/reducer';
import type { Cmd, Difficulty, Ev, GameState, PlayerInit } from '../engine/types';
import { makeView, type View } from '../engine/view';
import type { RoomMember, ToClient, ToHost } from './protocol';
import { NetError, type Link, type Listener, type Net } from './transport';

export interface HostSnapshot {
  token: string | null;
  members: RoomMember[];
  keys: Record<string, string>;
  started: boolean;
  game: GameState | null;
}

export interface HostOpts {
  net?: Net | null;
  token?: string | null;
  rng?: Rng;
  now?: () => number;
  botDelay?: [number, number];
  /** called after anything changed: new events (may be empty) */
  onChange: (events: Ev[]) => void;
  onStatus?: (s: 'listening' | 'retrying') => void;
  onVoicePeers?: (peers: { seat: number; peerId: string }[]) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const randomKey = (): string => Array.from({ length: 12 }, () => Math.floor(Math.random() * 36).toString(36)).join('');

/**
 * The single source of truth for one match. Solo play is a HostServer with no network;
 * a hosted room is the same object plus a listener. Clients only ever receive sanitized per-seat views.
 */
export class HostServer {
  token: string | null;
  members: RoomMember[] = [];
  keys = new Map<string, string>();
  started = false;
  game: GameState | null = null;
  voicePeers = new Map<number, string>();
  private links = new Map<string, Link>();
  private linkOf = new WeakMap<Link, string>();
  private listener: Listener | null = null;
  private driver: BotDriver;
  private rng: Rng;
  private now: () => number;
  private closed = false;

  constructor(private opts: HostOpts, snap?: HostSnapshot) {
    this.rng = opts.rng ?? cryptoRng;
    this.now = opts.now ?? Date.now;
    this.token = opts.token ?? null;
    const isSolo = !opts.net && !this.token;
    const delay: [number, number] | undefined = opts.botDelay ?? (isSolo ? [220, 420] : undefined);
    this.driver = new BotDriver(this.rng, delay);
    if (snap) {
      this.token = snap.token;
      this.members = snap.members.map((m) => ({ ...m, connected: m.isHost }));
      this.keys = new Map(Object.entries(snap.keys));
      this.started = snap.started;
      this.game = snap.game;
    }
  }

  /* ------------------------------------------------------------ lifecycle */

  /** Claim the room's peer id. `restoring` (a host refresh) retries with backoff while the signaling server still holds the old id. */
  async open(restoring = false): Promise<void> {
    const { net } = this.opts;
    if (!net || !this.token) return;
    const id = NET.PEER_PREFIX + this.token;
    const delays = [500, 1000, 2000, 3000, 5000];
    const deadline = this.now() + 90_000;
    for (let i = 0; ; i++) {
      try {
        this.listener = await net.listen(id, (l) => this.onLink(l));
        this.opts.onStatus?.('listening');
        return;
      } catch (e) {
        if (!restoring || this.closed || this.now() > deadline) throw e;
        this.opts.onStatus?.('retrying');
        await sleep(delays[Math.min(i, delays.length - 1)] + Math.random() * 300);
      }
    }
  }

  close(notify = true): void {
    this.closed = true;
    if (notify) this.broadcast({ t: 'CLOSED', reason: 'host-left' });
    for (const l of this.links.values()) l.close();
    this.links.clear();
    this.listener?.close();
    this.listener = null;
  }

  snapshot(): HostSnapshot {
    return { token: this.token, members: this.members, keys: Object.fromEntries(this.keys), started: this.started, game: this.game };
  }

  /* ------------------------------------------------------------ room */

  addHost(m: { playerId: string; name: string; avatar: number; difficulty: Difficulty }): void {
    this.members = [{ ...m, seat: 0, connected: true, isHost: true }];
  }

  /** Create the match. Empty seats get persona bots. */
  start(): void {
    if (this.started) return;
    const taken = new Set(this.members.map((m) => m.avatar));
    const available = PERSONAS.filter((p) => !taken.has(p.avatar));
    const pool = available.length > 0 ? available : PERSONAS;
    let bot = 0;
    const inits: PlayerInit[] = [0, 1, 2, 3].map((seat) => {
      const m = this.members.find((x) => x.seat === seat);
      if (m) return { name: m.name, avatar: m.avatar, tileBack: 'sapphire', difficulty: m.difficulty, isBot: false };
      const persona = pool[bot++ % pool.length];
      return { name: persona.name, avatar: persona.avatar, tileBack: 'sapphire', difficulty: 'real', isBot: true };
    });
    this.game = newGame(inits, this.rng);
    this.started = true;
    this.driver.reset();
    this.broadcast({ t: 'ROSTER', members: this.members, started: true });
    this.afterChange([]);
  }

  private online(): boolean[] {
    return [0, 1, 2, 3].map((s) => this.members.find((m) => m.seat === s)?.connected ?? true);
  }

  viewFor(seat: number): View {
    return makeView(this.game!, seat, this.now(), this.online());
  }

  /* ------------------------------------------------------------ game */

  /** Apply a command from `seat` (the seat is decided here, never trusted from the message). */
  command(seat: number, cmd: Cmd): void {
    if (!this.game) return;
    const c = 'seat' in cmd ? ({ ...cmd, seat } as Cmd) : cmd;
    this.apply(c);
  }

  private apply(cmd: Cmd): void {
    if (!this.game) return;
    const out = reduce(this.game, cmd, this.now(), this.rng);
    if (out.changed) this.game = out.state;
    if (out.changed || out.events.length) this.afterChange(out.events);
  }

  /** Drive bots, assisted claims and timers. Call a few times per second. */
  step(): void {
    if (!this.game) return;
    for (const c of this.driver.step(this.game, this.now())) this.apply(c);
    this.apply({ type: 'TICK' });
  }

  private afterChange(events: Ev[]): void {
    if (this.game) {
      for (const m of this.members) {
        const link = this.links.get(m.playerId);
        if (link && m.connected) link.send({ t: 'STATE', seat: m.seat, view: this.viewFor(m.seat), events } satisfies ToClient);
      }
    }
    this.opts.onChange(events);
  }

  /** Voice: everyone announces the peer id to call. The host relays the list so each player can build the mesh. */
  setVoicePeer(seat: number, peerId: string): void {
    this.voicePeers.set(seat, peerId);
    const peers = [...this.voicePeers].map(([s, p]) => ({ seat: s, peerId: p }));
    this.broadcast({ t: 'VOICE_PEERS', peers });
    this.opts.onVoicePeers?.(peers);
  }

  private broadcast(msg: ToClient): void {
    for (const m of this.members) {
      const l = this.links.get(m.playerId);
      if (l && m.connected) l.send(msg);
    }
  }

  /* ------------------------------------------------------------ links */

  private onLink(link: Link): void {
    link.onMessage((m: ToHost) => this.onMessage(link, m));
    link.onClose(() => this.onClosed(link));
  }

  private memberOf(link: Link): RoomMember | undefined {
    const id = this.linkOf.get(link);
    return id ? this.members.find((m) => m.playerId === id) : undefined;
  }

  private onMessage(link: Link, m: ToHost): void {
    if (m.t === 'HELLO') return this.hello(link, m);
    const me = this.memberOf(link);
    if (!me) return;
    switch (m.t) {
      case 'CMD': this.command(me.seat, m.cmd); break;
      case 'SYNC': if (this.game) link.send({ t: 'STATE', seat: me.seat, view: this.viewFor(me.seat), events: [] } satisfies ToClient); break;
      case 'PING': link.send({ t: 'PONG' } satisfies ToClient); break;
      case 'VOICE': this.setVoicePeer(me.seat, m.peerId); break;
      case 'LEAVE': this.removeMember(me); break;
    }
  }

  private hello(link: Link, m: Extract<ToHost, { t: 'HELLO' }>): void {
    const reject = (reason: Extract<ToClient, { t: 'REJECT' }>['reason']) => { link.send({ t: 'REJECT', reason }); setTimeout(() => link.close(), 50); };
    if (m.token !== this.token) return reject('badtoken');
    let member = this.members.find((x) => x.playerId === m.playerId);
    if (member) {
      if (this.keys.get(member.playerId) !== m.seatKey) return reject('badkey'); // nobody can take over a seat without its key
      this.links.get(member.playerId)?.close();
      member.connected = true;
    } else {
      if (this.started) return reject('started');
      if (this.members.length >= 4) return reject('full');
      member = { playerId: m.playerId, name: m.name, avatar: m.avatar, difficulty: m.difficulty, seat: this.members.length, connected: true, isHost: false };
      this.members.push(member);
      this.keys.set(m.playerId, randomKey());
    }
    this.links.set(member.playerId, link);
    this.linkOf.set(link, member.playerId);
    link.send({ t: 'WELCOME', seat: member.seat, seatKey: this.keys.get(member.playerId)!, members: this.members, started: this.started } satisfies ToClient);
    if (this.game) link.send({ t: 'STATE', seat: member.seat, view: this.viewFor(member.seat), events: [] } satisfies ToClient);
    this.broadcast({ t: 'ROSTER', members: this.members, started: this.started });
    this.opts.onChange([]);
  }

  private onClosed(link: Link): void {
    const id = this.linkOf.get(link);
    if (!id) return;
    if (this.links.get(id) !== link) return; // superseded by a newer link for the same player
    this.links.delete(id);
    const m = this.members.find((x) => x.playerId === id);
    if (m) {
      m.connected = false;
      this.broadcast({ t: 'ROSTER', members: this.members, started: this.started });
      if (this.game) this.afterChange([]); // views carry the online flags
      else this.opts.onChange([]);
    }
  }

  private removeMember(me: RoomMember): void {
    this.links.get(me.playerId)?.close();
    this.links.delete(me.playerId);
    if (!this.started) {
      this.members = this.members.filter((m) => m !== me).map((m, i) => ({ ...m, seat: m.isHost ? 0 : i }));
    } else if (this.game) {
      // the seat carries on as a bot so the table never stalls
      const g = structuredClone(this.game);
      const p = g.players[me.seat];
      const persona = PERSONAS[me.seat % PERSONAS.length];
      p.isBot = true;
      p.name = persona.name;
      p.avatar = persona.avatar;
      p.difficulty = 'real';
      g.ver++;
      this.game = g;
      this.members = this.members.filter((m) => m !== me);
    }
    this.broadcast({ t: 'ROSTER', members: this.members, started: this.started });
    this.afterChange([]);
  }
}

export { NetError };
