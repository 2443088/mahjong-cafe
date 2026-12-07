/** A message pipe to one remote peer. The game never talks to PeerJS directly, only to this. */
export interface Link {
  readonly peerId: string;
  send(msg: unknown): void;
  onMessage(cb: (m: any) => void): void; // eslint-disable-line @typescript-eslint/no-explicit-any
  onClose(cb: () => void): void;
  close(): void;
}

export interface Listener {
  close(): void;
}

export class NetError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}

export interface Net {
  /** Claim a peer id and accept incoming links. Rejects with code 'unavailable-id' if somebody holds it. */
  listen(id: string, onLink: (l: Link) => void): Promise<Listener>;
  /** Open a link to a listening peer. Rejects with 'peer-unavailable' or 'timeout'. */
  dial(id: string, timeoutMs?: number): Promise<Link>;
}

/** In-process network used by the tests (no sockets, no timers). */
export class MemNet implements Net {
  private hosts = new Map<string, (l: Link) => void>();
  blocked = false; // simulate a dead signaling server

  async listen(id: string, onLink: (l: Link) => void): Promise<Listener> {
    if (this.blocked) throw new NetError('network');
    if (this.hosts.has(id)) throw new NetError('unavailable-id');
    this.hosts.set(id, onLink);
    return { close: () => { this.hosts.delete(id); } };
  }

  async dial(id: string): Promise<Link> {
    const accept = this.hosts.get(id);
    if (!accept || this.blocked) throw new NetError('peer-unavailable');
    const a = new MemLink(`c-${Math.random().toString(36).slice(2, 8)}`);
    const b = new MemLink(a.peerId + '-h');
    a.other = b; b.other = a;
    queueMicrotask(() => accept(b));
    return a;
  }
}

class MemLink implements Link {
  other!: MemLink;
  private msg: ((m: unknown) => void)[] = [];
  private close_: (() => void)[] = [];
  closed = false;
  constructor(public peerId: string) {}
  send(m: unknown): void {
    if (this.closed) return;
    const copy = JSON.parse(JSON.stringify(m));
    queueMicrotask(() => this.other.msg.forEach((f) => f(copy)));
  }
  onMessage(cb: (m: any) => void): void { this.msg.push(cb); } // eslint-disable-line @typescript-eslint/no-explicit-any
  onClose(cb: () => void): void { this.close_.push(cb); }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.close_.forEach((f) => f());
    if (!this.other.closed) queueMicrotask(() => this.other.close());
  }
}
