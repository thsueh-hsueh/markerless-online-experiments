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

/* Random walk (V18 algorithm). Units: fraction of the calibrated half-range. */
const TRAJECTORY = {
  bound: 0.70, stepSd: 0.05, maxStep: 0.09,
  knotMs: 77, smoothSigmaMs: 550, sampleHz: 60,
};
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
const ON_TARGET_TOLERANCE = 0.12;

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
const BASE_GATE = 0.08, GATE_GROWTH = 0.02, GATE_MAX = 0.25;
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
 * Animated pictures (SVG + CSS), side view from the Feeler's right
 * ---------------------------------------------------------------------------*/
const C = { feeler: "#fbbf24", copy: "#fde68a", mover: "#7ab8ff", body: "#cbd5e1", table: "#475569", laptop: "#94a3b8", bad: "#f87171", ok: "#4ade80" };
const E = { x: 186, y: 196 };   // elbow on the table
const ARM = 108;                // elbow to palm, drawing units

function polar(deg, r) { const a = (deg * Math.PI) / 180; return { x: E.x + r * Math.sin(a), y: E.y - r * Math.cos(a) }; }

function forearm({ cls, color, dashed = false, mover = false, opacity = 1 }) {
  const hand = `<ellipse cx="${E.x}" cy="${E.y - ARM - 10}" rx="9" ry="13" fill="${dashed ? "none" : color}" stroke="${color}" stroke-width="${dashed ? 3 : 0}" ${dashed ? 'stroke-dasharray="5 4"' : ""}/>`;
  const bar = `<line x1="${E.x}" y1="${E.y}" x2="${E.x}" y2="${E.y - ARM}" stroke="${color}" stroke-width="${dashed ? 3 : 15}" stroke-linecap="round" ${dashed ? 'stroke-dasharray="6 5"' : ""}/>`;
  const grip = mover ? `<rect x="${E.x - 14}" y="${E.y - 70}" width="28" height="28" rx="10" fill="${C.mover}" stroke="#0f1115" stroke-width="2"/>
      <circle cx="${E.x - 12}" cy="${E.y - 74}" r="6" fill="${C.mover}" stroke="#0f1115" stroke-width="2"/>` : "";
  return `<g class="${cls}" opacity="${opacity}">${bar}${hand}${grip}</g>`;
}

