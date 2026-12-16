import { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Session } from '../lib/types';
import { deleteSession, getSessions } from '../lib/db';
import { batName } from '../lib/settings';
import CoachCard, { scoreColor } from './CoachCard';
import MetricsPanel from './MetricsPanel';
import { BigButton } from './ui';

interface ChartDef {
  key: string;
  title: string;
  unit: string;
  get: (s: Session) => number | undefined;
  target?: number;
  color: string;
}

const CHARTS: ChartDef[] = [
  { key: 'score', title: 'Swing Score', unit: '', get: (s) => s.coach?.swingScore, color: '#ff6a00', target: 80 },
  { key: 'drift', title: 'Head Drift', unit: 'in', get: (s) => s.metrics.headDriftIn, color: '#d1008f', target: 2 },
  { key: 'speed', title: 'Bat Speed', unit: 'mph', get: (s) => s.sensor.barrelSpeed, color: '#0f1a38' },
  { key: 'tti', title: 'Trigger to Impact', unit: 'ms', get: (s) => s.sensor.triggerToImpact, color: '#007a3d', target: 265 },
  { key: 'zone', title: 'Distance in Zone', unit: 'in', get: (s) => s.sensor.zoneDistance, color: '#0066cc', target: 28 },
];

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });

function MiniChart({ def, sessions }: { def: ChartDef; sessions: Session[] }) {
  const data = sessions
    .slice()
    .reverse()
    .map((s) => ({ d: day(s.createdAt), v: def.get(s) }))
    .filter((p) => p.v != null && Number.isFinite(p.v));
  const latest = data.length ? data[data.length - 1].v : undefined;
  return (
    <div className="rounded-2xl border-2 border-ink bg-white p-3">
      <div className="flex items-baseline justify-between">
        <div className="font-extrabold">{def.title}</div>
        <div className="text-sm font-bold text-ink/60">
          {latest != null ? `latest ${latest}${def.unit ? ' ' + def.unit : ''}` : 'no data yet'}
          {def.target != null && ` · goal ${def.key === 'drift' || def.key === 'tti' ? '<' : '≥'}${def.target}`}
        </div>
      </div>
      {data.length >= 1 ? (
        <div className="mt-2 h-36">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#0001" vertical={false} />
              <XAxis dataKey="d" tick={{ fontSize: 11, fontWeight: 700 }} />
              <YAxis tick={{ fontSize: 11, fontWeight: 700 }} domain={['auto', 'auto']} />
              <Tooltip formatter={(v) => [`${v} ${def.unit}`, def.title]} />
              {def.target != null && <ReferenceLine y={def.target} stroke="#00a651" strokeDasharray="5 4" strokeWidth={2} />}
              <Line type="monotone" dataKey="v" stroke={def.color} strokeWidth={3} dot={{ r: 3.5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="py-4 text-center text-sm text-ink/50">Analyze a few swings to see a trend.</div>
      )}
    </div>
  );
}

export default function ProgressTab() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [bat, setBat] = useState('All bats');
  const [open, setOpen] = useState<Session | null>(null);

  const refresh = () => getSessions().then(setSessions);
  useEffect(() => {
    refresh();
  }, []);

  const bats = useMemo(() => ['All bats', ...Array.from(new Set((sessions ?? []).map((s) => batName(s.sensor))))], [sessions]);
  const shown = useMemo(() => (sessions ?? []).filter((s) => bat === 'All bats' || batName(s.sensor) === bat), [sessions, bat]);

  if (!sessions) return <div className="p-4 font-bold">Loading…</div>;

  if (open) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setOpen(null)} className="tap rounded-xl border-2 border-ink bg-white px-4 py-2.5 font-extrabold">
          ← Back
        </button>
        <div>
          <div className="text-xl font-black">{new Date(open.createdAt).toLocaleString()}</div>
          <div className="text-sm font-semibold text-ink/65">
            {batName(open.sensor)} · {open.sensor.drill} · {open.view === 'open' ? 'Open-side' : 'Catcher view'}
            {open.swingNumber ? ` · swing ${open.swingNumber}` : ''}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {open.keyframes.map((k) => (
            <div key={k.label} className="overflow-hidden rounded-xl border-2 border-ink bg-black">
              <img src={k.thumb} alt={k.label} className="aspect-[3/4] w-full object-cover" />
              <div className="bg-ink py-1 text-center text-[11px] font-extrabold text-white">{k.label}</div>
            </div>
          ))}
        </div>
        <MetricsPanel m={open.metrics} />
        {(open.sensor.barrelSpeed ?? open.sensor.triggerToImpact ?? open.sensor.attackAngle ?? open.sensor.zoneDistance) != null && (
          <div className="rounded-2xl border-2 border-ink bg-white p-3 text-sm font-bold">
            DK: {open.sensor.barrelSpeed ?? '—'} mph · {open.sensor.triggerToImpact ?? '—'} ms · {open.sensor.attackAngle ?? '—'}° ·{' '}
            {open.sensor.zoneDistance ?? '—'} in
          </div>
        )}
        {open.coach ? <CoachCard r={open.coach} /> : <div className="text-sm text-ink/60">No AI coach breakdown for this swing.</div>}
        <BigButton
          tone="bad"
          onClick={async () => {
            if (!window.confirm('Delete this swing from SwingLab? This cannot be undone.')) return;
            await deleteSession(open.id);
            setOpen(null);
            refresh();
          }}
        >
          Delete this swing
        </BigButton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <select
          className="w-0 min-w-0 flex-1 truncate rounded-xl border-2 border-ink bg-white px-3 py-2.5 font-bold"
          value={bat}
          onChange={(e) => setBat(e.target.value)}
        >
          {bats.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <div className="shrink-0 rounded-xl bg-navy px-3 py-2.5 text-sm font-extrabold text-white">{shown.length} swings</div>
      </div>

      {CHARTS.map((c) => (
        <MiniChart key={c.key} def={c} sessions={shown} />
      ))}

      <div className="pt-2 text-lg font-extrabold">History</div>
      {shown.length === 0 && <div className="text-ink/60">No swings saved yet. Analyze one on the Analyze tab.</div>}
      <div className="space-y-2">
        {shown.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setOpen(s)}
            className="tap flex w-full items-center gap-3 rounded-2xl border-2 border-ink bg-white p-2 text-left"
          >
            {s.keyframes[2] ? (
              <img src={s.keyframes[2].thumb} alt="" className="h-16 w-12 rounded-lg bg-black object-cover" />
            ) : (
              <div className="h-16 w-12 rounded-lg bg-ink/20" />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">{new Date(s.createdAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
              <div className="truncate text-[13px] font-semibold text-ink/65">
                {batName(s.sensor).split(' (')[0]} · {s.sensor.drill}
              </div>
              {s.metrics.headDriftIn != null && <div className="text-[13px] font-bold">Head drift {s.metrics.headDriftIn.toFixed(1)} in</div>}
            </div>
            {s.coach && (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-ink text-lg font-black"
                style={{ background: scoreColor(s.coach.swingScore) }}
              >
                {s.coach.swingScore}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
