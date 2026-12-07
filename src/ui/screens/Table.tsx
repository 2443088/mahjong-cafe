import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from '../../audio/sfx';
import { analyzeHand, canClaimDiscard, ownDeclaration, resolveSelectedClaim } from '../../engine/analysis';
import { countKinds, sortIds } from '../../engine/tiles';
import type { Ev, Meld } from '../../engine/types';
import { canDrawNow, type PublicPlayer, type View } from '../../engine/view';
import { ringPos } from '../../engine/wall';
import { canWin } from '../../engine/win';
import { useGame } from '../../store/gameStore';
import { ensureVoice, toggleVoiceMute } from '../../voice/mesh';
import { Dice } from '../components/Dice';
import { DiscardHistory } from '../components/DiscardHistory';
import { Hand } from '../components/Hand';
import { HelpModal, SettingsModal } from '../components/Modals';
import { MicIcon, SeatAvatar, SpeakerIcon } from '../components/Seat';
import { Tile } from '../components/Tile';
import { TopBar } from '../components/TopBar';
import { WallView } from '../components/WallView';
import { asset } from '../assets';
import { onEvents } from '../fx/bus';
import { flyTile } from '../fx/fly';
import { POS, TILE_BACK_COLOR, WIND } from '../theme';
import { useT, useView, type TFn } from '../useT';
import { ResultOverlay } from './Result';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ORDER_KEY = 'mjcafe:order:v3';

function loadOrder(handNo: number): number[] {
  try {
    const o = JSON.parse(localStorage.getItem(ORDER_KEY) ?? 'null') as { handNo: number; order: number[] } | null;
    return o && o.handNo === handNo ? o.order : [];
  } catch { return []; }
}

const centerRect = (el: Element, w: number, h: number): DOMRect => {
  const r = el.getBoundingClientRect();
  return new DOMRect(r.left + r.width / 2 - w / 2, r.top + r.height / 2 - h / 2, w, h);
};
const sizeOf = (sel: string, fb: [number, number]): [number, number] => {
  const e = document.querySelector(sel);
  if (!e) return fb;
  const r = e.getBoundingClientRect();
  return [r.width || fb[0], r.height || fb[1]];
};

interface DealAnim {
  front: number;
  back: number;
  shown: number[];
  rolling: boolean;
  diceVisible: boolean;
  started: boolean;
  dice: number[];
  breakPos: number;
}

function Melds({ melds }: { melds: Meld[] }) {
  return (
    <>
      {melds.map((m, i) => (
        <span className="meld" key={i}>
          {m.tiles.map((id, j) => <Tile key={id} id={id} back={m.kong === 'concealed' && (j === 0 || j === 3)} />)}
        </span>
      ))}
    </>
  );
}

/** One opponent's side of the table: standing 3D blocks of concealed tiles, with upright 3D melds & bonus tiles in front. */
function OppZone({ p, rel, shown, dealing }: { p: PublicPlayer; rel: number; shown: number; dealing: boolean }) {
  return (
    <div className={`opp-wrap opp-${POS[rel]}`} style={{ transform: `rotateZ(${(2 - rel) * 90}deg)` }}>
      <div className="opp-hand" style={{ ['--n' as string]: Math.max(1, p.concealed) }}>
        {Array.from({ length: p.concealed }, (_, i) => (
          <div key={i} className="wt3 wt-hand" style={i >= shown ? { visibility: 'hidden' } : undefined}>
            <span className="f f-front" />
            <span className="f f-back" />
            <span className="f f-top" />
            <span className="f f-side" />
          </div>
        ))}
      </div>
      {!dealing && (p.melds.length > 0 || p.flowers.length > 0) && (
        <div className={`opp-flat opp-flat-${POS[rel]}`}>
          <Melds melds={p.melds} />
          {p.flowers.length > 0 && <span className="meld">{p.flowers.map((id) => <Tile key={id} id={id} />)}</span>}
        </div>
      )}
    </div>
  );
}