function sideScene({ anim = "ep-swing", mover = false, copy = false, blindfold = false, eyesClosed = false,
                     range = true, noUpright = false, camera = false, staticDeg = null } = {}) {
  const a30 = polar(30, 128), a70 = polar(70, 128);
  const n1 = polar(-6, 128), n2 = polar(18, 128);
  const eye = blindfold
    ? `<rect x="114" y="52" width="36" height="9" rx="3" fill="#111827"/>`
    : eyesClosed ? `<path d="M 131 57 q 5 4 10 0" stroke="#0f1115" stroke-width="2" fill="none"/>`
                 : `<circle cx="137" cy="56" r="2.6" fill="#0f1115"/>`;
  const armCls = staticDeg === null ? anim : "";
  const staticStyle = staticDeg === null ? "" : `style="transform: rotate(${staticDeg}deg)"`;
  const fov = camera
    ? `<path d="M 402 104 L 250 60 M 402 104 L 250 190" stroke="${C.ok}" stroke-width="1.5" stroke-dasharray="4 4" fill="none" opacity="0.8"/>`
    : "";
  return `<svg class="ep-svg" viewBox="0 0 480 260" role="img" aria-hidden="true">
    ${noUpright ? `<path d="M ${E.x} ${E.y} L ${n1.x} ${n1.y} A 128 128 0 0 1 ${n2.x} ${n2.y} Z" fill="${C.bad}" fill-opacity="0.22" stroke="${C.bad}" stroke-width="2" stroke-dasharray="5 5"/>
      <text x="${E.x + 14}" y="${E.y - 136}" fill="${C.bad}" font-size="22" font-weight="700">&#10007;</text>` : ""}
    ${range ? `<path d="M ${a30.x} ${a30.y} A 128 128 0 0 1 ${a70.x} ${a70.y}" stroke="#94a3b8" stroke-width="3" stroke-dasharray="7 6" fill="none"/>` : ""}
    <rect x="150" y="200" width="310" height="10" rx="2" fill="${C.table}"/>
    <rect x="372" y="194" width="88" height="6" rx="2" fill="${C.laptop}"/>
    <line x1="380" y1="194" x2="398" y2="98" stroke="${C.laptop}" stroke-width="7" stroke-linecap="round"/>
    <circle cx="398" cy="104" r="3.5" fill="${C.ok}"/>
    ${fov}
    <circle cx="128" cy="58" r="21" fill="${C.body}"/>${eye}
    <rect x="106" y="84" width="40" height="114" rx="15" fill="${C.body}"/>
    <rect x="92" y="196" width="66" height="10" rx="3" fill="${C.table}" opacity="0.6"/>
    ${copy ? `<g class="ep-arm ${armCls} ep-lag" ${staticStyle}>${forearm({ cls: "", color: C.copy, dashed: true })}</g>` : ""}
    <line x1="140" y1="104" x2="${E.x - 4}" y2="${E.y - 2}" stroke="${C.feeler}" stroke-width="15" stroke-linecap="round"/>
    <g class="ep-arm ${armCls}" ${staticStyle}>${forearm({ cls: "", color: C.feeler, mover })}</g>
    <circle cx="${E.x}" cy="${E.y}" r="8" fill="${C.feeler}"/>
  </svg>`;
}

/* A small mock of the Mover's screen: ring moves, dot follows. */
function screenMock() {
  return `<svg class="ep-svg ep-mock" viewBox="0 0 200 260" role="img" aria-hidden="true">
    <rect x="10" y="10" width="180" height="240" rx="14" fill="#0b1220" stroke="#334155" stroke-width="3"/>
    <line x1="70" y1="45" x2="70" y2="215" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
    <g class="ep-ring"><path class="ep-trail" d="M 70 130 C 100 90, 130 170, 175 120" stroke="${C.mover}" stroke-width="3" fill="none" opacity="0.55"/>
      <circle cx="70" cy="130" r="17" fill="none" stroke="${C.mover}" stroke-width="5"/></g>
    <g class="ep-dot"><circle cx="70" cy="130" r="8.5" fill="${C.ok}"/></g>
  </svg>`;
}

function soundRow() {
  const ticks = [0, 1, 2].map((k) => `<rect x="${12 + k * 16}" y="16" width="7" height="18" rx="2" fill="#e2e8f0"/>`).join("");
  return `<div class="ep-sounds">
    <div><svg viewBox="0 0 70 50" class="ep-snd">${ticks}</svg><span>ready</span></div>
    <div><svg viewBox="0 0 70 50" class="ep-snd"><rect x="8" y="16" width="54" height="18" rx="4" fill="${C.ok}"/></svg><span>go</span></div>
    <div><svg viewBox="0 0 70 50" class="ep-snd"><rect x="12" y="16" width="18" height="18" rx="3" fill="${C.bad}"/><rect x="38" y="16" width="18" height="18" rx="3" fill="${C.bad}"/></svg><span>stop</span></div>
  </div>`;
}

const STYLE = `
  @keyframes ep-swing { 0%,100% { transform: rotate(32deg); } 50% { transform: rotate(68deg); } }
  @keyframes ep-wander { 0% { transform: rotate(40deg); } 18% { transform: rotate(62deg); } 33% { transform: rotate(52deg); }
    52% { transform: rotate(68deg); } 70% { transform: rotate(36deg); } 85% { transform: rotate(48deg); } 100% { transform: rotate(40deg); } }
  @keyframes ep-ringmove { 0% { transform: translateY(0); } 18% { transform: translateY(55px); } 33% { transform: translateY(25px); }
    52% { transform: translateY(75px); } 70% { transform: translateY(-50px); } 85% { transform: translateY(-15px); } 100% { transform: translateY(0); } }
  .ep-arm { transform-box: view-box; transform-origin: ${E.x}px ${E.y}px; }
  .ep-swing { animation: ep-swing 3.2s ease-in-out infinite; }
  .ep-wander { animation: ep-wander 6s ease-in-out infinite; }
  .ep-lag { animation-delay: -5.6s; }   /* the copying arm trails the wander by 0.4 s */
  .ep-ring { animation: ep-ringmove 6s ease-in-out infinite; }
  .ep-dot { animation: ep-ringmove 6s ease-in-out infinite; animation-delay: -5.75s; }
  @media (prefers-reduced-motion: reduce) { .ep-swing, .ep-wander, .ep-ring, .ep-dot { animation: none; } }
  #ep-overlay { position: fixed; inset: 0; z-index: 100000; display: flex; align-items: center; justify-content: center;
    background: #0f1115; padding: 20px; box-sizing: border-box; overflow: auto; }
  #ep-overlay .ep-card { width: min(920px, 100%); color: #e8ecf3; text-align: center; }
  #ep-overlay .ep-step { color: #8fb4ff; font-size: 14px; letter-spacing: .14em; font-weight: 700; }
  #ep-overlay h2 { font-size: clamp(30px, 3.6vw, 44px); margin: 6px 0 10px; }
  #ep-overlay .ep-pics { display: flex; gap: 18px; justify-content: center; align-items: center; }
  #ep-overlay .ep-svg { width: min(560px, 62vw); height: auto; }
  #ep-overlay .ep-mock { width: min(210px, 24vw); }
  #ep-overlay .ep-cap { font-size: clamp(18px, 1.9vw, 23px); color: #cbd5e1; margin: 8px 0 4px; line-height: 1.4; }
  #ep-overlay .ep-cap b.f { color: ${C.feeler}; } #ep-overlay .ep-cap b.m { color: ${C.mover}; }
  #ep-overlay .ep-sounds { display: flex; gap: 28px; justify-content: center; margin: 8px 0 2px; color: #cbd5e1; font-size: 16px; }
  #ep-overlay .ep-sounds div { display: flex; flex-direction: column; align-items: center; }
  #ep-overlay .ep-snd { width: 70px; height: 50px; }
  #ep-overlay .ep-actions { display: flex; gap: 12px; justify-content: center; align-items: center; margin-top: 14px; }
  #ep-overlay .ep-actions button { height: 52px; margin: 0; box-sizing: border-box; }
  #ep-overlay .ep-actions button.primary { width: auto; min-width: 280px; }
  #ep-overlay .ep-speak { background: transparent; color: #e8ecf3; border: 1px solid #475569; border-radius: 12px;
    padding: 0 20px; font-size: 16px; cursor: pointer; }
  #ep-overlay .ep-speak:hover { border-color: #94a3b8; }
  body.ep-hide-timer #trial-timer { display: none; }
  #ep-overlay .ep-big { font-size: clamp(44px, 6vw, 72px); font-weight: 800; margin: 10px 0; color: #e8ecf3; }
  #ep-skip { position: fixed; right: 18px; bottom: 18px; z-index: 100001; }
  .ep-role-f { color: ${C.feeler}; font-weight: 800; } .ep-role-m { color: ${C.mover}; font-weight: 800; }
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
    step: 1, title: "Elbows down, forearms tilted", button: "Check my position",
    pics: () => sideScene({ anim: "ep-swing", noUpright: true, camera: true }),
    cap: `${FEELER}: keep the forearms tilted toward the screen, never upright.`,
  },
  instr_calibration: {
    step: 2, title: "Tilt both forearms ×3", button: "Start",
    pics: () => sideScene({ anim: "ep-swing" }),
    cap: `${FEELER}: slowly forward and back, both arms together.`,
  },
  instr_grip: {
    step: 3, title: "Mover's grip", button: "Check the grip",
    pics: () => sideScene({ mover: true, staticDeg: 50, range: false }),
    cap: `${MOVER}: left hand around the middle of the right forearm. Hold still.`,
  },
  instr_mover_practice: {
    step: 4, title: "Mover practice", button: "Start practice",
    pics: () => sideScene({ anim: "ep-wander", mover: true, eyesClosed: true }) + screenMock(),
    cap: `${MOVER}: keep the dot in the ring. ${FEELER}: eyes closed, right arm relaxed.`,
  },
  instr_practice: {
    step: 5, title: "Copy with the left arm", button: "Start practice", speech: true,
    pics: () => sideScene({ anim: "ep-wander", mover: true, copy: true, blindfold: true }),
    cap: `${FEELER}: cover your eyes, then copy with the left forearm.`,
    sounds: true,
  },
  instr_formal: {
    step: 6, title: "Main trials", button: "Start",
    pics: () => `<div class="ep-big">${FORMAL_TRIAL_COUNT} × ${FORMAL_DURATION_SEC} s</div>`,
    cap: `Rest between trials. ${MOVER} starts each one.`,
    sounds: true,
  },
};

