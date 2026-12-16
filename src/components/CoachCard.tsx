import type { CoachResult } from '../lib/types';
import { Badge, type Tone } from './ui';

const gradeTone = (g: string): Tone => (g === 'Great' ? 'good' : g === 'Good' ? 'info' : 'warn');

export function scoreColor(n: number) {
  return n >= 80 ? '#00a651' : n >= 65 ? '#f2b200' : '#ff6a00';
}

export default function CoachCard({ r }: { r: CoachResult }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 rounded-2xl border-2 border-ink bg-navy p-4 text-white">
        <div
          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-white text-3xl font-black"
          style={{ background: scoreColor(r.swingScore), color: '#0b0f1a' }}
        >
          {r.swingScore}
        </div>
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-white/70">Swing Score</div>
          <div className="text-lg font-extrabold leading-snug">{r.takeaway}</div>
        </div>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-white p-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-hit">#1 Fix</div>
        <div className="text-xl font-black">{r.fix.title}</div>
        <p className="mt-1 text-[15px] font-medium leading-snug">{r.fix.explanation}</p>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-[#fff4e8] p-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-hit">#1 Backyard Drill</div>
        <div className="text-xl font-black">{r.drill.name}</div>
        <p className="mt-1 text-[15px] font-medium leading-snug">{r.drill.setup}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="rounded-xl bg-ink px-3 py-1.5 text-sm font-extrabold text-white">{r.drill.reps}</span>
          <span className="rounded-xl border-2 border-ink bg-white px-3 py-1.5 text-base font-black">“{r.drill.cue}”</span>
        </div>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-white p-4">
        <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink/60">4-Checkpoint Breakdown</div>
        <div className="space-y-3">
          {r.checkpoints.map((c, i) => (
            <div key={i}>
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold">{c.name}</div>
                <Badge tone={gradeTone(c.grade)}>{c.grade}</Badge>
              </div>
              <div className="text-[14px] leading-snug text-ink/80">{c.note}</div>
            </div>
          ))}
        </div>
      </div>

      {(r.dataNotes || r.parentNotes) && (
        <div className="rounded-2xl border-2 border-ink/30 bg-white p-4 text-[14px] leading-snug">
          {r.dataNotes && (
            <p>
              <span className="font-extrabold">Data: </span>
              {r.dataNotes}
            </p>
          )}
          {r.parentNotes && (
            <p className="mt-2">
              <span className="font-extrabold">For the parent: </span>
              {r.parentNotes}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