function statusText(v: View, dealingNow: boolean, t: TFn): string {
  const name = (s: number) => v.players[s].name;
  if (v.phase === 'ROUND_END' || v.phase === 'MATCH_END') return '';
  if (dealingNow) return t('stDealing');
  if (v.phase === 'ROB_WINDOW') return v.rob && v.rob.seat !== v.mySeat ? t('stRob', { name: name(v.rob.seat) }) : t('stRobWait');
  if (v.lock) return t('stResolving', { list: v.lock.claims.map((x) => `${x.kind} · ${name(x.seat)}`).join(', ') });
  const cur = v.players[v.turn];
  if (!cur.online) return t('stWaitReconnect', { name: cur.name });
  const mine = v.turn === v.mySeat;
  if (v.phase === 'AWAIT_DISCARD') return mine ? t('stDiscard') : t('stOtherDiscard', { name: name(v.turn) });
  if (v.phase === 'AWAIT_DRAW') {
    if (mine) return v.drawMsLeft > 0 ? t('stClaimWindow', { s: Math.ceil(v.drawMsLeft / 1000) }) : t('stDraw');
    const ld = v.lastDiscard;
    return ld ? t('stDiscardedClaim', { from: name(ld.from), next: name(v.turn) }) : t('stOtherDraw', { name: name(v.turn) });
  }
  return '';
}

