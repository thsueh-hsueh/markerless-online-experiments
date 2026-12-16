/* =============================================================================
 *  dyadic-elbow-tilt-proprioception-v1.js
 *  Two-person dynamic proprioception task, elbow-tilt posture.
 * =============================================================================
 *
 *  THE TASK
 *    FEELER (the person measured) rests both elbows on the table with the
 *    forearms tilted toward the screen. MOVER (a helper) holds the middle of the
 *    Feeler's RIGHT forearm and tilts it forward and back so that the Feeler's
 *    right hand follows a target on the screen (smoothed, bounded random walk).
 *    The Feeler cannot see and copies the movement with the LEFT forearm.
 *    The measured right hand, not the target, is the proprioceptive stimulus.
 *
 *  WHY THIS POSTURE
 *    Only the elbows touch the table (no sliding friction), the arm weight
 *    rests on the elbow, and both hands move the same way (no mirror rule).
 *    The camera cannot see depth, but a forearm tilting forward also lowers
 *    the hand, and that shows clearly as vertical movement in the image
 *    once the forearm is tilted more than about 30 degrees from upright. Close
 *    to upright the hand moves straight toward the camera and the image
 *    barely changes, so the task keeps the forearm tilted.
 *
 *  SESSION FLOW (buildTrials)
 *    setup          live camera; seat distance and screen tilt until both
 *                   hands are in view at the right size and height
 *    calibration    Feeler tilts both forearms forward/back: comfortable range
 *    grip_check     Mover grips; all hands must stay visible
 *    mover_practice Mover learns to follow the target (Feeler eyes closed)
 *    practice       Feeler blindfolded, full task
 *    formal_*       the data
 *    Each step is introduced by an animated page with very little text.
 *
 *  COORDINATES
 *    Raw camera x is NOT mirrored: the Feeler's right hand is on the image's
 *    left. Task coordinate u: 0 = middle of that hand's calibrated vertical
 *    range, +1 = its most forward (lowest in the image), -1 = most upright.
 *    Both hands should have the same u.
 *
 *  SAVED PER FRAME (frame.d), besides the framework's lm/lm2/wl/wl2/h
 *    rX rY lX lY mX mY   palm centres: Feeler right, Feeler left, Mover
 *    rW lW               palm width (index to little-finger knuckle) as a
 *                        fraction of image width: grows as the hand nears
 *                        the camera, a second cue for offline analysis
 *    uR uL uT            task coordinates and the target (live estimate)
 *    iR iL iM            index in MediaPipe's detection order (-1 = none)
 *    n, c                hands detected; palm x,y of every detection
 * ===========================================================================*/


/* -----------------------------------------------------------------------------
 * SETTINGS
 * ---------------------------------------------------------------------------*/
const FORMAL_TRIAL_COUNT = 8;
const FORMAL_DURATION_SEC = 30;
const PRACTICE_DURATION_SEC = 20;
const MOVER_PRACTICE_COUNT = 2;
const MOVER_PRACTICE_DURATION_SEC = 20;
const CALIBRATION_DURATION_SEC = 10;
const GRIP_CHECK_DURATION_SEC = 5;

const TARGET_HOLD_START_MS = 1000;
const ANALYSIS_SKIP_START_MS = 3000;

/* Target speed: "slow" (the V18 setting), "medium" or "fast".
 * Averaged over 30-s walks: velocity power 90% below 0.36 / 0.62 / 0.91 Hz,
 * 13 / 22 / 34 direction changes per 30 s. (The robot study's unsmoothed walk
 * reaches about 7 Hz, too fast for a human Mover.) */
const SPEED = "fast";
const SPEED_PRESETS = {
  slow:   { stepSd: 0.05, maxStep: 0.09, smoothSigmaMs: 550 },
  medium: { stepSd: 0.07, maxStep: 0.14, smoothSigmaMs: 300 },
  fast:   { stepSd: 0.08, maxStep: 0.16, smoothSigmaMs: 200 },
};
/* Random walk (V18 algorithm). Units: fraction of the calibrated half-range. */
const TRAJECTORY = { bound: 0.70, knotMs: 77, sampleHz: 60, ...SPEED_PRESETS[SPEED], speed: SPEED };
const MOVER_PRACTICE_SEEDS = [7101, 7102, 7103, 7104];
const PRACTICE_SEED = 7201;
const FORMAL_SEEDS = [7301, 7302, 7303, 7304, 7305, 7306, 7307, 7308, 7309, 7310, 7311, 7312];

/* Setup check: what "in view" means (fractions of the camera image) */
const SETUP = {
  palmWidthMin: 0.10,   // smaller: too far from the camera
  palmWidthMax: 0.30,   // larger: too close
  palmYMin: 0.28,       // higher in the image: tilt the screen up / lower the hands
  palmYMax: 0.72,
  holdMs: 2000,         // all checks must hold this long
  skipAfterSec: 45,     // then a "Continue anyway" button appears
};

/* Mover display */
const PREVIEW_MS = 900;
const ON_TARGET_TOLERANCE = 0.20;   // roughly following is enough: the measured right hand is the stimulus
const SAFE_Y = { min: 0.12, max: 0.88 }; // palm centre farther out than this is about to leave the camera image

/* Quality control */
const CAL_MIN_DETECTION = 0.80;
const CAL_MIN_HALF_RANGE = 0.04;  // fraction of image height
const GRIP_MIN_DETECTION = 0.80;
const MAX_CHECK_ATTEMPTS = 3;


/* -----------------------------------------------------------------------------
 * Hand identity (Feeler right, Feeler left, Mover)
 * ---------------------------------------------------------------------------*/
const PALM_IDX = [0, 5, 9, 13, 17];
const LANE_X = { R: 0.32, L: 0.68 };
/* The search radius grows while a hand is missing, so a hand that left the
 * picture is picked up again wherever it comes back (within about 0.6 s). */
const BASE_GATE = 0.08, GATE_GROWTH = 0.05, GATE_MAX = 1.0;
const MISSING_COST = 0.15;
const HOME_X_WEIGHT = 0.5;   // Feeler hands move up/down; their x hardly changes
const LABEL_COST = 0.03;
const DIR_WEIGHT = 0.15;     // Feeler fingers continue the forearm; the Mover's grip comes from the side
const MOVER_NEW_COST = 0.05;
const MOVER_MISSING_COST = 0.10;
const LEFTOVER_COST = 0.06;

const calib = { done: false, R: null, L: null, M: null };
const trackState = { R: null, L: null, M: null, missR: 0, missL: 0, missM: 0 };

