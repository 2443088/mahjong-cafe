import type { MediaConnection } from 'peerjs';
import { NET } from '../config';
import { getClient, getNet, getServer, useGame } from '../store/gameStore';

/**
 * Room voice chat: a full mesh of audio-only PeerJS calls (3 per player in a 4-human room).
 * The lower seat always places the call, so two players never call each other at once.
 * Everything is best-effort: if the mic is denied or a call fails, the game itself is unaffected.
 */
let local: MediaStream | null = null;
let started = false;
const calls = new Map<string, MediaConnection>(); // by remote peer id
const audios = new Map<string, HTMLAudioElement>();
let ctx: AudioContext | null = null;

function silentStream(): MediaStream {
  ctx = ctx ?? new AudioContext();
  return ctx.createMediaStreamDestination().stream;
}

function seatOfPeer(peerId: string): number | null {
  return useGame.getState().voicePeers.find((p) => p.peerId === peerId)?.seat ?? null;
}

function watchLevel(stream: MediaStream, peerId: string): void {
  try {
    ctx = ctx ?? new AudioContext();
    void ctx.resume();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const id = setInterval(() => {
      if (!calls.has(peerId)) { clearInterval(id); return; }
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const b of buf) sum += (b - 128) * (b - 128);
      const rms = Math.sqrt(sum / buf.length);
      const seat = seatOfPeer(peerId);
      if (seat !== null) useGame.getState().setSpeaking(seat, rms > 6);
    }, 140);
  } catch { /* analysis is optional */ }
}

function attach(call: MediaConnection): void {
  calls.set(call.peer, call);
  call.on('stream', (remote) => {
    let el = audios.get(call.peer);
    if (!el) {
      el = document.createElement('audio');
      el.autoplay = true;
      el.setAttribute('playsinline', '');
      el.style.display = 'none';
      document.body.appendChild(el);
      audios.set(call.peer, el);
    }
    el.srcObject = remote;
    el.muted = !useGame.getState().soundOn;
    void el.play().catch(() => { /* needs a tap first; the next tap on the mic button retries */ });
    watchLevel(remote, call.peer);
  });
  const drop = () => {
    calls.delete(call.peer);
    audios.get(call.peer)?.remove();
    audios.delete(call.peer);
    const seat = seatOfPeer(call.peer);
    if (seat !== null) useGame.getState().setSpeaking(seat, false);
  };
  call.on('close', drop);
  call.on('error', drop);
}

function myPeerId(): string | null {
  return getNet()?.peer?.id ?? null;
}

/** Place calls to every higher seat we are not connected to yet. */
export function syncCalls(): void {
  const net = getNet();
  const { voicePeers, mySeat } = useGame.getState();
  if (!net?.peer || !local) return;
  for (const p of voicePeers) {
    if (p.seat <= mySeat || p.peerId === myPeerId() || calls.has(p.peerId)) continue;
    attach(net.peer.call(p.peerId, local));
  }
}

/** Turn voice on (needs a user gesture for the mic). Safe to call again after a refresh. */
export async function ensureVoice(): Promise<void> {
  const st = useGame.getState();
  // created inside the tap so the browser lets it run (a suspended context reads silence)
  ctx = ctx ?? new AudioContext();
  void ctx.resume();
  if (st.role === 'solo' || !getNet()?.peer) { st.say('voiceNeedsMic', 'info'); return; }
  try {
    if (!local) {
      local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    }
  } catch {
    local = silentStream(); // listen-only: we can still hear everyone and be called
    st.say('voiceNeedsMic', 'error');
  }
  const net = getNet()!;
  if (!started) {
    started = true;
    net.peer!.on('call', (call) => { call.answer(local!); attach(call); });
    useGame.subscribe((s, prev) => {
      if (s.voicePeers !== prev.voicePeers) syncCalls();
      if (s.soundOn !== prev.soundOn) audios.forEach((a) => { a.muted = !s.soundOn; });
    });
  }
  local.getAudioTracks().forEach((t) => { t.enabled = true; });
  useGame.setState({ micMuted: false });
  const id = myPeerId()!;
  if (st.role === 'host') getServer()?.setVoicePeer(0, id);
  else getClient()?.announceVoice(id);
  syncCalls();
}

export function toggleVoiceMute(): void {
  const muted = !useGame.getState().micMuted;
  local?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
  useGame.setState({ micMuted: muted });
}

/** Tear everything down (Leave Game). */
export function stopVoice(): void {
  calls.forEach((c) => c.close());
  calls.clear();
  audios.forEach((a) => a.remove());
  audios.clear();
  local?.getTracks().forEach((t) => t.stop());
  local = null;
  started = false;
}

void NET;
