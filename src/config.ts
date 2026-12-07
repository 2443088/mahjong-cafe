const fast = typeof location !== 'undefined' && /[?&]fast=1/.test(location.search);

/** Engine timings (ms) and rules constants. */
export const CFG = {
  MIN_CLAIM_MS: 3000, // 3 seconds minimum window before DRAW TILE / bot pickup after a discard
  DRAW_GRACE_MS: 400, // a claim landing inside this window cancels a pending draw
  CLAIM_LOCK_MS: 1500, // window to let higher-priority claims arrive
  DEAD_WALL: 14,
  DEAL_ANIM_MS: 4800, // nobody may act until the dice + dealing animation is over
  START_POINTS: 1000,
  ROUND_HANDS: 4, // dealer rotations that complete one East-wind round
};

/** Bot pacing. Minimum 3 s reaction time before drawing or claiming. Add ?fast=1 to the URL for QA. */
export const BOT_DELAY: [number, number] = fast ? [600, 1400] : [3000, 5500];

export const STORAGE = {
  host: 'mjcafe:host:v3',
  client: 'mjcafe:session:v3',
  prefs: 'mjcafe:prefs:v2',
};

export const NET = {
  PEER_PREFIX: 'mjcafe-v1-',
  STUN: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'],
  HEARTBEAT_MS: 4000,
};