function palmOf(lm) {
  if (!Array.isArray(lm) || lm.length < 18) return null;
  let x = 0, y = 0;
  for (const i of PALM_IDX) {
    const p = lm[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    x += p.x; y += p.y;
  }
  return { x: x / PALM_IDX.length, y: y / PALM_IDX.length };
}

/* aspect = image height / width, so the width is measured in pixels' proportion */
function makeCandidates(allLandmarks = [], allHandedness = [], aspect = 0.75) {
  const out = [];
  (allLandmarks || []).forEach((lm, i) => {
    const palm = palmOf(lm);
    if (!palm) return;
    const dx = lm[9].x - lm[0].x, dy = (lm[9].y - lm[0].y) * aspect, len = Math.hypot(dx, dy);
    const w = Math.hypot(lm[5].x - lm[17].x, (lm[5].y - lm[17].y) * aspect);
    out.push({ i, x: palm.x, y: palm.y, w, wx: lm[0].x, wy: lm[0].y, label: allHandedness?.[i] ?? "?",
               dir: len > 1e-6 ? { x: dx / len, y: dy / len } : null });
  });
  return out;
}

function resetTracking(initialMiss = 8) {
  trackState.R = calib.R ? { x: calib.R.cx, y: calib.R.cy } : { x: LANE_X.R, y: 0.5 };
  trackState.L = calib.L ? { x: calib.L.cx, y: calib.L.cy } : { x: LANE_X.L, y: 0.5 };
  trackState.M = calib.M ? { x: calib.M.x, y: calib.M.y } : null;
  trackState.missR = trackState.missL = trackState.missM = initialMiss;
}

const gateFor = (miss) => Math.min(GATE_MAX, BASE_GATE + GATE_GROWTH * miss);

function feelerCost(c, role) {
  const prev = trackState[role];
  const d = Math.hypot(c.x - prev.x, c.y - prev.y);
  if (d > gateFor(trackState[`miss${role}`])) return Infinity;
  let cost = d;
  const home = calib[role];
  if (home) {
    cost += HOME_X_WEIGHT * Math.abs(c.x - home.cx);
    if (home.label && c.label !== "?" && c.label !== home.label) cost += LABEL_COST;
    if (home.dir && c.dir) cost += DIR_WEIGHT * (1 - (c.dir.x * home.dir.x + c.dir.y * home.dir.y));
  }
  return cost;
}

function moverCost(c) {
  if (!trackState.M) return MOVER_NEW_COST;
  const d = Math.hypot(c.x - trackState.M.x, c.y - trackState.M.y);
  return d <= gateFor(trackState.missM) ? d : MOVER_NEW_COST + 0.05;
}

function assignIdentity(cands, allowMover = true) {
  const opts = [null, ...cands];
  const moverOpts = allowMover ? opts : [null];
  let best = { cost: Infinity, R: null, L: null, M: null };
  for (const R of opts) {
    const cR = R ? feelerCost(R, "R") : MISSING_COST;
    if (!Number.isFinite(cR)) continue;
    for (const L of opts) {
      if (L && R && L.i === R.i) continue;
      const cL = L ? feelerCost(L, "L") : MISSING_COST;
      if (!Number.isFinite(cL)) continue;
      for (const M of moverOpts) {
        if (M && ((R && M.i === R.i) || (L && M.i === L.i))) continue;
        const cM = M ? moverCost(M) : (trackState.M ? MOVER_MISSING_COST : 0);
        const used = (R ? 1 : 0) + (L ? 1 : 0) + (M ? 1 : 0);
        const cost = cR + cL + cM + LEFTOVER_COST * (cands.length - used);
        if (cost < best.cost) best = { cost, R, L, M };
      }
    }
  }
  return best;
}

/* Before calibration: Feeler right = left-most hand in the raw image. */
function assignByLanes(cands) {
  if (!cands.length) return { R: null, L: null, M: null };
  if (cands.length === 1) {
    const c = cands[0];
    return Math.abs(c.x - LANE_X.R) <= Math.abs(c.x - LANE_X.L) ? { R: c, L: null, M: null } : { R: null, L: c, M: null };
  }
  let best = { cost: Infinity, R: null, L: null, M: null };
  for (const a of cands) for (const b of cands) {
    if (a.i === b.i || a.x >= b.x) continue;
    const cost = Math.abs(a.x - LANE_X.R) + Math.abs(b.x - LANE_X.L);
    if (cost < best.cost) best = { cost, R: a, L: b, M: null };
  }
  return best;
}

function updateTracking(a) {
  for (const role of ["R", "L", "M"]) {
    const c = a[role];
    if (c) { trackState[role] = { x: c.x, y: c.y }; trackState[`miss${role}`] = 0; }
    else trackState[`miss${role}`] += 1;
  }
}

/* + = more forward = lower in the image */
function taskU(role, y) {
  const c = calib[role];
  if (!c || !Number.isFinite(y)) return null;
  return (y - c.cy) / c.half;
}


/* -----------------------------------------------------------------------------
 * Target trajectory (V18 algorithm, seeded)
 * ---------------------------------------------------------------------------*/
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function generateTrajectory(seed, durationMs, p = TRAJECTORY) {
  let s = seed >>> 0;
  const rand = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };
  const randn = () => { const u1 = Math.max(rand(), 1e-12), u2 = rand(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
  const nKnots = Math.max(2, Math.ceil(durationMs / p.knotMs) + 2);
  const knots = new Array(nKnots).fill(0);
  for (let i = 1; i < nKnots; i++) knots[i] = clamp(knots[i - 1] + clamp(randn() * p.stepSd, -p.maxStep, p.maxStep), -p.bound, p.bound);
  const dtMs = 1000 / p.sampleHz, n = Math.floor(durationMs / dtMs) + 1;
  const sampled = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = (i * dtMs) / p.knotMs, i0 = clamp(Math.floor(k), 0, nKnots - 1), i1 = clamp(i0 + 1, 0, nKnots - 1), u = clamp(k - i0, 0, 1);
    sampled[i] = knots[i0] * (1 - u) + knots[i1] * u;
  }
  const sigma = p.smoothSigmaMs / dtMs, radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = []; let ksum = 0;
  for (let j = -radius; j <= radius; j++) { const v = Math.exp(-0.5 * (j / sigma) ** 2); kernel.push(v); ksum += v; }
  const reflect = (i) => { while (i < 0 || i >= n) { if (i < 0) i = -i; if (i >= n) i = 2 * n - 2 - i; } return i; };
  const smooth = new Array(n);
  for (let t = 0; t < n; t++) {
    let acc = 0;
    for (let j = -radius; j <= radius; j++) acc += (kernel[j + radius] / ksum) * sampled[reflect(t + j)];
    smooth[t] = clamp(acc, -p.bound, p.bound);
  }
  const maxAbs = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const scale = maxAbs(sampled) / maxAbs(smooth);
  return { dtMs, y: smooth.map((v) => clamp(v * scale, -p.bound, p.bound)) };
}

function targetAt(target, tMs) {
  if (!target) return null;
  const t = tMs - TARGET_HOLD_START_MS;
  if (t <= 0) return 0;
  const k = t / target.dtMs, i0 = Math.min(Math.floor(k), target.y.length - 1), i1 = Math.min(i0 + 1, target.y.length - 1);
  const u = k - Math.floor(k);
  return target.y[i0] * (1 - u) + target.y[i1] * u;
}


/* -----------------------------------------------------------------------------
 * Live summaries (quick checks; report the offline analysis)
 * ---------------------------------------------------------------------------*/
function resampleUniform(ts, ys, t0, t1, dt, maxGapMs = 150) {
  const out = [], valid = [];
  for (let i = 0; i < ts.length; i++) if (Number.isFinite(ys[i])) valid.push(i);
  let j = 0;
  for (let t = t0; t <= t1; t += dt) {
    while (j < valid.length - 1 && ts[valid[j + 1]] <= t) j++;
    const a = valid[j], b = valid[j + 1];
    if (a === undefined || b === undefined || ts[a] > t || ts[b] - ts[a] > maxGapMs) { out.push(ts[a] === t ? ys[a] : NaN); continue; }
    const w = (t - ts[a]) / (ts[b] - ts[a]);
    out.push(ys[a] * (1 - w) + ys[b] * w);
  }
  return out;
}
function velocitySeries(y, dt) {
  const sm = y.map((_, i) => {
    if (i < 2 || i > y.length - 3) return NaN;
    let s = 0;
    for (let k = -2; k <= 2; k++) { if (!Number.isFinite(y[i + k])) return NaN; s += y[i + k]; }
    return s / 5;
  });
  return sm.map((_, i) => (i > 0 && i < sm.length - 1 && Number.isFinite(sm[i - 1]) && Number.isFinite(sm[i + 1])) ? (sm[i + 1] - sm[i - 1]) / (2 * dt / 1000) : NaN);
}
function corrAtLag(a, b, k) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = Math.max(0, -k); i < a.length && i + k < b.length; i++) {
    const x = a[i], y = b[i + k];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  if (n < 50) return NaN;
  const cov = sab - (sa * sb) / n, va = saa - (sa * sa) / n, vb = sbb - (sb * sb) / n;
  return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : NaN;
}
/** Peak velocity correlation and lag (ms, + = left hand later). */
function liveLag(ts, uA, uB, skipMs = 0, maxLagMs = 1000) {
  const dt = 20;
  if (ts.length < 10) return { peakR: null, lagMs: null };
  const t0 = Math.max(skipMs, ts[0]), t1 = ts[ts.length - 1];
  if (t1 - t0 < 3000) return { peakR: null, lagMs: null };
  const va = velocitySeries(resampleUniform(ts, uA, t0, t1, dt), dt);
  const vb = velocitySeries(resampleUniform(ts, uB, t0, t1, dt), dt);
  const K = Math.round(maxLagMs / dt), r = [];
  for (let k = -K; k <= K; k++) r.push(corrAtLag(va, vb, k));
  let bi = -1;
  r.forEach((v, i) => { if (Number.isFinite(v) && (bi < 0 || v > r[bi])) bi = i; });
  if (bi < 0) return { peakR: null, lagMs: null };
  let lag = bi - K, peak = r[bi];
  if (bi > 0 && bi < r.length - 1 && Number.isFinite(r[bi - 1]) && Number.isFinite(r[bi + 1])) {
    const den = r[bi - 1] - 2 * r[bi] + r[bi + 1];
    if (den < 0) { const d = (0.5 * (r[bi - 1] - r[bi + 1])) / den; lag += d; peak = r[bi] - 0.25 * (r[bi - 1] - r[bi + 1]) * d; }
  }
  return { peakR: round(peak, 4), lagMs: round(lag * dt, 1) };
}
function round(v, d = 4) { if (v === null || v === undefined || !Number.isFinite(v)) return null; const p = 10 ** d; return Math.round(v * p) / p; }
function quantile(arr, q) {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
function mode(arr) {
  const counts = new Map();
  for (const v of arr) if (v && v !== "?") counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = null, n = 0;
  for (const [k, c] of counts) if (c > n) { best = k; n = c; }
  return best;
}
function meanDirection(dirs) {
  let x = 0, y = 0;
  for (const d of dirs) if (d) { x += d.x; y += d.y; }
  const len = Math.hypot(x, y);
  return len > 1e-6 ? { x: round(x / len, 4), y: round(y / len, 4) } : null;
}
function pearson(a, b) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) continue;
    n++; sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i];
  }
  if (n < 10) return null;
  const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
  return va > 0 && vb > 0 ? round((sab - sa * sb / n) / Math.sqrt(va * vb), 3) : null;
}
function countJumps(u, limit = 0.5) {
  let n = 0, prev = null;
  for (const v of u) { if (!Number.isFinite(v)) continue; if (prev !== null && Math.abs(v - prev) > limit) n++; prev = v; }
  return n;
}


