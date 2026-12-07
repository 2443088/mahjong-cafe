import { describe, expect, it } from 'vitest';
import { CFG } from '../config';
import { mulberry32 } from '../engine/rng';
import type { Ev } from '../engine/types';
import type { View } from '../engine/view';
import { ClientConn, type ConnStatus } from '../net/client';
import { HostServer } from '../net/host';
import { isToken, makeToken, type RoomMember } from '../net/protocol';
import { MemNet } from '../net/transport';

const wait = (ms = 20) => new Promise<void>((r) => setTimeout(r, ms));

interface TestClient { conn: ClientConn; view: View | null; events: Ev[]; seat: number; members: RoomMember[]; status: ConnStatus; rejected: string | null }

function client(net: MemNet, token: string, name: string, key?: string, id = `p_${name}`): TestClient {
  const c: TestClient = { conn: null as never, view: null, events: [], seat: -1, members: [], status: 'connecting', rejected: null };
  c.conn = new ClientConn({
    net, token, seatKey: key,
    me: { playerId: id, name, avatar: 2, difficulty: 'real' },
    onWelcome: (w) => { c.seat = w.seat; c.members = w.members; },
    onRoster: (m) => { c.members = m; },
    onState: (v, e) => { c.view = v; c.events.push(...e); },
    onStatus: (s) => { c.status = s; },
    onReject: (r) => { c.rejected = r; },
  });
  return c;
}

async function room() {
  const net = new MemNet();
  const token = makeToken(mulberry32(4));
  const host = new HostServer({ net, token, rng: mulberry32(9), onChange: () => {} });
  host.addHost({ playerId: 'p_host', name: 'Host', avatar: 1, difficulty: 'real' });
  await host.open();
  return { net, token, host };
}

describe('room token', () => {
  it('is always six digits and does not start with zero', () => {
    for (let i = 0; i < 500; i++) expect(isToken(makeToken())).toBe(true);
    expect(isToken('012345')).toBe(false);
    expect(isToken('12345')).toBe(false);
    expect(isToken('abcdef')).toBe(false);
  });
});

