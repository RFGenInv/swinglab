import type { Metrics } from '../lib/types';
import { toneClass, type Tone } from './ui';

interface Row {
  label: string;
  value?: number;
  unit: string;
  tone: (v: number) => Tone;
  hint: string;
}

const fmt = (v: number, unit: string) =>
  unit === ' in' ? `${v > 0 ? '+' : ''}${v.toFixed(1)} in` : `${v}${unit}`;

export function metricRows(m: Metrics): Row[] {
  const brace: Row = {
    label: 'Front-knee brace',
    value: m.kneeBraceChange,
    unit: '°',
    tone: (v) => (v >= 8 ? 'good' : v >= 0 ? 'warn' : 'bad'),
    hint: 'How much the front knee straightens from foot strike to contact (+ = firm brace)',
  };
  if (m.view === 'open') {
    return [
      {
        label: 'Head drift',
        value: m.headDriftIn,
        unit: ' in',
        tone: (v) => (v > 3 ? 'bad' : v > 2 || v < -2.5 ? 'warn' : 'good'),
        hint: 'Head movement toward the pitcher, foot strike → contact. Under 2 in = rotating in place',
      },
      brace,
      {
        label: 'Hip-shoulder sep.',
        value: m.hipShoulderSepMax,
        unit: '°',
        tone: (v) => (v >= 20 ? 'good' : v >= 10 ? 'warn' : 'info'),
        hint: 'Approximate max twist between hips and shoulders (from 3D estimate)',
      },
      {
        label: 'Back-heel pivot',
        value: m.rearHeelRiseIn,
        unit: ' in',
        tone: (v) => (v >= 1 ? 'good' : v >= 0.4 ? 'warn' : 'bad'),
        hint: 'How far the back heel lifts by contact',
      },
    ];
  }
  return [
    {
      label: 'Casting',
      value: m.castIn,
      unit: ' in',
      tone: (v) => (v > 4 ? 'bad' : v > 2 ? 'warn' : 'good'),
      hint: 'Hands moving away from the body early in the swing (lower = tighter, inside path)',
    },
    {
      label: 'Shoulder tilt',
      value: m.shoulderTiltContact,
      unit: '°',
      tone: (v) => (v >= 10 && v <= 35 ? 'good' : 'warn'),
      hint: 'Back shoulder below front shoulder at contact',
    },
    {
      label: 'Spine tilt',
      value: m.spineTiltContact,
      unit: '°',
      tone: () => 'info',
      hint: 'Lean of the upper body from straight up at contact',
    },
    brace,
  ];
}

export default function MetricsPanel({ m }: { m: Metrics }) {
  const rows = metricRows(m);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {rows.map((r) => {
          const has = r.value != null && Number.isFinite(r.value);
          return (
            <div key={r.label} className="rounded-2xl border-2 border-ink bg-white p-3">
              <div className="text-[12px] font-extrabold uppercase tracking-wide text-ink/60">{r.label}</div>
              <div className="mt-1 flex items-center gap-2">
                <span className={`rounded-lg px-2 py-0.5 text-2xl font-black ${has ? toneClass[r.tone(r.value!)] : toneClass.info}`}>
                  {has ? fmt(r.value!, r.unit) : '—'}
                </span>
              </div>
              <div className="mt-1 text-[11px] leading-tight text-ink/60">{r.hint}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-ink/55">
        Measured from one phone camera, so treat these as close estimates. Inches are scaled from his height in Settings.
      </p>
    </div>
  );
}