/* -----------------------------------------------------------------------------
 * Sounds and speech
 *   three ticks = get ready, long beep = start, two short beeps = stop
 * ---------------------------------------------------------------------------*/
let audioCtx = null;
function audio() {
  if (typeof window === "undefined") return null;
  try {
    audioCtx = audioCtx ?? new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch { audioCtx = null; }
  return audioCtx;
}
function tone(freq, durMs, delayMs = 0, vol = 0.25) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delayMs / 1000, t1 = t0 + durMs / 1000;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.setValueAtTime(vol, Math.max(t0 + 0.01, t1 - 0.02));
  g.gain.linearRampToValueAtTime(0, t1);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t1 + 0.02);
}
const cueTicks = (n) => { for (let k = 0; k < n; k++) tone(660, 110, k * 1000); };
const cueStart = () => tone(880, 600);
const cueStop = () => { tone(520, 170); tone(520, 170, 260); };
const cueGood = () => { tone(660, 120); tone(990, 160, 140); };

function speak(text) {
  if (typeof window === "undefined" || !window.speechSynthesis) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
  return true;
}
const FEELER_SCRIPT =
  "Your partner will tilt your right forearm forward and back. " +
  "Copy the movement with your left forearm, as closely and as quickly as you can. " +
  "Keep your right arm relaxed. Three ticks mean get ready, a long beep means start, two short beeps mean stop.";


/* -----------------------------------------------------------------------------
 * Instruction pictures: side view from the Feeler's right, drawn in SVG and
 * moved frame by frame in JavaScript (so the Mover's arm can follow the grip).
 * The green ring on the palm is the point the camera tracks.
 * ---------------------------------------------------------------------------*/
const SC = {
  floor: "#c9d2de", wood: "#c9a36f", woodDark: "#a47d4c", chair: "#8e99a8", metal: "#aeb7c3", screen: "#1f2937",
  shirt: "#f2b134", shirtFar: "#cf9323", skin: "#edd3ba", skinFar: "#d2b498", trousers: "#5b6576", hair: "#3a3f4b",
  sleeve: "#4f8cff", sleeveFar: "#3b6fd1", track: "#16a34a", bad: "#ef4444", ink: "#1f2937",
};
const C = { feeler: "#fbbf24", mover: "#7ab8ff", ok: "#4ade80", bad: "#f87171" };   // live screens
const ELBOW = { x: 205, y: 192 }, FAR_OFFSET = { x: -13, y: -5 };
const FOREARM = 100, HAND = 32, GRIP_AT = 52;
const SHOULDER = { x: 120, y: 112 };

const rad = (d) => (d * Math.PI) / 180;
const dirOf = (deg) => ({ x: Math.sin(rad(deg)), y: -Math.cos(rad(deg)) });   // 0 deg = upright, + = toward the screen

/* a limb as a tapered band with round ends */
function limb(a, b, wa, wb, fill) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  const p = (pt, w, s) => `${(pt.x + s * nx * w / 2).toFixed(1)} ${(pt.y + s * ny * w / 2).toFixed(1)}`;
  return `<path d="M ${p(a, wa, 1)} L ${p(b, wb, 1)} L ${p(b, wb, -1)} L ${p(a, wa, -1)} Z" fill="${fill}"/>
    <circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="${wa / 2}" fill="${fill}"/>
    <circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${wb / 2}" fill="${fill}"/>`;
}

/* forearm + hand at an angle; returns markup and the palm-centre point */
function arm(deg, elbow, skin, { marker = false, t = 0 } = {}) {
  const d = dirOf(deg), wrist = { x: elbow.x + FOREARM * d.x, y: elbow.y + FOREARM * d.y };
  const hc = { x: wrist.x + (HAND / 2) * d.x, y: wrist.y + (HAND / 2) * d.y };
  const palm = { x: wrist.x + 0.42 * HAND * d.x, y: wrist.y + 0.42 * HAND * d.y };
  const ang = deg - 90;
  let s = limb(elbow, wrist, 17, 13, skin);
  s += `<ellipse cx="${hc.x.toFixed(1)}" cy="${hc.y.toFixed(1)}" rx="${HAND / 2 + 2}" ry="9.5" fill="${skin}" transform="rotate(${ang.toFixed(1)} ${hc.x.toFixed(1)} ${hc.y.toFixed(1)})"/>`;
  if (marker) {
    const r = 7 + 1.4 * Math.sin(t * 5);
    s += `<circle cx="${palm.x.toFixed(1)}" cy="${palm.y.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${SC.track}" stroke-width="3"/>
          <circle cx="${palm.x.toFixed(1)}" cy="${palm.y.toFixed(1)}" r="2.2" fill="${SC.track}"/>`;
  }
  return { svg: s, palm, d };
}

