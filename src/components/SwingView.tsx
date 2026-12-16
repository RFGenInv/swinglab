import { useEffect, useMemo, useRef, useState } from 'react';
import type { CameraView, ClipMode, CoachResult, KeyIdx, PoseFrame, SensorLog, Session } from '../lib/types';
import { KEY_LABELS } from '../lib/types';
import { analyzeSwing, sidesFor, type SwingAnalysis } from '../lib/analysis';
import { drawDriftLines, drawSkeleton } from '../lib/draw';
import { canvasToJpeg, grab, seek, type VideoQueue } from '../lib/video';
import { getCoaching } from '../lib/gemini';
import { loadLastSensor, saveLastSensor, type AppSettings } from '../lib/settings';
import { newId, requestPersistence, saveSession } from '../lib/db';
import SensorForm from './SensorForm';
import MetricsPanel from './MetricsPanel';
import CoachCard from './CoachCard';
import { BigButton } from './ui';

const KEY_NAMES: (keyof KeyIdx)[] = ['load', 'strike', 'contact', 'ext'];

interface Props {
  url: string;
  grabber: HTMLVideoElement;
  queue: VideoQueue;
  frames: PoseFrame[];
  W: number;
  H: number;
  view: CameraView;
  clipMode: ClipMode;
  swingNumber?: number;
  fileName: string;
  win: { start: number; end: number };
  settings: AppSettings;
  onOpenSettings: () => void;
}

/** Draws skeleton (+ open-side head lines) onto a canvas showing frame `idx`. */
function paintOverlay(
  ctx: CanvasRenderingContext2D,
  a: SwingAnalysis,
  idx: number,
  s: number,
  view: CameraView,
  bats: AppSettings['bats'],
) {
  drawSkeleton(ctx, a.P[idx], s, bats);
  if (view !== 'open') return;
  const { front } = sidesFor(bats);
  const k = a.keys;
  if (idx >= k.strike) {
    drawDriftLines(
      ctx,
      s,
      a.P[k.strike][0].x,
      a.P[k.strike][front.kn].x,
      idx >= k.contact ? a.P[k.contact][0].x : null,
      a.metrics.headDriftIn,
    );
  }
}