function showPage(trial, state) {
  if (typeof document === "undefined") return;
  ensureStyle();
  document.getElementById("ep-overlay")?.remove();
  const p = PAGES[trial.page];
  const el = document.createElement("div");
  el.id = "ep-overlay";
  el.innerHTML = `<div class="ep-card">
      <div class="ep-step">STEP ${p.step} OF ${STEPS}</div>
      <h2>${p.title}</h2>
      <div class="ep-pics">${p.pics()}</div>
      <div class="ep-cap">${p.cap}</div>
      ${p.sounds ? soundRow() : ""}
      <div class="ep-actions">
        ${p.speech ? `<button type="button" class="ep-speak">&#128264; Play for the Feeler</button>` : ""}
        <button class="primary ep-next" type="button">${p.button}</button>
      </div></div>`;
  el.querySelector(".ep-next").addEventListener("click", () => { state.finished = true; }, { once: true });
  el.querySelector(".ep-speak")?.addEventListener("click", () => { state.spoken = (state.spoken ?? 0) + 1; speak(FEELER_SCRIPT); });
  document.body.appendChild(el);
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
    prompt: "MOVER: keep the dot inside the ring",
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

  const uT = d.uT ?? 0;
  ctx.strokeStyle = C.mover;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(trackX, sy(uT), 24, 0, Math.PI * 2); ctx.stroke();
  if (Number.isFinite(d.uR)) {
    ctx.fillStyle = Math.abs(d.uR - uT) <= ON_TARGET_TOLERANCE ? C.ok : "#f59e0b";
    ctx.beginPath(); ctx.arc(trackX, sy(d.uR), 12, 0, Math.PI * 2); ctx.fill();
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
        res[role] = {
          cx: round(quantile(xs, 0.5), 4), cy: round((p5 + p95) / 2, 4), half: round((p95 - p5) / 2, 4),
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
  generateTrajectory, targetAt, liveLag, buildTrials, setupChecks, PAGES, sideScene, SETUP,
};