/* the Mover's arm reaches in from outside the picture and holds the mid-forearm */
function moverArm(deg) {
  const d = dirOf(deg), n = { x: -d.y, y: d.x };          // n points down-right, toward the Mover
  const grip = { x: ELBOW.x + GRIP_AT * d.x, y: ELBOW.y + GRIP_AT * d.y };
  const wrist = { x: grip.x + 20 * n.x, y: grip.y + 20 * n.y };
  const S = { x: 330, y: 360 }, L1 = 120, L2 = 105;
  const dx = wrist.x - S.x, dy = wrist.y - S.y, D = Math.min(Math.hypot(dx, dy), L1 + L2 - 1);
  const base = Math.atan2(dy, dx), alpha = Math.acos((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D));
  const el = { x: S.x + L1 * Math.cos(base + alpha), y: S.y + L1 * Math.sin(base + alpha) };
  const ang = (Math.atan2(n.y, n.x) * 180) / Math.PI;
  return limb(S, el, 26, 22, SC.sleeve) + limb(el, wrist, 21, 18, SC.sleeve) +
    `<rect x="${(grip.x - 15).toFixed(1)}" y="${(grip.y - 13).toFixed(1)}" width="38" height="26" rx="12" fill="${SC.skin}"
       stroke="${SC.sleeveFar}" stroke-width="2.5" transform="rotate(${ang.toFixed(1)} ${grip.x.toFixed(1)} ${grip.y.toFixed(1)})"/>`;
}

