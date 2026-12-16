import { useEffect, useRef, useState } from 'react';
import type { CameraView, ClipMode, PoseFrame } from '../lib/types';
import type { AppSettings } from '../lib/settings';
import { loadVideo, makeQueue, seek, grab, canvasToJpeg, type VideoQueue } from '../lib/video';
import { detectAt, evenTimes, getLandmarker } from '../lib/pose';
import { findSwings, type SwingWindow } from '../lib/analysis';
import SwingView from './SwingView';
import { BigButton, ProgressBar, Segmented } from './ui';

interface Loaded {
  url: string;
  video: HTMLVideoElement;
  queue: VideoQueue;
  W: number;
  H: number;
  duration: number;
  fileName: string;
}

interface Current {
  win: { start: number; end: number };
  frames: PoseFrame[];
  number?: number;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

function pref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

export default function AnalyzeTab(props: { settings: AppSettings; onOpenSettings: () => void }) {
  const [view, setView] = useState<CameraView>(() => pref('swinglab.view', 'open'));
  const [mode, setMode] = useState<ClipMode>(() => pref('swinglab.mode', 'single'));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState<{ label: string; value: number } | null>(null);
  const [error, setError] = useState('');
  const [swings, setSwings] = useState<(SwingWindow & { thumb: string })[] | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const cancelRef = useRef(false);
  const libRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('swinglab.view', view);
  }, [view]);
  useEffect(() => {
    localStorage.setItem('swinglab.mode', mode);
  }, [mode]);

  function reset() {
    cancelRef.current = true;
    if (loaded) URL.revokeObjectURL(loaded.url);
    setLoaded(null);
    setSwings(null);
    setCurrent(null);
    setBusy(null);
    setError('');
  }

  async function ensureModel() {
    setBusy({ label: 'Loading pose tracker (first time takes ~10 sec)…', value: 0.02 });
    await getLandmarker();
  }

  async function detectWindow(L: Loaded, start: number, end: number, number?: number) {
    const n = clamp(Math.round((end - start) * 30), 40, 120);
    cancelRef.current = false;
    const frames = await L.queue(() =>
      detectAt(
        L.video,
        evenTimes(start, end, n),
        (d, t) => setBusy({ label: `Tracking his body… frame ${d} of ${t}`, value: d / t }),
        () => cancelRef.current,
      ),
    );
    if (cancelRef.current) return;
    setBusy(null);
    setCurrent({ win: { start, end }, frames, number });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    reset();
    setError('');
    try {
      await ensureModel();
      setBusy({ label: 'Opening video…', value: 0.05 });
      const url = URL.createObjectURL(file);
      const video = await loadVideo(url);
      const L: Loaded = {
        url,
        video,
        queue: makeQueue(),
        W: video.videoWidth,
        H: video.videoHeight,
        duration: video.duration,
        fileName: file.name,
      };
      if (!L.W || !Number.isFinite(L.duration)) throw new Error('Could not read this video.');
      setLoaded(L);

      if (mode === 'single') {
        await detectWindow(L, 0, L.duration);
        return;
      }

      // Multi-swing: quick scan of the whole clip, then split on wrist-speed spikes
      cancelRef.current = false;
      const n = clamp(Math.round(L.duration * 8), 60, 360);
      const frames = await L.queue(() =>
        detectAt(
          L.video,
          evenTimes(0, L.duration, n),
          (d, t) => setBusy({ label: `Scanning for swings… ${d} of ${t}`, value: d / t }),
          () => cancelRef.current,
        ),
      );
      if (cancelRef.current) return;
      const wins = findSwings(frames, L.W, L.H, L.duration);
      if (!wins.length) throw new Error('No swings found. Make sure he is fully in frame, or try Single Swing mode.');
      setBusy({ label: 'Making swing cards…', value: 1 });
      const withThumbs = await L.queue(async () => {
        const out: (SwingWindow & { thumb: string })[] = [];
        for (const w of wins) {
          await seek(L.video, w.peak);
          out.push({ ...w, thumb: canvasToJpeg(grab(L.video, 300), 0.7) });
        }
        return out;
      });
      setSwings(withThumbs);
      setBusy(null);
    } catch (e) {
      setBusy(null);
      setError((e as Error).message || 'Something went wrong.');
    }
  }

  const fmtT = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="text-[12px] font-extrabold uppercase tracking-wide text-ink/60">Camera angle</div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'open', label: 'Open-Side', sub: 'facing his chest' },
            { value: 'catcher', label: 'Catcher View', sub: 'behind the plate' },
          ]}
        />
        <div className="pt-1 text-[12px] font-extrabold uppercase tracking-wide text-ink/60">Clip mode</div>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (loaded) reset();
          }}
          options={[
            { value: 'single', label: 'Single Swing', sub: '2–6 sec clip' },
            { value: 'multi', label: 'Cage Splitter', sub: '20–30 sec, many swings' },
          ]}
        />
      </div>

      <input ref={libRef} type="file" accept="video/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={camRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

      {!loaded && !busy && (
        <div className="space-y-2">
          <BigButton onClick={() => libRef.current?.click()}>🎞️ Pick Slo-Mo from Photos</BigButton>
          <BigButton tone="navy" onClick={() => camRef.current?.click()}>
            🎥 Record a Swing
          </BigButton>
          <p className="px-1 text-[13px] leading-snug text-ink/60">
            Best results: record in the Camera app's <b>Slo-Mo</b> mode on a tripod, whole body in the picture, then pick it from Photos. (The
            Record button uses regular speed.)
          </p>
        </div>
      )}

      {busy && (
        <div className="space-y-3 rounded-2xl border-2 border-ink bg-white p-4">
          <ProgressBar value={busy.value} label={busy.label} />
          <BigButton tone="plain" onClick={reset}>
            Cancel
          </BigButton>
        </div>
      )}

      {error && (
        <div className="space-y-2">
          <div className="rounded-2xl border-2 border-bad bg-white p-4 font-bold text-bad">{error}</div>
          <BigButton tone="plain" onClick={reset}>
            Try another video
          </BigButton>
        </div>
      )}

      {loaded && swings && !current && !busy && (
        <div className="space-y-3">
          <div className="text-lg font-extrabold">Found {swings.length} swing{swings.length === 1 ? '' : 's'} — tap one</div>
          <div className="grid grid-cols-2 gap-2">
            {swings.map((s, i) => (
              <button
                key={i}
                type="button"
                className="tap overflow-hidden rounded-2xl border-2 border-ink bg-white text-left"
                onClick={() => detectWindow(loaded, s.start, s.end, i + 1).catch((e) => setError(e.message))}
              >
                <img src={s.thumb} alt="" className="aspect-video w-full bg-black object-cover" />
                <div className="p-2 font-extrabold">
                  Swing {i + 1} <span className="font-semibold text-ink/60">· {fmtT(s.peak)}</span>
                </div>
              </button>
            ))}
          </div>
          <BigButton tone="plain" onClick={reset}>
            New video
          </BigButton>
        </div>
      )}

      {loaded && current && !busy && (
        <div className="space-y-3">
          <div className="flex gap-2">
            {swings && (
              <button type="button" onClick={() => setCurrent(null)} className="tap flex-1 rounded-xl border-2 border-ink bg-white py-2.5 font-extrabold">
                ← All swings
              </button>
            )}
            <button type="button" onClick={reset} className="tap flex-1 rounded-xl border-2 border-ink bg-white py-2.5 font-extrabold">
              New video
            </button>
          </div>
          {current.number && <div className="text-lg font-extrabold">Swing {current.number}</div>}
          <SwingView
            key={`${loaded.url}-${current.win.start}`}
            url={loaded.url}
            grabber={loaded.video}
            queue={loaded.queue}
            frames={current.frames}
            W={loaded.W}
            H={loaded.H}
            view={view}
            clipMode={mode}
            swingNumber={current.number}
            fileName={loaded.fileName}
            win={current.win}
            settings={props.settings}
            onOpenSettings={props.onOpenSettings}
          />
        </div>
      )}
    </div>
  );
}