export default function SwingView(p: Props) {
  const [override, setOverride] = useState<Partial<KeyIdx>>({});
  const [sel, setSel] = useState(2);
  const [sensor, setSensor] = useState<SensorLog>(loadLastSensor);
  const [keyImgs, setKeyImgs] = useState<{ raw: string; thumb: string }[]>([]);
  const [coach, setCoach] = useState<CoachResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const sessionId = useRef<string | null>(null);

  const result = useMemo(() => {
    try {
      return {
        a: analyzeSwing(
          { frames: p.frames, W: p.W, H: p.H, view: p.view, bats: p.settings.bats, heightIn: p.settings.heightIn },
          override,
        ),
        error: '',
      };
    } catch (e) {
      return { a: null, error: (e as Error).message };
    }
  }, [p.frames, p.W, p.H, p.view, p.settings.bats, p.settings.heightIn, override]);
  const a = result.a;

  // ----- keyframe images -----
  useEffect(() => {
    if (!a) return;
    let alive = true;
    p.queue(async () => {
      const out: { raw: string; thumb: string }[] = [];
      const thumbC = document.createElement('canvas');
      for (const name of KEY_NAMES) {
        const idx = a.keys[name];
        await seek(p.grabber, p.frames[idx].t);
        const raw = grab(p.grabber, 768);
        const rawJpeg = canvasToJpeg(raw, 0.82);
        grab(p.grabber, 360, thumbC);
        const ctx = thumbC.getContext('2d')!;
        paintOverlay(ctx, a, idx, thumbC.width / p.W, p.view, p.settings.bats);
        out.push({ raw: rawJpeg, thumb: canvasToJpeg(thumbC, 0.72) });
      }
      return out;
    }).then((imgs) => alive && setKeyImgs(imgs));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, p.grabber, p.queue, p.frames, p.W, p.view, p.settings.bats]);

  // ----- video player with live overlay -----
  const vidRef = useRef<HTMLVideoElement>(null);
  const canRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(0.25);
  const [now, setNow] = useState(p.win.start);

  useEffect(() => {
    const v = vidRef.current;
    if (v) v.currentTime = p.win.start + 0.001;
  }, [p.win.start, p.url]);

  useEffect(() => {
    const v = vidRef.current;
    if (v) v.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    let raf = 0;
    let lastT = -1;
    let lastW = -1;
    let lastH = -1;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const v = vidRef.current;
      const c = canRef.current;
      if (!v || !c || !a) return;
      if (!v.paused && (v.currentTime > p.win.end || v.currentTime < p.win.start - 0.05)) v.currentTime = p.win.start;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(v.clientWidth * dpr);
      const h = Math.round(v.clientHeight * dpr);
      if (v.currentTime === lastT && w === lastW && h === lastH) return;
      lastT = v.currentTime;
      lastW = w;
      lastH = h;
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      // nearest analyzed frame
      let idx = 0;
      let best = Infinity;
      for (let i = 0; i < p.frames.length; i++) {
        const d = Math.abs(p.frames[i].t - v.currentTime);
        if (d < best) {
          best = d;
          idx = i;
        }
      }
      paintOverlay(ctx, a, idx, w / p.W, p.view, p.settings.bats);
      setNow(v.currentTime);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [a, p.frames, p.W, p.view, p.settings.bats, p.win.start, p.win.end]);

  const jumpTo = (t: number) => {
    const v = vidRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = t;
  };

  const togglePlay = () => {
    const v = vidRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime >= p.win.end - 0.02) v.currentTime = p.win.start;
      v.playbackRate = rate;
      v.play().catch(() => {});
    } else v.pause();
  };

  const nudge = (delta: number) => {
    if (!a) return;
    const name = KEY_NAMES[sel];
    const cur = a.keys[name];
    const next = Math.max(0, Math.min(p.frames.length - 1, cur + delta));
    setOverride({ ...a.keys, [name]: next });
    jumpTo(p.frames[next].t);
  };

  // ----- save + coach -----
  async function buildSession(withCoach?: CoachResult): Promise<Session> {
    return {
      id: sessionId.current ?? (sessionId.current = newId()),
      createdAt: Date.now(),
      fileName: p.fileName,
      view: p.view,
      clipMode: p.clipMode,
      swingNumber: p.swingNumber,
      sensor,
      metrics: a!.metrics,
      keyframes: keyImgs.map((k, i) => ({ label: KEY_LABELS[i], thumb: k.thumb })),
      coach: withCoach,
      model: withCoach ? p.settings.model : undefined,
    };
  }

  async function saveOnly() {
    saveLastSensor(sensor);
    await saveSession(await buildSession(coach ?? undefined));
    requestPersistence();
    setStatus('saved');
  }

  async function analyze() {
    if (!a) return;
    if (!p.settings.apiKey) {
      p.onOpenSettings();
      return;
    }
    setErr('');
    setStatus('sending');
    saveLastSensor(sensor);
    try {
      await saveSession(await buildSession());
      requestPersistence();
      // extra in-between frames from load → extension for Gemini
      const extra = await p.queue(async () => {
        const out: string[] = [];
        const t0 = p.frames[a.keys.load].t;
        const t1 = p.frames[Math.min(p.frames.length - 1, a.keys.ext + 2)].t;
        const keyTimes = KEY_NAMES.map((k) => p.frames[a.keys[k]].t);
        for (let i = 1; i <= 8; i++) {
          const t = t0 + ((t1 - t0) * i) / 9;
          if (keyTimes.some((kt) => Math.abs(kt - t) < 0.005)) continue;
          await seek(p.grabber, t);
          out.push(canvasToJpeg(grab(p.grabber, 512), 0.78));
        }
        return out;
      });
      const r = await getCoaching({
        settings: p.settings,
        keyframes: keyImgs.map((k, i) => ({ label: KEY_LABELS[i], jpeg: k.raw })),
        extraFrames: extra,
        metrics: a.metrics,
        sensor,
      });
      setCoach(r);
      await saveSession(await buildSession(r));
      setStatus('saved');
    } catch (e) {
      setErr((e as Error).message);
      setStatus('error');
    }
  }

  if (!a) {
    return <div className="rounded-2xl border-2 border-bad bg-white p-4 font-bold text-bad">{result.error}</div>;
  }

  const keyTimes = KEY_NAMES.map((k) => p.frames[a.keys[k]].t);

  return (
    <div className="space-y-4">
      {/* Player */}
      <div className="overflow-hidden rounded-2xl border-2 border-ink bg-black">
        <div className="relative">
          <video
            ref={vidRef}
            src={p.url}
            playsInline
            muted
            preload="auto"
            className="block max-h-[62vh] w-full object-contain"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
          <canvas ref={canRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        <div className="space-y-2 bg-ink p-3 text-white">
          <input
            type="range"
            min={p.win.start}
            max={p.win.end}
            step={0.001}
            value={now}
            onChange={(e) => jumpTo(parseFloat(e.target.value))}
            className="w-full accent-[#ff6a00]"
          />
          <div className="flex items-center gap-2">
            <button type="button" onClick={togglePlay} className="tap w-16 rounded-xl bg-hit py-2.5 text-lg font-black text-ink">
              {playing ? '❚❚' : '▶'}
            </button>
            {[1, 0.5, 0.25].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRate(r)}
                className={`tap flex-1 rounded-xl py-2.5 text-sm font-extrabold ${rate === r ? 'bg-white text-ink' : 'bg-white/15'}`}
              >
                {r === 1 ? '1×' : r === 0.5 ? '½×' : '¼×'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Keyframe strip */}
      <div>
        <div className="mb-2 flex items-end justify-between">
          <div className="text-base font-extrabold">4-Frame Strip</div>
          <div className="text-[12px] font-semibold text-ink/60">Tap a frame, then fine-tune it</div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {KEY_LABELS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setSel(i);
                jumpTo(keyTimes[i]);
              }}
              className={`tap overflow-hidden rounded-xl border-[3px] bg-black text-left ${sel === i ? 'border-hit' : 'border-ink'}`}
            >
              {keyImgs[i] ? (
                <img src={keyImgs[i].thumb} alt={label} className="aspect-[3/4] w-full object-cover" />
              ) : (
                <div className="aspect-[3/4] w-full animate-pulse bg-ink/40" />
              )}
              <div className={`px-1 py-1 text-center text-[11px] font-extrabold ${sel === i ? 'bg-hit text-ink' : 'bg-ink text-white'}`}>
                {i + 1}. {label}
              </div>
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => nudge(-1)} className="tap rounded-xl border-2 border-ink bg-white px-4 py-2.5 font-black">
            ◀ 1
          </button>
          <div className="flex-1 text-center text-sm font-bold">
            Adjust <span className="text-hit">{KEY_LABELS[sel]}</span>
          </div>
          <button type="button" onClick={() => nudge(1)} className="tap rounded-xl border-2 border-ink bg-white px-4 py-2.5 font-black">
            1 ▶
          </button>
        </div>
      </div>

      <MetricsPanel m={a.metrics} />

      <SensorForm value={sensor} onChange={setSensor} />

      {!coach && (
        <div className="space-y-2">
          <BigButton onClick={analyze} disabled={status === 'sending' || keyImgs.length < 4}>
            {status === 'sending' ? 'Coach is thinking… (up to ~1 min)' : p.settings.apiKey ? '⚾ Analyze Swing' : 'Add Gemini key to Analyze'}
          </BigButton>
          {status !== 'sending' && (
            <BigButton tone="plain" onClick={saveOnly} disabled={keyImgs.length < 4 || status === 'saved'}>
              {status === 'saved' ? 'Saved ✓' : 'Save without AI coach'}
            </BigButton>
          )}
          {err && <div className="whitespace-pre-line rounded-xl border-2 border-bad bg-white p-3 text-sm font-bold text-bad">{err}</div>}
        </div>
      )}

      {coach && (
        <>
          <CoachCard r={coach} />
          <div className="text-center text-sm font-bold text-go">Saved to Progress ✓</div>
        </>
      )}
    </div>
  );
}