export function Table() {
  const t = useT();
  const v = useView();
  const prefs = useGame((s) => s.prefs);
  const token = useGame((s) => s.token);
  const selToken = useGame((s) => s.selectionToken);
  const soundOn = useGame((s) => s.soundOn);
  const micMuted = useGame((s) => s.micMuted);
  const speaking = useGame((s) => s.speaking);
  const conn = useGame((s) => s.conn);
  const toggleSound = useGame((s) => s.toggleSound);
  const dispatch = useGame((s) => s.dispatch);
  const say = useGame((s) => s.say);
  const leave = useGame((s) => s.leave);

  const [sel, setSel] = useState<number[]>([]);
  const [stagedDiscardId, setStagedDiscardId] = useState<number | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [merged, setMerged] = useState<number | null>(null);
  const [deal, setDeal] = useState<DealAnim | null>(null);
  const [modal, setModal] = useState<'help' | 'settings' | null>(null);
  const dealingRef = useRef(false);
  const lastHand = useRef(-1);
  const backColor = TILE_BACK_COLOR[prefs.tileBack];

  const easy = v?.difficulty === 'easy';
  const mySeat = v?.mySeat ?? 0;
  const relOf = useCallback((seat: number) => (seat - mySeat + 4) % 4, [mySeat]);

  /* ---------- hand order: Easy keeps it sorted, Real keeps the player's own arrangement ---------- */
  const mergedOk = v && merged !== null && merged === v.drawnId ? merged : null;
  const main = useMemo(() => {
    if (!v) return [] as number[];
    if (easy) return sortIds([...v.hand, ...(v.drawnId !== null ? [v.drawnId] : [])]);
    return [...v.hand, ...(mergedOk !== null ? [mergedOk] : [])];
  }, [v, easy, mergedOk]);
  const ids = useMemo(() => {
    if (easy) return main;
    const set = new Set(main);
    const keep = order.filter((id) => set.has(id));
    const have = new Set(keep);
    return [...keep, ...main.filter((id) => !have.has(id))];
  }, [order, main, easy]);

  useEffect(() => {
    if (!v || easy) return;
    if (merged !== null && mergedOk === null) setMerged(null);
    setOrder((prev) => {
      const set = new Set(main);
      if (lastHand.current !== v.handNo || prev.length === 0) {
        lastHand.current = v.handNo;
        const saved = loadOrder(v.handNo).filter((id) => set.has(id));
        const have = new Set(saved);
        return [...saved, ...main.filter((id) => !have.has(id))]; // dealt order = shuffled
      }
      const keep = prev.filter((id) => set.has(id));
      const have = new Set(keep);
      return [...keep, ...main.filter((id) => !have.has(id))];
    });
  }, [v?.ver, v?.handNo, merged]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (easy || !v) return;
    try { localStorage.setItem(ORDER_KEY, JSON.stringify({ handNo: v.handNo, order: ids })); } catch { /* optional */ }
  }, [ids, v?.handNo, easy]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setSel([]); setStagedDiscardId(null); }, [selToken]);
  useEffect(() => {
    const own = new Set([...ids, ...(v?.drawnId !== null && v?.drawnId !== undefined ? [v.drawnId] : [])]);
    setSel((s) => (s.some((id) => !own.has(id)) ? s.filter((id) => own.has(id)) : s));
  }, [ids, v?.drawnId]);

  /* Reset staged discard if the claim window closes or another tile is discarded */
  useEffect(() => {
    if (!v || v.phase !== 'AWAIT_DRAW' || !v.lastDiscard || v.lastDiscard.discardId !== stagedDiscardId || (v.stagingSeat !== null && v.stagingSeat !== mySeat)) {
      if (stagedDiscardId !== null) {
        setStagedDiscardId(null);
        setSel([]);
      }
    }
  }, [v, stagedDiscardId, mySeat]);

  /* ---------- deal + draw animations ---------- */
  const runDeal = useCallback((d: Extract<Ev, { t: 'DEALT' }>, view: View) => {
    dealingRef.current = true;
    const rel = (s: number) => (s - view.mySeat + 4) % 4;
    setDeal({ front: 0, back: 143, shown: [0, 0, 0, 0], rolling: true, diceVisible: true, started: false, dice: d.dice, breakPos: d.breakPos });
    (async () => {
      await wait(1300);
      setDeal((x) => x && { ...x, rolling: false });
      await wait(900);
      setDeal((x) => x && { ...x, started: true });
      const plan: { seat: number; n: number }[] = [];
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) plan.push({ seat: (d.dealer + i) % 4, n: 4 });
      for (let i = 0; i < 4; i++) plan.push({ seat: (d.dealer + i) % 4, n: 1 });
      plan.push({ seat: d.dealer, n: 1 });
      let idx = 0;
      const flights: Promise<void>[] = [];
      for (const step of plan) {
        const r = rel(step.seat);
        const src = document.querySelector(`[data-p="${ringPos(idx, d.breakPos)}"]`);
        const dst = r === 0 ? document.querySelector('.hand') : document.querySelector(`.opp-${POS[r]} .opp-hand`);
        if (src && dst) {
          const [w, h] = r === 0 ? sizeOf('.hand .tile', [44, 60]) : [22, 30];
          flights.push(flyTile({ from: src.getBoundingClientRect(), to: centerRect(dst, w, h), color: backColor, duration: 480, stack: step.n }));
        }
        idx += step.n;
        sfx.draw();
        const n = step.n;
        setDeal((x) => x && { ...x, front: x.front + n, shown: x.shown.map((c, s) => (s === step.seat ? c + n : c)) });
        await wait(100);
      }
      await Promise.all(flights);
      setDeal((x) => x && { ...x, front: view.front, back: view.back, shown: view.players.map((p) => p.concealed) });
      await wait(300);
      setDeal((x) => x && { ...x, diceVisible: false });
      await wait(400);
      setDeal(null);
      dealingRef.current = false;
    })();
  }, [backColor]);

  const launchDraw = useCallback((e: Extract<Ev, { t: 'DRAW' }>, view: View) => {
    const r = (e.seat - view.mySeat + 4) % 4;
    requestAnimationFrame(() => {
      const src = document.querySelector(`[data-p="${ringPos(e.idx, view.breakPos)}"]`);
      let dst: Element | undefined;
      if (r === 0) dst = (view.drawnId !== null ? document.querySelector(`.hand [data-tid="${view.drawnId}"]`) : null) ?? document.querySelector('.hand .tile.drawn') ?? undefined;
      else { const all = document.querySelectorAll(`.opp-${POS[r]} .opp-hand .wt`); dst = all[all.length - 1]; }
      if (!src || !dst) return;
      const rect = dst.getBoundingClientRect();
      const el = dst as HTMLElement;
      el.style.visibility = 'hidden';
      flyTile({ from: src.getBoundingClientRect(), to: rect, color: backColor, duration: 520 }).then(() => { el.style.visibility = ''; });
    });
  }, [backColor]);

  useEffect(() => onEvents((evs, view) => {
    const dealt = evs.find((e) => e.t === 'DEALT');
    if (dealt && dealt.t === 'DEALT') { runDeal(dealt, view); return; }
    if (dealingRef.current) return;
    for (const e of evs) if (e.t === 'DRAW') launchDraw(e, view);
  }), [runDeal, launchDraw]);

  if (!v) return <div className="room table-screen"><img className="room-bg" src={asset('cafe-bg.webp')} alt="" /><div className="center-msg">{t('reconnecting')}</div></div>;

  const me = v.players[mySeat];
  const over = v.phase === 'ROUND_END' || v.phase === 'MATCH_END';
  const dealingNow = deal !== null || v.actionsMsLeft > 0;
  const myDrawTurn = v.phase === 'AWAIT_DRAW' && v.turn === mySeat;
  const myDiscardTurn = v.phase === 'AWAIT_DISCARD' && v.turn === mySeat;
  const claimWindow = v.phase === 'AWAIT_DRAW' && !!v.lastDiscard && v.lastDiscard.from !== mySeat;

  // Include unmerged drawnId when checking if the player's full 14-tile hand is already winning
  const fullHandIds = !easy && v.drawnId !== null && !ids.includes(v.drawnId) ? [...ids, v.drawnId] : ids;
  const combos = easy ? analyzeHand(ids, me.melds.length) : null;
  const canHuSelf = myDiscardTurn && !over && !dealingNow && canWin(countKinds(fullHandIds), me.melds.length) !== null;

  const last = v.discards[v.discards.length - 1];
  const isStaged = !easy && claimWindow && !!v.lastDiscard && stagedDiscardId === v.lastDiscard.discardId;
  const showCenter = !!last && !last.claimed && !deal && !isStaged;
  const claimable = showCenter && claimWindow && v.lastDiscard?.id === last.id;

  /* ---------- Validate & submit staged claim when player confirms ---------- */
  const submitStagedClaim = () => {
    if (!claimWindow || !v.lastDiscard) return;
    const pick = resolveSelectedClaim(ids, me.melds.length, v.lastDiscard.id, mySeat, v.lastDiscard.from, sel);
    if (!pick) {
      say('invalidClaim', 'error');
      sfx.error();
      dispatch({ type: 'STAGE_CLAIM', seat: mySeat, discardId: v.lastDiscard.discardId, active: false });
      setStagedDiscardId(null);
      setSel([]);
      return;
    }
    dispatch({ type: 'CLAIM', seat: mySeat, kind: pick.kind, discardId: v.lastDiscard.discardId, tileIds: pick.tileIds });
    setStagedDiscardId(null);
    setSel([]);
  };

  /* ---------- the single bottom-right button: DRAW TILE -> HU / DISCARD TILE ---------- */
  let action: { key: 'drawTile' | 'discardTile' | 'hu'; enabled: boolean; onClick: () => void } | null = null;
  if (!over && !dealingNow) {
    if (isStaged) {
      action = { key: 'drawTile', enabled: true, onClick: submitStagedClaim };
    } else if (myDrawTurn && !v.lock) {
      action = v.drawPending
        ? { key: 'discardTile', enabled: false, onClick: () => {} }
        : { key: 'drawTile', enabled: canDrawNow(v), onClick: () => dispatch({ type: 'DRAW', seat: mySeat }) };
    } else if (canHuSelf && sel.length === 0) {
      action = { key: 'hu', enabled: true, onClick: () => dispatch({ type: 'HU_SELF', seat: mySeat }) };
    } else if (myDiscardTurn) {
      action = { key: 'discardTile', enabled: sel.length === 1, onClick: () => sel.length === 1 && dispatch({ type: 'DISCARD', seat: mySeat, tileId: sel[0] }) };
    }
  }

  /* ---------- Tile selection in hand:
     - Normal mode: strict 1-tile selection & 2nd-click discard
     - Staged claim mode (Real Mode): allow lifting multiple matching tiles (up to 3) to pair with the staged discard ---------- */
  const handleTileTap = (id: number) => {
    if (over || dealingNow) return;

    // Clicking the staged discard tile in the drawn slot confirms & checks the lifted tiles
    if (isStaged && v.lastDiscard && id === v.lastDiscard.id) {
      submitStagedClaim();
      return;
    }

    // While staging a claim in Real Mode, allow toggling multiple tiles in hand (up to 3 for Kong)
    if (isStaged) {
      setSel((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 3) return [...prev.slice(1), id];
        return [...prev, id];
      });
      return;
    }

    // Standard strict 1-tile selection
    if (sel.length === 1 && sel[0] === id) {
      if (myDiscardTurn) {
        dispatch({ type: 'DISCARD', seat: mySeat, tileId: id });
        setSel([]);
      } else {
        setSel([]);
      }
      return;
    }
    setSel([id]);
  };

  /* ---------- Real Mode: Step 1 click centre discard to pull it into hand; Step 2 click centre/tile to verify ---------- */
  const onCenter = () => {
    if (easy || over || dealingNow) return;
    if (isStaged) {
      submitStagedClaim();
      return;
    }
    const hand = fullHandIds;
    if (claimWindow && v.lastDiscard) {
      if (!canClaimDiscard(hand, me.melds.length, v.lastDiscard.id, mySeat, v.lastDiscard.from)) {
        say('invalidClaim', 'error');
        sfx.error();
        setSel([]);
        return;
      }
      // Pull the discarded tile into the player's hand & lock the engine timer so bots don't steal/draw
      sfx.draw();
      setSel([]);
      setStagedDiscardId(v.lastDiscard.discardId);
      dispatch({ type: 'STAGE_CLAIM', seat: mySeat, discardId: v.lastDiscard.discardId, active: true });
    } else if (myDiscardTurn) {
      const d = ownDeclaration(hand, me.melds, sel);
      if (!d) { say('invalidClaim', 'error'); sfx.error(); setSel([]); return; }
      dispatch({ ...d, seat: mySeat } as never);
    } else if (showCenter) {
      say('tooLate', 'error');
    }
  };

  const mergeDrawn = (id: number, index: number) => {
    if (isStaged) return;
    setOrder((o) => { const a = o.filter((x) => x !== id); a.splice(index, 0, id); return a; });
    setMerged(id);
  };

  const wallFront = deal ? deal.front : v.front;
  const wallBack = deal ? deal.back : v.back;
  const shownMine = deal ? deal.shown[mySeat] : 999;
  const drawnShown = isStaged && v.lastDiscard
    ? v.lastDiscard.id
    : (!easy && v.drawnId !== null && !ids.includes(v.drawnId) ? v.drawnId : null);
  const drawFill = v.drawMsLeft > 0 ? (1 - v.drawMsLeft / 1500) * 100 : 100;
  const dealerHere = (seat: number) => v.dealer === seat;

  return (
    <div className="room table-screen" style={{ ['--tile-back' as string]: backColor }}>
      <img className="room-bg" src={asset('cafe-bg.webp')} alt="" draggable={false} />
      <div className="room-shade" />

      <TopBar
        startedAt={v.startedAt}
        token={token}
        handNo={v.handNo}
        onHelp={() => setModal('help')}
        onSettings={() => setModal('settings')}
        onLeave={() => { if (window.confirm(t('confirmLeave'))) leave(); }}
      />
      <DiscardHistory discards={v.discards} />
      <div className="status" role="status">{statusText(v, dealingNow, t)}</div>

      <div className="stage">
        <div className="plane">
          <div className="felt" />
          <div className={`plate ${canHuSelf ? 'can-hu' : ''}`}>
            {deal?.diceVisible ? <Dice values={deal.dice} rolling={deal.rolling} /> : <b className="wind">{WIND[v.dealer]}</b>}
          </div>
          <WallView front={wallFront} back={wallBack} breakPos={v.breakPos} mySeat={mySeat} mark={deal && !deal.started ? deal.breakPos : null} />
          {[1, 2, 3].map((r) => {
            const seat = (mySeat + r) % 4;
            return <OppZone key={seat} p={v.players[seat]} rel={r} shown={deal ? deal.shown[seat] : 999} dealing={deal !== null} />;
          })}
          {showCenter && last && (
            <div key={last.id} className={`center-slot from-${relOf(last.from)}`}>
              <div
                className={`center-tile ${claimable ? 'live' : ''} ${!easy && !over ? 'clickable' : ''}`}
                onClick={onCenter}
                role={!easy ? 'button' : undefined}
                tabIndex={!easy ? 0 : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onCenter(); }}
                aria-label={t('claimByReal')}
              >
                <Tile id={last.id} gold={claimable} />
              </div>
            </div>
          )}
          {!easy && !showCenter && !over && <button className="plate-hit" onClick={onCenter} aria-label={t('claimByReal')} />}
        </div>
      </div>
      <div className="table-front" />

      {[1, 2, 3].map((r) => {
        const seat = (mySeat + r) % 4;
        return <SeatAvatar key={seat} p={v.players[seat]} pos={POS[r] as 'top' | 'left' | 'right'} turn={v.turn === seat && !over && !dealingNow} dealer={dealerHere(seat)} speaking={!!speaking[seat]} />;
      })}

      <div className="voice-btns">
        <div className="vbtn-wrap">
          <button className={`vbtn ${micMuted ? 'off' : ''}`} onClick={() => { if (micMuted) void ensureVoice(); else toggleVoiceMute(); }} aria-pressed={!micMuted} aria-label={micMuted ? t('unmuteMic') : t('muteMic')}>
            <MicIcon off={micMuted} />
          </button>
          <small>{micMuted ? t('micOff') : t('micOn')}</small>
        </div>
        <div className="vbtn-wrap">
          <button className={`vbtn ${soundOn ? '' : 'off'}`} onClick={toggleSound} aria-pressed={soundOn} aria-label={soundOn ? t('soundOff') : t('soundOn')}>
            <SpeakerIcon off={!soundOn} />
          </button>
          <small>{soundOn ? t('soundOn') : t('soundOff')}</small>
        </div>
      </div>

      {action && (
        <button key={action.key} className={`main-action ${action.key}`} disabled={!action.enabled} onClick={action.onClick}>
          {action.key === 'drawTile' && <span className="fill" style={{ width: `${drawFill}%` }} />}
          <span className="label">{t(action.key)}</span>
        </button>
      )}

      <div className={`hand-zone ${canHuSelf ? 'can-hu' : ''}`}>
        <Hand
          ids={ids}
          drawnId={drawnShown}
          sel={isStaged && v.lastDiscard ? [...sel, v.lastDiscard.id] : sel}
          combos={combos}
          draggable={!easy && !isStaged}
          shown={shownMine}
          onTileTap={handleTileTap}
          onReorder={setOrder}
          onMergeDrawn={mergeDrawn}
        />
        {(me.flowers.length > 0 || me.melds.length > 0) && (
          <div className="me-open">
            <Melds melds={me.melds} />
            {me.flowers.length > 0 && <span className="meld flowers">{me.flowers.map((id) => <Tile key={id} id={id} />)}</span>}
          </div>
        )}
      </div>

      {(conn === 'reconnecting' || conn === 'lost') && <div className="banner">{conn === 'lost' ? t('connectionLost') : t('reconnecting')}</div>}

      <div className="rotate-overlay"><b>↻</b><span>Landscape</span></div>
      <ResultOverlay view={v} />
      {modal === 'help' && <HelpModal onClose={() => setModal(null)} />}
      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
    </div>
  );
}