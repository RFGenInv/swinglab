import type { Bats, CameraView, KeyIdx, Metrics, PoseFrame } from './types';

type V = { x: number; y: number; z: number };
type Series = V[][]; // [frame][landmark]

const NOSE = 0;

export interface Side {
  sh: number; el: number; wr: number; hip: number; kn: number; an: number; he: number; ft: number;
}
const LEFT: Side = { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27, he: 29, ft: 31 };
const RIGHT: Side = { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28, he: 30, ft: 32 };

/** A right-handed hitter's front (pitcher-side) is his left side. */
export function sidesFor(bats: Bats) {
  return bats === 'R' ? { front: LEFT, rear: RIGHT } : { front: RIGHT, rear: LEFT };
}

// ---------- small math helpers ----------
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mid = (a: V, b: V): V => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const len2 = (a: V) => Math.hypot(a.x, a.y);
const len3 = (a: V) => Math.hypot(a.x, a.y, a.z);
const deg = (r: number) => (r * 180) / Math.PI;

function median(a: number[]) {
  const s = a.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!s.length) return NaN;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function percentile(a: number[], p: number) {
  const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!s.length) return NaN;
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}
function angle3(a: V, b: V, c: V) {
  const u = sub(a, b);
  const w = sub(c, b);
  const d = (u.x * w.x + u.y * w.y + u.z * w.z) / (len3(u) * len3(w) || 1);
  return deg(Math.acos(Math.max(-1, Math.min(1, d))));
}
function argmax(f: (i: number) => number, from: number, to: number) {
  let best = from;
  let bv = -Infinity;
  for (let i = from; i <= to; i++) {
    const v = f(i);
    if (v > bv) {
      bv = v;
      best = i;
    }
  }
  return best;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// ---------- prepare landmark series ----------

/** Fills frames where the body wasn't found (by interpolation) and lightly smooths jitter. */
function prep(frames: PoseFrame[], key: 'lm' | 'w', W: number, H: number): Series | null {
  const n = frames.length;
  const valid = frames.map((f) => !!f[key]);
  const idx = valid.map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0);
  if (idx.length < Math.max(3, n * 0.4)) return null;
  const sx = key === 'lm' ? W : 1;
  const sy = key === 'lm' ? H : 1;
  const raw: Series = [];
  for (let i = 0; i < n; i++) {
    let a = -1;
    let b = -1;
    for (const j of idx) {
      if (j <= i) a = j;
      if (j >= i) {
        b = j;
        break;
      }
    }
    if (a < 0) a = b;
    if (b < 0) b = a;
    const pa = frames[a][key]!;
    const pb = frames[b][key]!;
    const k = a === b ? 0 : (i - a) / (b - a);
    raw.push(
      pa.map((p, m) => ({
        x: (p.x + (pb[m].x - p.x) * k) * sx,
        y: (p.y + (pb[m].y - p.y) * k) * sy,
        z: (p.z + (pb[m].z - p.z) * k) * sx,
      })),
    );
  }
  // 3-frame moving average
  return raw.map((fr, i) =>
    fr.map((_, m) => {
      const a = raw[Math.max(0, i - 1)][m];
      const b = raw[i][m];
      const c = raw[Math.min(n - 1, i + 1)][m];
      return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
    }),
  );
}

function handSpeed(P: Series, t: number[]) {
  const n = P.length;
  const hands = P.map((f) => mid(f[15], f[16]));
  const s = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const dt = t[i + 1] - t[i - 1] || 1e-3;
    s[i] = len2(sub(hands[i + 1], hands[i - 1])) / dt;
  }
  if (n > 1) {
    s[0] = s[1];
    s[n - 1] = s[n - 2];
  }
  return s;
}

// ---------- swing analysis ----------

export interface SwingAnalysis {
  keys: KeyIdx;
  metrics: Metrics;
  dir: number; // +1 if the pitcher is to the right side of the picture
  P: Series; // image-space landmarks in video pixels (smoothed)
  ok: boolean;
}

export interface Ctx {
  frames: PoseFrame[];
  W: number;
  H: number;
  view: CameraView;
  bats: Bats;
  heightIn: number;
}