describe('host + clients over the in-memory network', () => {
  it('seats joiners, fills the rest with bots, and starts the match', async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    const b = client(net, token, 'Bo');
    expect(await a.conn.join()).toBe(true);
    expect(await b.conn.join()).toBe(true);
    await wait();
    expect(a.seat).toBe(1);
    expect(b.seat).toBe(2);
    expect(a.members.map((m) => m.name)).toEqual(['Host', 'Ann', 'Bo']);
    host.start();
    await wait();
    expect(host.game!.players.map((p) => p.isBot)).toEqual([false, false, false, true]);
    expect(a.view?.mySeat).toBe(1);
    expect(b.view?.mySeat).toBe(2);
  });

  it("never sends another player's tiles or the wall to a client", async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    await a.conn.join();
    host.start();
    host.command(0, { type: 'PAHAM', seat: 0 });
    host.command(1, { type: 'PAHAM', seat: 1 });
    await wait();
    const g = host.game!;
    expect(g.phase).toBe('AWAIT_DISCARD');
    const json = JSON.stringify(a.view);
    expect(a.view!.hand.slice().sort()).toEqual(g.players[1].hand.slice().sort());
    expect(json).not.toContain('"wall"');
    // collect every field of the payload that can carry a tile id; opponents' concealed tiles must not be among them
    const v = a.view!;
    const visible = new Set<number>([...v.hand, ...(v.drawnId !== null ? [v.drawnId] : []), ...v.discards.map((d) => d.id)]);
    if (v.lastDiscard) visible.add(v.lastDiscard.id);
    for (const p of v.players) { p.flowers.forEach((id) => visible.add(id)); p.melds.forEach((m) => m.tiles.forEach((id) => visible.add(id))); }
    expect(v.result).toBeNull();
    for (const o of [0, 2, 3]) {
      for (const id of g.players[o].hand) expect(visible.has(id), `tile ${id} of seat ${o} leaked`).toBe(false);
    }
    expect(a.view!.players[0].concealed).toBe(g.players[0].hand.length);
  });

  it('decides the seat on the host: a spoofed seat number cannot act for someone else', async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    await a.conn.join();
    host.start();
    host.command(0, { type: 'PAHAM', seat: 0 });
    host.command(1, { type: 'PAHAM', seat: 1 });
    await wait();
    const dealer = host.game!;
    a.events.length = 0;
    a.conn.command({ type: 'DISCARD', seat: 0, tileId: dealer.players[0].hand[0] }); // claims to be the dealer
    await wait();
    expect(host.game!.discards).toHaveLength(0);
    expect(a.events.some((e) => e.t === 'NACK' && e.seat === 1)).toBe(true);
  });

  it('rejects a wrong token, late joiners, and seat hijacking; allows a keyed reconnect', async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    await a.conn.join();
    const bad = client(net, '999999', 'X');
    expect(await bad.conn.join()).toBe(false);
    host.start();
    await wait();
    const late = client(net, token, 'Late');
    await late.conn.join();
    expect(late.rejected).toBe('started');
    const key = a.conn.key!;
    a.conn.detach();
    await wait();
    expect(host.members.find((m) => m.name === 'Ann')!.connected).toBe(false);
    const thief = client(net, token, 'Ann2', 'wrongkey', 'p_Ann');
    await thief.conn.join();
    expect(thief.rejected).toBe('badkey');
    const back = client(net, token, 'Ann', key, 'p_Ann');
    expect(await back.conn.join()).toBe(true);
    await wait();
    expect(back.seat).toBe(1);
    expect(back.view?.mySeat).toBe(1);
    expect(host.members.find((m) => m.name === 'Ann')!.connected).toBe(true);
  });

  it('a client that leaves mid-game is replaced by a bot', async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    await a.conn.join();
    host.start();
    await wait();
    a.conn.leave();
    await wait(120);
    expect(host.game!.players[1].isBot).toBe(true);
    expect(host.members.map((m) => m.name)).toEqual(['Host']);
  });
});

describe('refresh recovery', () => {
  it('a host refresh restores the exact state and clients reconnect on their own', async () => {
    const { net, token, host } = await room();
    const a = client(net, token, 'Ann');
    await a.conn.join();
    host.start();
    host.command(0, { type: 'PAHAM', seat: 0 });
    host.command(1, { type: 'PAHAM', seat: 1 });
    await wait();
    const snap = JSON.parse(JSON.stringify(host.snapshot()));
    const verBefore = host.game!.ver;
    host.close(false); // the tab dies: no goodbye
    await wait(50);
    const fresh = new HostServer({ net, rng: mulberry32(3), onChange: () => {} }, snap);
    await fresh.open(true);
    expect(fresh.game!.ver).toBe(verBefore);
    // the client notices the dropped link and redials by itself (backoff starts at 1 s)
    const t0 = Date.now();
    while (!fresh.members.find((m) => m.name === 'Ann')?.connected && Date.now() - t0 < 6000) await wait(100);
    expect(fresh.members.find((m) => m.name === 'Ann')!.connected).toBe(true);
    await wait(100);
    expect(a.view?.ver).toBe(verBefore);
    a.conn.detach();
  }, 15000);

  it('retries with backoff while the signaling server still holds the old peer id', async () => {
    const net = new MemNet();
    const squatter = await net.listen('mjcafe-v1-123456', () => {});
    const host = new HostServer({ net, token: '123456', onChange: () => {} });
    let opened = false;
    const p = host.open(true).then(() => { opened = true; });
    await wait(300);
    expect(opened).toBe(false);
    squatter.close();
    await p;
    expect(opened).toBe(true);
    // creating (not restoring) must fail fast so a fresh token can be generated
    const other = new HostServer({ net, token: '123456', onChange: () => {} });
    await expect(other.open(false)).rejects.toMatchObject({ code: 'unavailable-id' });
  }, 10000);
});

void CFG;