function staticScene({ blindfold, eyesClosed, cone, noUpright }) {
  const eye = blindfold
    ? `<rect x="104" y="61" width="46" height="11" rx="4" fill="#111827"/><path d="M 104 66 l -12 8" stroke="#111827" stroke-width="4" stroke-linecap="round"/>`
    : eyesClosed ? `<path d="M 131 69 q 5 4 10 0" stroke="${SC.ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
                 : `<circle cx="137" cy="68" r="2.6" fill="${SC.ink}"/>`;
  const up1 = dirOf(-8), up2 = dirOf(20), R = 150;
  return `
    <line x1="0" y1="276" x2="560" y2="276" stroke="${SC.floor}" stroke-width="3"/>
    ${noUpright ? `<path d="M ${ELBOW.x} ${ELBOW.y} L ${ELBOW.x + R * up1.x} ${ELBOW.y + R * up1.y} A ${R} ${R} 0 0 1 ${ELBOW.x + R * up2.x} ${ELBOW.y + R * up2.y} Z"
                   fill="${SC.bad}" fill-opacity="0.12" stroke="${SC.bad}" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="6 5"/>
                 <path d="M ${ELBOW.x + 8} ${ELBOW.y - 128} l 12 12 m 0 -12 l -12 12" stroke="${SC.bad}" stroke-width="3.5" stroke-linecap="round"/>` : ""}
    <rect x="60" y="197" width="88" height="9" rx="3" fill="${SC.chair}"/>
    <rect x="57" y="110" width="9" height="92" rx="4" fill="${SC.chair}"/>
    <rect x="66" y="206" width="7" height="70" fill="${SC.chair}"/><rect x="136" y="206" width="7" height="70" fill="${SC.chair}"/>
    ${limb({ x: 108, y: 194 }, { x: 178, y: 200 }, 26, 22, SC.trousers)}
    ${limb({ x: 178, y: 200 }, { x: 178, y: 266 }, 20, 16, SC.trousers)}
    <path d="M 172 266 h 26 q 6 0 6 6 v 2 h -36 z" fill="${SC.hair}"/>
    <rect x="168" y="196" width="382" height="10" rx="2" fill="${SC.wood}"/>
    <rect x="176" y="206" width="366" height="8" fill="${SC.woodDark}"/>
    <rect x="184" y="214" width="9" height="62" fill="${SC.woodDark}"/><rect x="528" y="214" width="9" height="62" fill="${SC.woodDark}"/>
    <rect x="432" y="189" width="92" height="7" rx="2" fill="${SC.metal}"/>
    <path d="M 436 191 L 452 92 L 461 93 L 445 191 Z" fill="${SC.metal}"/>
    <path d="M 440 186 L 454 98" stroke="${SC.screen}" stroke-width="3"/>
    <circle cx="452" cy="102" r="3.6" fill="${SC.track}"/>
    ${cone ? `<path d="M 449 104 L 250 52 M 449 104 L 250 196" stroke="${SC.track}" stroke-width="1.6" stroke-dasharray="5 5" fill="none" opacity="0.7"/>` : ""}
    <g class="ep-far"></g>
    <rect x="86" y="96" width="50" height="106" rx="22" fill="${SC.shirt}" transform="rotate(-6 111 149)"/>
    <rect x="114" y="86" width="14" height="16" rx="5" fill="${SC.skin}"/>
    <circle cx="124" cy="70" r="24" fill="${SC.skin}"/>
    <path d="M 100 72 A 24 24 0 0 1 143 55 Q 130 56 122 55 Q 106 58 106 80 Z" fill="${SC.hair}"/>
    ${eye}
    ${limb(SHOULDER, { x: ELBOW.x - 3, y: ELBOW.y - 2 }, 22, 18, SC.shirt)}
    <g class="ep-near"></g>
    <circle cx="${ELBOW.x}" cy="${ELBOW.y}" r="9" fill="${SC.shirt}"/>
    <g class="ep-mover"></g>
    <g class="ep-count"></g>`;
}

/* angle programs (degrees from upright) */
const SWING = (t) => 50 + 18 * Math.sin((2 * Math.PI * t) / 2.6);
const WANDER = (t) => 50 + 18 * clamp(0.62 * Math.sin(2 * Math.PI * 0.37 * t) + 0.3 * Math.sin(2 * Math.PI * 0.83 * t + 1.3)
                                      + 0.16 * Math.sin(2 * Math.PI * 1.31 * t + 0.4), -1, 1);

function scene(opts) {
  return { kind: "scene", opts, markup: `<svg class="ep-svg" viewBox="0 0 560 300" role="img" aria-hidden="true">${staticScene(opts)}</svg>` };
}
function mockScreen() {
  return `<svg class="ep-svg ep-mock" viewBox="0 0 170 300" role="img" aria-hidden="true">
    <rect x="8" y="20" width="154" height="250" rx="14" fill="#0b1220" stroke="#334155" stroke-width="3"/>
    <line x1="62" y1="58" x2="62" y2="232" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
    <g class="ep-mock-dyn"></g></svg>`;
}

/* drive one page's pictures; stops by itself once the page is gone */
function animate(root, page) {
  if (typeof requestAnimationFrame === "undefined") return;
  const near = root.querySelector(".ep-near"), far = root.querySelector(".ep-far"), mover = root.querySelector(".ep-mover");
  const count = root.querySelector(".ep-count"), mock = root.querySelector(".ep-mock-dyn");
  const t0 = performance.now();
  const yOf = (deg) => 58 + ((deg - 32) / 36) * 174;
  const frame = () => {
    if (!root.isConnected) return;
    const t = (performance.now() - t0) / 1000;
    const prog = page.motion;
    const target = prog === "static" ? 50 : (prog === "swing" ? SWING : WANDER)(t);
    const right = prog === "wander" ? WANDER(t - 0.25) : target;   // the Mover trails the ring a little
    const left = prog === "wander" ? WANDER(t - 0.6) : target;     // the Feeler's copy trails further
    if (far && page.showFar !== false) far.innerHTML = arm(left, { x: ELBOW.x + FAR_OFFSET.x, y: ELBOW.y + FAR_OFFSET.y }, SC.skinFar).svg;
    if (near) near.innerHTML = arm(right, ELBOW, SC.skin, { marker: true, t }).svg;
    if (mover) mover.innerHTML = page.mover ? moverArm(right) : "";
    if (count && page.counter) {
      const done = Math.min(3, Math.floor(t / 2.6) % 4);
      count.innerHTML = [0, 1, 2].map((k) =>
        `<circle cx="${492 + k * 20}" cy="28" r="7" fill="${k < done ? SC.track : "none"}" stroke="${SC.track}" stroke-width="2.5"/>`).join("");
    }
    if (mock) {
      mock.innerHTML = `
        <path d="${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `${k ? "L" : "M"} ${62 + k * 11} ${yOf(WANDER(t + k * 0.11)).toFixed(1)}`).join(" ")}"
              stroke="#7ab8ff" stroke-width="3" fill="none" opacity="0.6"/>
        <circle cx="62" cy="${yOf(target).toFixed(1)}" r="16" fill="none" stroke="#7ab8ff" stroke-width="5"/>
        <circle cx="62" cy="${yOf(right).toFixed(1)}" r="8" fill="#4ade80"/>`;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function soundRow() {
  const ticks = [0, 1, 2].map((k) => `<rect x="${12 + k * 16}" y="16" width="7" height="18" rx="2" fill="#e2e8f0"/>`).join("");
  return `<div class="ep-sounds">
    <div><svg viewBox="0 0 70 50" class="ep-snd">${ticks}</svg><span>ready</span></div>
    <div><svg viewBox="0 0 70 50" class="ep-snd"><rect x="8" y="16" width="54" height="18" rx="4" fill="#4ade80"/></svg><span>go</span></div>
    <div><svg viewBox="0 0 70 50" class="ep-snd"><rect x="12" y="16" width="18" height="18" rx="3" fill="#f87171"/><rect x="38" y="16" width="18" height="18" rx="3" fill="#f87171"/></svg><span>stop</span></div>
  </div>`;
}

const STYLE = `
  #ep-overlay { position: fixed; inset: 0; z-index: 100000; display: flex; align-items: center; justify-content: center;
    background: #0f1115; padding: 20px; box-sizing: border-box; overflow: auto; }
  #ep-overlay .ep-card { width: min(940px, 100%); color: #e8ecf3; text-align: center; }
  #ep-overlay .ep-dots { display: flex; gap: 8px; justify-content: center; margin-bottom: 10px; }
  #ep-overlay .ep-dots i { width: 10px; height: 10px; border-radius: 50%; background: #334155; display: block; }
  #ep-overlay .ep-dots i.on { background: #8fb4ff; } #ep-overlay .ep-dots i.done { background: #4b5f86; }
  #ep-overlay h2 { font-size: clamp(28px, 3.4vw, 42px); margin: 0 0 14px; font-weight: 700; letter-spacing: -0.01em; }
  #ep-overlay .ep-panel { background: #e8edf3; border-radius: 22px; padding: 10px 14px; display: inline-flex; gap: 14px;
    align-items: center; justify-content: center; max-width: 100%; box-sizing: border-box; }
  #ep-overlay .ep-svg { width: min(600px, 64vw); height: auto; display: block; }
  #ep-overlay .ep-mock { width: min(170px, 18vw); }
  #ep-overlay .ep-cap { font-size: clamp(18px, 1.9vw, 22px); color: #cbd5e1; margin: 16px auto 4px; line-height: 1.4; max-width: 760px; }
  #ep-overlay .ep-cap b.f { color: #f2b134; } #ep-overlay .ep-cap b.m { color: #7ab8ff; } #ep-overlay .ep-cap b.g { color: #4ade80; }
  #ep-overlay .ep-sounds { display: flex; gap: 28px; justify-content: center; margin: 10px 0 2px; color: #cbd5e1; font-size: 16px; }
  #ep-overlay .ep-sounds div { display: flex; flex-direction: column; align-items: center; }
  #ep-overlay .ep-snd { width: 70px; height: 50px; }
  #ep-overlay .ep-big { font-size: clamp(48px, 7vw, 84px); font-weight: 800; margin: 6px 0; color: #e8ecf3; letter-spacing: -0.02em; }
  #ep-overlay .ep-actions { display: flex; gap: 12px; justify-content: center; align-items: center; margin-top: 16px; }
  #ep-overlay .ep-actions button { height: 52px; margin: 0; box-sizing: border-box; }
  #ep-overlay .ep-actions button.primary { width: auto; min-width: 280px; }
  #ep-overlay .ep-speak { background: transparent; color: #e8ecf3; border: 1px solid #475569; border-radius: 12px; padding: 0 20px; font-size: 16px; cursor: pointer; }
  #ep-overlay .ep-speak:hover { border-color: #94a3b8; }
  #ep-overlay button:focus-visible { outline: 3px solid #8fb4ff; outline-offset: 3px; }
  #ep-skip { position: fixed; right: 18px; bottom: 18px; z-index: 100001; }
  .ep-role-f { color: #f2b134; font-weight: 800; } .ep-role-m { color: #7ab8ff; font-weight: 800; }
  body.ep-hide-timer #trial-timer { display: none; }
  #done-results .results { display: none; }
`;

function ensureStyle() {
  if (typeof document === "undefined" || document.getElementById("ep-style")) return;
  const s = document.createElement("style");
  s.id = "ep-style";
  s.textContent = STYLE;
  document.head.appendChild(s);
}
if (typeof document !== "undefined") ensureStyle();

const FEELER = `<b class="f">FEELER</b>`, MOVER = `<b class="m">MOVER</b>`;
const STEPS = 6;
const PAGES = {
  instr_posture: {
    step: 1, title: "Elbows down, forearms tilted", button: "Check my position", motion: "swing",
    pics: () => [scene({ cone: true, noUpright: true })],
    cap: `${FEELER}: tilt toward the screen, never upright. The camera follows the <b class="g">green ring</b>.`,
  },
  instr_calibration: {
    step: 2, title: "Tilt both forearms three times", button: "Start", motion: "swing", counter: true,
    pics: () => [scene({})],
    cap: `${FEELER}: slowly, both arms together, as far as is comfortable.`,
  },
  instr_grip: {
    step: 3, title: "The Mover's grip", button: "Check the grip", motion: "static", mover: true,
    pics: () => [scene({})],
    cap: `${MOVER}: hold the middle of the right forearm. Keep the hand free.`,
  },
  instr_mover_practice: {
    step: 4, title: "Mover practice", button: "Start practice", motion: "wander", mover: true, showFar: false,
    pics: () => [scene({ eyesClosed: true }), { markup: mockScreen() }],
    cap: `${MOVER}: roughly keep the dot in the ring. ${FEELER}: eyes closed, right arm relaxed.`,
  },
  instr_practice: {
    step: 5, title: "Copy with your left forearm", button: "Start practice", motion: "wander", mover: true, speech: true, sounds: true,
    pics: () => [scene({ blindfold: true })],
    cap: `${FEELER}: cover your eyes, then copy with your left forearm.`,
  },
  instr_formal: {
    step: 6, title: "Main trials", button: "Start", motion: null, sounds: true,
    pics: () => [{ markup: `<div class="ep-big">${FORMAL_TRIAL_COUNT} &times; ${FORMAL_DURATION_SEC} s</div>`, bare: true }],
    cap: `Rest between trials. The ${MOVER} starts each one.`,
  },
};

function showPage(trial, state) {
  if (typeof document === "undefined") return;
  ensureStyle();
  document.getElementById("ep-overlay")?.remove();
  const p = PAGES[trial.page];
  const pics = p.pics();
  const dots = Array.from({ length: STEPS }, (_, k) => `<i class="${k + 1 === p.step ? "on" : k + 1 < p.step ? "done" : ""}"></i>`).join("");
  const picHtml = pics.every((x) => x.bare) ? pics.map((x) => x.markup).join("")
    : `<div class="ep-panel">${pics.map((x) => x.markup).join("")}</div>`;
  const el = document.createElement("div");
  el.id = "ep-overlay";
  el.innerHTML = `<div class="ep-card">
      <div class="ep-dots" aria-label="Step ${p.step} of ${STEPS}">${dots}</div>
      <h2>${p.title}</h2>
      ${picHtml}
      <div class="ep-cap">${p.cap}</div>
      ${p.sounds ? soundRow() : ""}
      <div class="ep-actions">
        ${p.speech ? `<button type="button" class="ep-speak">&#128264; Play for the Feeler</button>` : ""}
        <button class="primary ep-next" type="button">${p.button}</button>
      </div></div>`;
  el.querySelector(".ep-next").addEventListener("click", () => { state.finished = true; }, { once: true });
  el.querySelector(".ep-speak")?.addEventListener("click", () => { state.spoken = (state.spoken ?? 0) + 1; speak(FEELER_SCRIPT); });
  document.body.appendChild(el);
  if (p.motion) animate(el, p);
}
const hidePage = () => { if (typeof document !== "undefined") { document.getElementById("ep-overlay")?.remove(); document.getElementById("ep-skip")?.remove(); } };

function showSkipButton(state) {
  if (typeof document === "undefined" || document.getElementById("ep-skip")) return;
  const b = document.createElement("button");
  b.id = "ep-skip";
  b.type = "button";
  b.textContent = "Continue anyway";
  b.addEventListener("click", () => { state.overridden = true; state.finished = true; }, { once: true });
  document.body.appendChild(b);
}

/* -----------------------------------------------------------------------------
 * Trials
 * ---------------------------------------------------------------------------*/
function instruction(page) {
  return { id: page, kind: "instruction", page, durationSec: 1800, countdownSec: 0, showCamera: false, skipRestAfter: true, prompt: "" };
}
function dynamicTrial(id, role, seed, durationSec, phaseLabel, extra = {}) {
  return {
    id, kind: "dynamic", role, relation: "same", seed, durationSec, countdownSec: 3, showCamera: false, phaseLabel,
    prompt: "MOVER: keep the dot near the ring",
    targetHoldStartMs: TARGET_HOLD_START_MS, analysisSkipStartMs: ANALYSIS_SKIP_START_MS, trajectory: { ...TRAJECTORY }, ...extra,
  };
}
function buildTrials() {
  const T = [];
  T.push(instruction("instr_posture"));
  T.push({ id: "setup", kind: "setup", durationSec: 600, countdownSec: 0, showCamera: true, skipRestAfter: true,
           phaseLabel: "Position check", prompt: "Adjust until all three turn green" });
  T.push(instruction("instr_calibration"));
  T.push({ id: "calibration", kind: "calibration", durationSec: CALIBRATION_DURATION_SEC, countdownSec: 3, showCamera: true,
           skipRestAfter: true, phaseLabel: "Calibration", prompt: "FEELER: tilt both forearms slowly forward and back" });
  T.push(instruction("instr_grip"));
  T.push({ id: "grip_check", kind: "grip", durationSec: GRIP_CHECK_DURATION_SEC, countdownSec: 3, showCamera: true,
           skipRestAfter: true, phaseLabel: "Grip check", prompt: "MOVER: hold the middle of the right forearm. Both hold still." });
  T.push(instruction("instr_mover_practice"));
  for (let i = 0; i < MOVER_PRACTICE_COUNT; i++) {
    T.push(dynamicTrial(`mover_practice_${i + 1}`, "mover_practice", MOVER_PRACTICE_SEEDS[i % MOVER_PRACTICE_SEEDS.length],
      MOVER_PRACTICE_DURATION_SEC, `Mover practice ${i + 1} of ${MOVER_PRACTICE_COUNT}`, { skipRestAfter: i === MOVER_PRACTICE_COUNT - 1 }));
  }
  T.push(instruction("instr_practice"));
  T.push(dynamicTrial("practice", "practice", PRACTICE_SEED, PRACTICE_DURATION_SEC, "Practice", { skipRestAfter: true }));
  T.push(instruction("instr_formal"));
  for (let i = 0; i < FORMAL_TRIAL_COUNT; i++) {
    T.push(dynamicTrial(`formal_${i + 1}`, "formal", FORMAL_SEEDS[i % FORMAL_SEEDS.length], FORMAL_DURATION_SEC,
      `Trial ${i + 1} of ${FORMAL_TRIAL_COUNT}`, { formalIndex: i + 1 }));
  }
  return T;
}


/* -----------------------------------------------------------------------------
 * Setup check
 * ---------------------------------------------------------------------------*/
function setupChecks(a) {
  const both = !!(a.R && a.L);
  const widths = [a.R?.w, a.L?.w].filter(Number.isFinite);
  const ys = [a.R?.y, a.L?.y].filter(Number.isFinite);
  const w = widths.length ? widths.reduce((s, v) => s + v, 0) / widths.length : NaN;
  const distance = !Number.isFinite(w) ? "unknown" : w < SETUP.palmWidthMin ? "far" : w > SETUP.palmWidthMax ? "near" : "ok";
  const height = !ys.length ? "unknown" : Math.min(...ys) < SETUP.palmYMin ? "high" : Math.max(...ys) > SETUP.palmYMax ? "low" : "ok";
  return { both, distance, height, ok: both && distance === "ok" && height === "ok", w, ys };
}

function setupReadout(chk) {
  const item = (ok, icon, label, hint) =>
    `<span style="color:${ok ? C.ok : C.bad};margin:0 10px">${icon} ${label} ${ok ? "&#10003;" : hint}</span>`;
  const dHint = chk.distance === "far" ? "&#8594; move closer" : chk.distance === "near" ? "&#8592; move back" : "";
  const hHint = chk.height === "high" ? "&#8595; tilt screen down" : chk.height === "low" ? "&#8593; tilt screen up" : "";
  return item(chk.both, "&#9995;&#9995;", "both hands", "") + item(chk.distance === "ok", "&#8596;", "distance", dHint) +
         item(chk.height === "ok", "&#8597;", "height", hHint);
}


/* -----------------------------------------------------------------------------
 * Drawing
 * ---------------------------------------------------------------------------*/
function canvasSize(canvas) {
  return { W: canvas.__logicalWidth ?? canvas.clientWidth ?? canvas.width, H: canvas.__logicalHeight ?? canvas.clientHeight ?? canvas.height };
}

/* Camera steps: guide band and palm dots on the mirrored canvas (no text there). */
function drawCameraGuides(ctx, canvas, d, withBand) {
  const { W, H } = canvasSize(canvas);
  if (withBand) {
    ctx.fillStyle = "rgba(74,222,128,0.10)";
    ctx.fillRect(0, SETUP.palmYMin * H, W, (SETUP.palmYMax - SETUP.palmYMin) * H);
    ctx.strokeStyle = "rgba(74,222,128,0.6)";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    for (const y of [SETUP.palmYMin, SETUP.palmYMax]) { ctx.beginPath(); ctx.moveTo(0, y * H); ctx.lineTo(W, y * H); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  for (const [color, x, y] of [[C.feeler, d.rX, d.rY], ["#60a5fa", d.lX, d.lY], ["#a3a3a3", d.mX, d.mY]]) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    ctx.beginPath();
    ctx.arc(x * W, y * H, 14, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = 3; ctx.strokeStyle = "#0f1115"; ctx.stroke();
  }
}

/* Dynamic trials: the Mover's screen. Vertical track: down = more forward. */
function drawMoverDisplay(ctx, canvas, state, tMs, d) {
  const { W, H } = canvasSize(canvas);
  ctx.save();
  ctx.translate(W, 0); ctx.scale(-1, 1);   // undo the CSS mirror so text and left/right read normally
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, W, H);
  const trackX = W * 0.36, A = H * 0.34;
  const sy = (u) => H / 2 + clamp(u, -1.3, 1.3) * A;

  ctx.strokeStyle = "rgba(200,215,240,0.35)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(trackX, sy(-1)); ctx.lineTo(trackX, sy(1)); ctx.stroke();
  ctx.fillStyle = "rgba(200,215,240,0.55)";
  ctx.font = "13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("upright", trackX, sy(-1) - 14);
  ctx.fillText("toward screen", trackX, sy(1) + 24);

  // the ring's coming path, flowing in from the right
  const previewW = W * 0.45, N = 30;
  ctx.strokeStyle = "rgba(122,184,255,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k <= N; k++) {
    const tau = (k / N) * PREVIEW_MS;
    const x = trackX + (tau / PREVIEW_MS) * previewW, y = sy(targetAt(state.target, tMs + tau));
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // red ends: where the Feeler's right hand would leave the camera picture
  if (calib.R) {
    const uTop = (0.04 - calib.R.cy) / calib.R.half, uBottom = (0.96 - calib.R.cy) / calib.R.half;
    ctx.fillStyle = "rgba(248,113,113,0.35)";
    if (uTop > -1.3) ctx.fillRect(trackX - 10, sy(-1.3), 20, sy(uTop) - sy(-1.3));
    if (uBottom < 1.3) ctx.fillRect(trackX - 10, sy(uBottom), 20, sy(1.3) - sy(uBottom));
  }

  const uT = d.uT ?? 0;
  ctx.strokeStyle = C.mover;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(trackX, sy(uT), 30, 0, Math.PI * 2); ctx.stroke();
  if (Number.isFinite(d.uR)) {
    state.lastSeenR = tMs;
    ctx.fillStyle = Math.abs(d.uR - uT) <= ON_TARGET_TOLERANCE ? C.ok : "#f59e0b";
    ctx.beginPath(); ctx.arc(trackX, sy(d.uR), 12, 0, Math.PI * 2); ctx.fill();
  } else if (tMs - (state.lastSeenR ?? 0) > 300) {
    ctx.fillStyle = "#f87171";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Right hand out of view: bring it back", W / 2, H * 0.12);
  }
  ctx.restore();
}

function statusLine(d, withMover) {
  const span = (color, label, ok) => `<span style="color:${ok ? color : C.bad}">${label} ${ok ? "&#10003;" : "&#10007;"}</span>`;
  const parts = [span(C.feeler, "Feeler right hand", Number.isFinite(d.rX)), span("#60a5fa", "Feeler left hand", Number.isFinite(d.lX))];
  if (withMover) parts.push(span("#a3a3a3", "Mover's hand", Number.isFinite(d.mX)));
  return parts.join(" &nbsp;&middot;&nbsp; ");
}

function setPhaseLabel(trial) {
  if (typeof document === "undefined" || !trial.phaseLabel) return;
  const el = document.getElementById("progress-label");
  if (el && el.textContent !== trial.phaseLabel) el.textContent = trial.phaseLabel;
}


/* -----------------------------------------------------------------------------
 * The experiment
 * ---------------------------------------------------------------------------*/
const EMPTY_TRACK = () => ({ landmarks: [], worldLandmarks: [], handedness: [] });

export default {
  id: "dyadic-elbow-tilt-proprioception-v1",
  title: "Dynamic Proprioception (two people)",

  tracker: "hand",
  trackerOptions: { numHands: 3 },

  /* Lets ?dev=1 work on the deployed site (skips consent and questions, uploads
   * nothing) so the task can be tried end to end. Set to false before collecting data. */
  allowOnlineDevMode: true,

  instructions: `
    <div style="text-align:center">
      <p style="font-size:1.25em;margin-bottom:6px">This study needs <b>two people</b></p>
      <p style="font-size:1.15em"><span class="ep-role-f">FEELER</span>: measured &nbsp;&middot;&nbsp;
         <span class="ep-role-m">MOVER</span>: helper, runs the laptop</p>
      <p style="font-size:1.6em;letter-spacing:.08em;margin:14px 0 4px">&#129681; &nbsp; &#128584; &nbsp; &#127911;</p>
      <p class="subtle">table &amp; 2 chairs &nbsp;&middot;&nbsp; eye cover &nbsp;&middot;&nbsp; earphones (optional)</p>
      <p class="subtle">about 15 minutes</p>
    </div>`,

  trials: buildTrials,

  qualityControl: {
    evaluateTrial({ trial, summary, attempt }) {
      if (trial.kind === "calibration" && !summary.calibrationOk) {
        if (attempt < MAX_CHECK_ATTEMPTS) return { action: "retry" };
        return { action: "terminate", status: "technical_preflight_failure", failureReason: "calibration_failed", reasons: summary.calibrationIssues ?? [] };
      }
      if (trial.kind === "grip" && !summary.gripOk && attempt < MAX_CHECK_ATTEMPTS) return { action: "retry" };
      return { action: "continue" };
    },
  },

  onTrialStart(trial, { tracker } = {}) {
    const state = {
      finished: false, startedAt: Date.now(), frames: 0, firstFrameSeen: false,
      t: [], uR: [], uL: [], uT: [], seenR: 0, seenL: 0, seenM: 0, threeHands: 0,
      cal: { R: [], L: [], M: [] }, okSince: null, setupLog: [],
    };
    resetTracking();
    if (trial.kind === "instruction") {
      if (tracker) {   // nothing is measured on a page: record empty frames, not full landmarks
        const realTrack = tracker.track;
        tracker.track = EMPTY_TRACK;
        state.restoreTracker = () => { tracker.track = realTrack; };
      }
      showPage(trial, state);
      return state;
    }
    if (trial.kind === "dynamic") state.target = generateTrajectory(trial.seed, trial.durationSec * 1000);
    if (trial.kind !== "setup") cueTicks(trial.countdownSec ?? 3);
    else if (typeof document !== "undefined") document.body.classList.add("ep-hide-timer");
    if (typeof setTimeout !== "undefined") setTimeout(() => setPhaseLabel(trial), 0);
    return state;
  },

  onFrame({ allLandmarks = [], allHandedness = [], tMs, trial, state }) {
    if (trial.kind === "instruction") return {};
    if (!state.firstFrameSeen) { state.firstFrameSeen = true; if (trial.kind !== "setup") cueStart(); }
    state.frames += 1;

    const cands = makeCandidates(allLandmarks, allHandedness);
    const byLanes = trial.kind === "setup" || trial.kind === "calibration";
    const a = byLanes ? assignByLanes(cands) : assignIdentity(cands);
    updateTracking(a);

    const uR = taskU("R", a.R?.y), uL = taskU("L", a.L?.y);
    const uT = trial.kind === "dynamic" ? targetAt(state.target, tMs) : null;
    if (a.R) state.seenR++;
    if (a.L) state.seenL++;
    if (a.M) state.seenM++;
    if (cands.length >= 3) state.threeHands++;
    if (trial.kind === "calibration") {
      if (a.R) state.cal.R.push({ x: a.R.x, y: a.R.y, w: a.R.w, label: a.R.label, dir: a.R.dir });
      if (a.L) state.cal.L.push({ x: a.L.x, y: a.L.y, w: a.L.w, label: a.L.label, dir: a.L.dir });
    }
    if (trial.kind === "grip" && a.M) state.cal.M.push({ x: a.M.x, y: a.M.y });

    let setup = null;
    if (trial.kind === "setup") {
      setup = setupChecks(a);
      state.lastSetup = setup;
      if (setup.ok) {
        state.okSince = state.okSince ?? tMs;
        if (tMs - state.okSince >= SETUP.holdMs && !state.finished) { state.finished = true; state.setupOk = true; cueGood(); }
      } else state.okSince = null;
      if (tMs > SETUP.skipAfterSec * 1000) showSkipButton(state);
    }

    state.t.push(tMs);
    state.uR.push(uR ?? NaN);
    state.uL.push(uL ?? NaN);
    state.uT.push(uT ?? NaN);

    const c = [];
    for (const k of cands) c.push(round(k.x, 4), round(k.y, 4));
    return {
      rX: a.R?.x ?? null, rY: a.R?.y ?? null, lX: a.L?.x ?? null, lY: a.L?.y ?? null, mX: a.M?.x ?? null, mY: a.M?.y ?? null,
      rW: a.R?.w ?? null, lW: a.L?.w ?? null,
      uR, uL, uT,
      iR: a.R ? a.R.i : -1, iL: a.L ? a.L.i : -1, iM: a.M ? a.M.i : -1,
      n: cands.length, c,
      ...(setup ? { ok: setup.ok ? 1 : 0 } : {}),
    };
  },

  draw(ctx, { derived = {}, state, trial, canvas, tMs, setReadout }) {
    setPhaseLabel(trial);
    if (trial.kind === "instruction") return;
    if (trial.kind === "dynamic") {
      drawMoverDisplay(ctx, canvas, state, tMs, derived);
      setReadout?.(statusLine(derived, false));
      return;
    }
    drawCameraGuides(ctx, canvas, derived, trial.kind === "setup");
    if (trial.kind === "setup" && state.lastSetup) setReadout?.(setupReadout(state.lastSetup));
    else setReadout?.(statusLine(derived, trial.kind === "grip"));
  },

  onTrialEnd({ trial, state }) {
    if (trial.kind === "instruction") {
      state.restoreTracker?.();
      hidePage();
      return { readSec: round((Date.now() - state.startedAt) / 1000, 1), ...(state.spoken ? { speechPlayed: state.spoken } : {}) };
    }
    hidePage();
    if (typeof document !== "undefined") document.body.classList.remove("ep-hide-timer");
    const n = Math.max(1, state.frames);
    const out = {
      detectFeelerRight: round(state.seenR / n, 3),
      detectFeelerLeft: round(state.seenL / n, 3),
      detectMover: round(state.seenM / n, 3),
      threeHandsFraction: round(state.threeHands / n, 3),
    };

    if (trial.kind === "setup") {
      const s = state.lastSetup;
      return { ...out, setupOk: !!state.setupOk, setupOverridden: !!state.overridden,
               setupSec: round((state.t.at(-1) ?? 0) / 1000, 1), setupDistance: s?.distance ?? null, setupHeight: s?.height ?? null,
               setupPalmWidth: round(s?.w, 4) };
    }

    cueStop();
    if (trial.kind === "calibration") {
      const issues = [], warnings = [], res = {};
      for (const role of ["R", "L"]) {
        const pts = state.cal[role];
        const ys = pts.map((p) => p.y), xs = pts.map((p) => p.x), ws = pts.map((p) => p.w);
        const p5 = quantile(ys, 0.05), p95 = quantile(ys, 0.95);
        const lo = Math.max(p5, SAFE_Y.min), hi = Math.min(p95, SAFE_Y.max);   // targets stay well inside the image
        res[role] = {
          cx: round(quantile(xs, 0.5), 4), cy: round((lo + hi) / 2, 4), half: round(Math.max(0, hi - lo) / 2, 4),
          yMin: round(p5, 4), yMax: round(p95, 4), widthMedian: round(quantile(ws, 0.5), 4),
          yWidthCorr: pearson(ys, ws),       // + when hands lower and grow together (tilting, not upright)
          detection: round(pts.length / n, 3), label: mode(pts.map((p) => p.label)), dir: meanDirection(pts.map((p) => p.dir)),
        };
        const name = role === "R" ? "right" : "left";
        if (res[role].detection < CAL_MIN_DETECTION) issues.push(`${name}_hand_not_tracked`);
        else if (!(res[role].half >= CAL_MIN_HALF_RANGE)) issues.push(`${name}_hand_range_too_small`);
        else if (res[role].yMin < 0.03 || res[role].yMax > 0.97) issues.push(`${name}_hand_left_the_frame`);
        if (res[role].yWidthCorr !== null && res[role].yWidthCorr < 0.3) warnings.push(`${name}_hand_may_reach_upright`);
      }
      if (!issues.length && !(res.R.cx < res.L.cx)) issues.push("hands_on_unexpected_sides");
      const ok = issues.length === 0;
      if (ok) { calib.R = res.R; calib.L = res.L; calib.done = true; }
      return { ...out, calibrationOk: ok, calibrationIssues: issues, calibrationWarnings: warnings, calRight: res.R, calLeft: res.L };
    }

    if (trial.kind === "grip") {
      const gripOk = out.detectFeelerRight >= GRIP_MIN_DETECTION && out.detectFeelerLeft >= GRIP_MIN_DETECTION;
      const pts = state.cal.M;
      const moverHome = pts.length >= 0.5 * n
        ? { x: round(quantile(pts.map((p) => p.x), 0.5), 4), y: round(quantile(pts.map((p) => p.y), 0.5), 4) } : null;
      if (gripOk) calib.M = moverHome;
      return { ...out, gripOk, moverHome };
    }

    const skip = trial.analysisSkipStartMs ?? 0;
    const lag = liveLag(state.t, state.uR, state.uL, skip);
    out.livePeakR = lag.peakR;
    out.liveLagMs = lag.lagMs;
    out.identityJumpsRight = countJumps(state.uR);
    out.identityJumpsLeft = countJumps(state.uL);
    let s = 0, k = 0;
    state.t.forEach((t, i) => {
      if (t < Math.max(skip, TARGET_HOLD_START_MS)) return;
      const e = state.uR[i] - state.uT[i];
      if (Number.isFinite(e)) { s += e * e; k++; }
    });
    out.liveMoverRmse = k ? round(Math.sqrt(s / k), 4) : null;
    return out;
  },
};

/* For tests only; the runner uses the default export. */
export const __test = {
  calib, trackState, makeCandidates, assignIdentity, assignByLanes, updateTracking, resetTracking, taskU,
  generateTrajectory, targetAt, liveLag, buildTrials, setupChecks, PAGES, SETUP, TRAJECTORY, arm, moverArm, showPage,
};