export function analyzeSwing(ctx: Ctx, override?: Partial<KeyIdx>): SwingAnalysis {
  const { frames, W, H, view, bats } = ctx;
  const P = prep(frames, 'lm', W, H);
  if (!P) throw new Error("Couldn't find the hitter in enough frames. Make sure his whole body is in the shot.");
  const Wd = prep(frames, 'w', 1, 1) ?? P;
  const t = frames.map((f) => f.t);
  const n = P.length;
  const { front, rear } = sidesFor(bats);

  // Which way is the pitcher (left or right of the picture)?
  const firstThird = Array.from({ length: Math.max(1, Math.floor(n / 3)) }, (_, i) => i);
  const spread = median(firstThird.map((i) => P[i][front.an].x - P[i][rear.an].x));
  let dir = Math.sign(spread);
  if (!dir || Math.abs(spread) < 0.01 * W) dir = (view === 'open') === (bats === 'R') ? 1 : -1;

  // Contact ≈ fastest hands
  const speed = handSpeed(P, t);
  let contact = argmax((i) => speed[i], Math.min(1, n - 1), Math.max(0, n - 2));

  // Body size in pixels while standing tall (nose to heels), used for the inch scale
  const bodyPxAt = (i: number) => mid(P[i][29], P[i][30]).y - P[i][NOSE].y;

  // Foot strike: front foot comes back down (or stops moving) before contact
  const footY = (i: number) => Math.max(P[i][front.he].y, P[i][front.ft].y);
  const preC = Array.from({ length: contact + 1 }, (_, i) => i);
  const bodyPx = median(preC.map(bodyPxAt));
  const ground = percentile(preC.map(footY), 0.9);
  const tol = 0.025 * (bodyPx || H * 0.5);
  let lastLift = -1;
  for (let i = 0; i <= contact; i++) if (footY(i) < ground - tol * 1.6) lastLift = i;
  let strike: number;
  if (lastLift >= 0) {
    strike = lastLift + 1;
    for (let i = lastLift + 1; i <= contact; i++) {
      if (footY(i) >= ground - tol) {
        strike = i;
        break;
      }
    }
  } else {
    const fx0 = P[0][front.an].x;
    const moved = preC.map((i) => Math.abs(P[i][front.an].x - fx0));
    const maxMove = Math.max(...moved);
    if (maxMove > 0.03 * (bodyPx || H * 0.5)) {
      strike = moved.findIndex((m) => m >= 0.9 * maxMove);
    } else {
      strike = Math.round(contact * 0.7); // no visible stride — best guess
    }
  }
  strike = clamp(strike, 0, Math.max(0, contact - 1));

  // Load: hands farthest from the front shoulder before foot strike
  const hands = (i: number) => mid(P[i][15], P[i][16]);
  let load = argmax((i) => len2(sub(hands(i), P[i][front.sh])), 0, strike);

  // Extension: hands farthest from the rear shoulder shortly after contact
  const extEnd = Math.min(n - 1, contact + Math.max(3, Math.round((contact - strike) * 0.7)));
  let ext = contact < n - 1 ? argmax((i) => len2(sub(hands(i), P[i][rear.sh])), contact + 1, extEnd) : contact;

  if (override) {
    load = clamp(override.load ?? load, 0, n - 1);
    strike = clamp(override.strike ?? strike, 0, n - 1);
    contact = clamp(override.contact ?? contact, 0, n - 1);
    ext = clamp(override.ext ?? ext, 0, n - 1);
  }
  const keys: KeyIdx = { load, strike, contact, ext };

  // Inch scale: kid's height ≈ nose-to-heel distance / 0.86 when standing in his stance
  const stancePx = median(Array.from({ length: strike + 1 }, (_, i) => bodyPxAt(i)));
  const inchesPerPx = stancePx > 10 ? (ctx.heightIn * 0.86) / stancePx : NaN;

  const metrics: Metrics = { view, inchesPerPx };
  const r1 = (x: number) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : undefined);
  const r0 = (x: number) => (Number.isFinite(x) ? Math.round(x) : undefined);

  // 3D (world) measurements — work from either camera angle
  const knee = (i: number) => angle3(Wd[i][front.hip], Wd[i][front.kn], Wd[i][front.an]);
  metrics.frontKneeStrike = r0(knee(strike));
  metrics.frontKneeContact = r0(knee(contact));
  metrics.kneeBraceChange = r0(knee(contact) - knee(strike));

  const lineAng = (a: V, b: V) => Math.atan2(b.z - a.z, b.x - a.x);
  let sep = 0;
  for (let i = Math.min(load, contact); i <= Math.max(load, contact); i++) {
    let d = deg(lineAng(Wd[i][rear.sh], Wd[i][front.sh]) - lineAng(Wd[i][rear.hip], Wd[i][front.hip]));
    d = ((d + 540) % 360) - 180;
    sep = Math.max(sep, Math.abs(d));
  }
  metrics.hipShoulderSepMax = r0(Math.min(sep, 90));

  metrics.rearHeelRiseIn = r1((P[load][rear.he].y - P[contact][rear.he].y) * inchesPerPx);

  if (view === 'open') {
    metrics.headDriftIn = r1(dir * (P[contact][NOSE].x - P[strike][NOSE].x) * inchesPerPx);
    metrics.headDropIn = r1((P[contact][NOSE].y - P[strike][NOSE].y) * inchesPerPx);
  } else {
    const sv = sub(Wd[contact][rear.sh], Wd[contact][front.sh]);
    metrics.shoulderTiltContact = r0(deg(Math.atan2(sv.y, Math.hypot(sv.x, sv.z))));
    const spine = sub(mid(Wd[contact][11], Wd[contact][12]), mid(Wd[contact][23], Wd[contact][24]));
    metrics.spineTiltContact = r0(deg(Math.acos(clamp(-spine.y / (len3(spine) || 1), -1, 1))));
    const gap = (i: number) => Math.abs(hands(i).x - P[i][rear.sh].x);
    const midDown = Math.round((strike + contact) / 2);
    metrics.handsToShoulderStrikeIn = r1(gap(strike) * inchesPerPx);
    metrics.castIn = r1((gap(midDown) - gap(strike)) * inchesPerPx);
  }

  return { keys, metrics, dir, P, ok: true };
}

