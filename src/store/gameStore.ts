import { create } from 'zustand';
import { setSoundEnabled, setVolume, sfx, unlockAudio } from '../audio/sfx';
import { STORAGE } from '../config';
import type { Cmd, Difficulty, Ev, GameState, TileBack } from '../engine/types';
import { adjustView, makeView, type View } from '../engine/view';
import { translate, type Key, type Lang } from '../i18n/dict';
import { ClientConn, type ConnStatus } from '../net/client';
import { HostServer, type HostSnapshot } from '../net/host';
import { isToken, makeToken, type RoomMember } from '../net/protocol';
import { PeerNet } from '../net/peerNet';
import { AVATAR_COUNT } from '../ui/assets';
import { clearEvents, emitEvents } from '../ui/fx/bus';
import { stopVoice } from '../voice/mesh';

export interface Prefs {
  pid: string;
  name: string;
  avatar: number;
  tileBack: TileBack;
  difficulty: Difficulty;
  lang: Lang;
  volume: number; // 0..100
}

export type Role = 'solo' | 'host' | 'client';
type Conn = ConnStatus | 'listening';

const rid = () => Math.random().toString(36).slice(2, 10);
const defaultLang = (): Lang => (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en');
const DEFAULT_PREFS: Prefs = { pid: '', name: '', avatar: 1, tileBack: 'sapphire', difficulty: 'easy', lang: 'en', volume: 80 };

function loadPrefs(): Prefs {
  let p: Prefs = { ...DEFAULT_PREFS, lang: defaultLang() };
  try {
    const raw = localStorage.getItem(STORAGE.prefs);
    if (raw) p = { ...p, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  if (!p.pid) p.pid = rid() + rid();
  return p;
}

interface HostSave { schema: 3; role: 'solo' | 'host'; snapshot: HostSnapshot }
interface ClientSave { schema: 3; token: string; seatKey?: string }

function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
function writeJson(key: string, v: unknown): void {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* quota/private mode */ }
}

interface Toast { id: number; msg: string; kind: 'error' | 'info' }

interface Store {
  prefs: Prefs;
  role: Role | null;
  token: string | null;
  mySeat: number;
  game: GameState | null; // solo/host: the authoritative state
  remote: { view: View; at: number } | null; // client: the last view from the host
  members: RoomMember[];
  started: boolean;
  conn: Conn;
  rev: number;
  clock: number;
  toast: Toast | null;
  joinError: Key | null;
  busy: boolean;
  selectionToken: number;
  soundOn: boolean;
  micMuted: boolean;
  speaking: Record<number, boolean>;
  voicePeers: { seat: number; peerId: string }[];
  setPrefs: (p: Partial<Prefs>) => void;
  startSolo: () => void;
  createRoom: () => Promise<void>;
  joinRoom: (token: string) => Promise<void>;
  startRoom: () => void;
  dispatch: (cmd: Cmd) => void;
  tick: () => void;
  leave: () => void;
  say: (key: Key, kind?: 'error' | 'info', vars?: Record<string, string | number>) => void;
  toggleSound: () => void;
  toggleMic: () => void;
  setSpeaking: (seat: number, on: boolean) => void;
  getView: () => View | null;
}

let server: HostServer | null = null;
let client: ClientConn | null = null;
let net: PeerNet | null = null;
let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const getNet = (): PeerNet | null => net;
export const getClient = (): ClientConn | null => client;
export const getServer = (): HostServer | null => server;

const NACK_KEY: Record<string, Key> = {
  STALE_DISCARD: 'tooLate',
  CLAIM_LOCKED: 'claimLocked',
  NOT_YOUR_TURN: 'notYourTurn',
  TOO_EARLY: 'claimLocked',
  DEALING: 'dealingWait',
  INVALID_CLAIM: 'invalidClaim',
};

export const useGame = create<Store>((set, get) => {
  const t = (key: Key, vars?: Record<string, string | number>) => translate(get().prefs.lang, key, vars);

  const say: Store['say'] = (key, kind = 'info', vars) => {
    const id = ++toastId;
    set({ toast: { id, msg: t(key, vars), kind } });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (get().toast?.id === id) set({ toast: null }); }, 3200);
  };

  /** sound + toasts for events; the bus then drives the animations */
  const react = (events: Ev[], view: View) => {
    const me = get().mySeat;
    for (const e of events) {
      switch (e.t) {
        case 'DEALT': sfx.dice(); break;
        case 'DISCARD': sfx.clack(); break;
        case 'DRAW': sfx.draw(); break;
        case 'FLOWER': sfx.flower(); break;
        case 'CLAIM': case 'KONG': sfx.claim(); break;
        case 'HU': sfx.win(); break;
        case 'DRAW_GAME': sfx.draw_game(); break;
        case 'CLAIM_LOST': if (e.seat === me) say('outranked', 'error'); break;
        case 'NACK':
          if (e.seat !== me) break;
          sfx.error();
          if (e.clearSelection) set((st) => ({ selectionToken: st.selectionToken + 1 }));
          say(NACK_KEY[e.reason] ?? 'notAllowed', 'error');
          break;
        default: break;
      }
    }
    emitEvents(events, view);
  };

  const persistHost = () => {
    const { role } = get();
    if (server && (role === 'solo' || role === 'host')) writeJson(STORAGE.host, { schema: 3, role, snapshot: server.snapshot() } satisfies HostSave);
  };

  const hostOpts = (token: string | null, netImpl: PeerNet | null) => ({
    net: netImpl,
    token,
    onChange: (events: Ev[]) => {
      if (!server) return;
      set((st) => ({ game: server!.game, members: [...server!.members], started: server!.started, rev: st.rev + 1 }));
      persistHost();
      if (server.game && events.length) react(events, server.viewFor(0));
    },
    onStatus: (s: 'listening' | 'retrying') => set({ conn: s === 'listening' ? 'listening' : 'reconnecting' }),
    onVoicePeers: (peers: { seat: number; peerId: string }[]) => set({ voicePeers: peers }),
  });

  const attachClient = (token: string, seatKey?: string) => {
    const { prefs } = get();
    client = new ClientConn({
      net: net!, token, seatKey,
      me: { playerId: prefs.pid, name: prefs.name.trim() || 'Player', avatar: prefs.avatar, difficulty: prefs.difficulty },
      onWelcome: (w) => {
        set({ mySeat: w.seat, members: w.members, started: w.started });
        writeJson(STORAGE.client, { schema: 3, token, seatKey: w.seatKey } satisfies ClientSave);
      },
      onRoster: (members, started) => set({ members, started }),
      onState: (view, events, seat) => {
        set({ remote: { view, at: Date.now() }, mySeat: seat, started: true });
        react(events, view);
      },
      onStatus: (conn) => set({ conn }),
      onReject: (reason) => set({ joinError: reason === 'started' ? 'joinStarted' : reason === 'full' ? 'joinFull' : 'joinFailed' }),
      onClosed: () => { say('hostLeft', 'error'); get().leave(); },
      onVoicePeers: (peers) => set({ voicePeers: peers }),
    });
    return client;
  };

  const reset = () => {
    stopVoice();
    server?.close(true);
    client?.leave();
    server = null; client = null; net = null;
    writeJson(STORAGE.host, null);
    writeJson(STORAGE.client, null);
    clearEvents();
    set({ role: null, token: null, game: null, remote: null, members: [], started: false, conn: 'ok', mySeat: 0, toast: null, speaking: {}, voicePeers: [], joinError: null, busy: false });
  };

  const initial: Partial<Store> = {};
  // restore after a refresh: the session survives until Leave Game
  const hs = readJson<HostSave>(STORAGE.host);
  const cs = readJson<ClientSave>(STORAGE.client);
  const prefs0 = loadPrefs();
  queueMicrotask(() => {
    if (hs && hs.schema === 3 && hs.snapshot) {
      net = hs.role === 'host' ? new PeerNet() : null;
      server = new HostServer(hostOpts(hs.snapshot.token, net), hs.snapshot);
      set({ role: hs.role, token: hs.snapshot.token, mySeat: 0, game: server.game, members: [...server.members], started: server.started, conn: hs.role === 'host' ? 'reconnecting' : 'ok' });
      if (hs.role === 'host') server.open(true).catch(() => set({ conn: 'lost' }));
    } else if (cs && cs.schema === 3) {
      net = new PeerNet();
      set({ role: 'client', token: cs.token, conn: 'reconnecting' });
      void attachClient(cs.token, cs.seatKey).resume();
    }
  });

  return {
    prefs: prefs0,
    role: null,
    token: null,
    mySeat: 0,
    game: null,
    remote: null,
    members: [],
    started: false,
    conn: 'ok',
    rev: 0,
    clock: Date.now(),
    toast: null,
    joinError: null,
    busy: false,
    selectionToken: 0,
    soundOn: true,
    micMuted: true, // voice starts muted until the player opts in (browsers need a tap for the mic anyway)
    speaking: {},
    voicePeers: [],
    ...initial,

    say,

    setPrefs: (p) => {
      const prefs = { ...get().prefs, ...p };
      set({ prefs });
      writeJson(STORAGE.prefs, prefs);
      if (p.volume !== undefined) setVolume(p.volume / 100);
    },

    startSolo: () => {
      unlockAudio();
      reset();
      const { prefs } = get();
      server = new HostServer(hostOpts(null, null));
      server.addHost({ playerId: prefs.pid, name: prefs.name.trim() || 'Player', avatar: prefs.avatar, difficulty: prefs.difficulty });
      set({ role: 'solo', mySeat: 0 });
      server.start();
    },

    createRoom: async () => {
      unlockAudio();
      reset();
      set({ busy: true, joinError: null });
      const { prefs } = get();
      net = new PeerNet();
      try {
        for (let i = 0; ; i++) {
          const token = makeToken();
          server = new HostServer(hostOpts(token, net));
          server.addHost({ playerId: prefs.pid, name: prefs.name.trim() || 'Player', avatar: prefs.avatar, difficulty: prefs.difficulty });
          try {
            await server.open(false);
            set({ role: 'host', token, mySeat: 0, members: [...server.members], started: false, conn: 'listening', busy: false });
            persistHost();
            return;
          } catch (e) {
            // a taken token is just bad luck: roll a new one
            if ((e as { code?: string }).code === 'unavailable-id' && i < 5) continue;
            throw e;
          }
        }
      } catch {
        server = null; net = null;
        set({ busy: false, joinError: 'createFailed' });
      }
    },

    joinRoom: async (token) => {
      unlockAudio();
      if (!isToken(token)) { set({ joinError: 'joinBadToken' }); return; }
      reset();
      set({ busy: true, joinError: null });
      net = new PeerNet();
      const c = attachClient(token);
      const ok = await c.join();
      if (ok) {
        set({ role: 'client', token, busy: false });
      } else {
        client = null; net = null;
        set((st) => ({ busy: false, joinError: st.joinError ?? 'joinFailed' }));
      }
    },

    startRoom: () => { if (get().role === 'host') server?.start(); },

    dispatch: (cmd) => {
      unlockAudio();
      const { role } = get();
      if (role === 'client') client?.command(cmd);
      else server?.command(0, cmd);
    },

    tick: () => {
      set({ clock: Date.now() });
      if (server && get().role !== 'client') server.step();
    },

    leave: () => reset(),

    toggleSound: () => {
      const soundOn = !get().soundOn;
      setSoundEnabled(soundOn);
      set({ soundOn });
    },
    toggleMic: () => set((st) => ({ micMuted: !st.micMuted })),
    setSpeaking: (seat, on) => set((st) => (st.speaking[seat] === on ? st : { speaking: { ...st.speaking, [seat]: on } })),

    getView: () => {
      const { role, game, remote, mySeat } = get();
      if (role === 'client') return remote ? adjustView(remote.view, Date.now() - remote.at) : null;
      return game && server ? server.viewFor(mySeat) : null;
    },
  };
});

export const startClock = (): void => {
  setInterval(() => useGame.getState().tick(), 100);
  // Tabs closing must not tell the host we left: the seat stays reserved for a refresh.
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => client?.detach());
};

void AVATAR_COUNT;