// ---------- multi-swing cage splitter ----------

export interface SwingWindow {
  start: number;
  end: number;
  peak: number;
}

export function findSwings(frames: PoseFrame[], W: number, H: number, duration: number): SwingWindow[] {
  const P = prep(frames, 'lm', W, H);
  if (!P) return [];
  const t = frames.map((f) => f.t);
  const n = P.length;
  const raw = handSpeed(P, t);
  const s = raw.map((_, i) => {
    let sum = 0;
    let c = 0;
    for (let j = i - 2; j <= i + 2; j++) if (j >= 0 && j < n) { sum += raw[j]; c++; }
    return sum / c;
  });
  const max = Math.max(...s);
  const med = median(s);
  const thresh = Math.max(0.35 * max, 3 * med);
  const minGap = Math.max(0.8, duration / 45);

  const cands = s
    .map((v, i) => ({ v, i }))
    .filter(({ v, i }) => v >= thresh && v >= (s[i - 1] ?? 0) && v >= (s[i + 1] ?? 0))
    .sort((a, b) => b.v - a.v);
  const peaks: number[] = [];
  for (const c of cands) if (peaks.every((p) => Math.abs(t[p] - t[c.i]) >= minGap)) peaks.push(c.i);
  peaks.sort((a, b) => a - b);

  return peaks.map((p, k) => {
    let a = p;
    while (a > 0 && s[a] > s[p] / 2) a--;
    let b = p;
    while (b < n - 1 && s[b] > s[p] / 2) b++;
    const w = Math.max(0.05, t[b] - t[a]);
    const prevMid = k > 0 ? (t[peaks[k - 1]] + t[p]) / 2 : 0;
    const nextMid = k < peaks.length - 1 ? (t[peaks[k + 1]] + t[p]) / 2 : duration;
    return {
      start: Math.max(prevMid, t[p] - clamp(8 * w, 0.8, 6)),
      end: Math.min(nextMid, t[p] + clamp(4 * w, 0.5, 3)),
      peak: t[p],
    };
  });
}
