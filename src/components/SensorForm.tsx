import { useState } from 'react';
import type { SensorLog } from '../lib/types';
import { BATS, DRILLS, batName } from '../lib/settings';
import { Badge, type Tone } from './ui';

function num(v: string): number | undefined {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
}

function NumField(props: {
  label: string;
  unit: string;
  value?: number;
  onChange: (v?: number) => void;
  badge?: { tone: Tone; text: string } | null;
}) {
  const [text, setText] = useState(props.value != null ? String(props.value) : '');
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between gap-1 text-[13px] font-bold">
        <span>{props.label}</span>
        {props.badge && <Badge tone={props.badge.tone}>{props.badge.text}</Badge>}
      </div>
      <div className="flex items-center rounded-xl border-2 border-ink bg-white px-3">
        <input
          inputMode="decimal"
          className="w-full bg-transparent py-2.5 font-bold outline-none"
          placeholder="—"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            props.onChange(num(e.target.value));
          }}
        />
        <span className="text-sm font-bold text-ink/60">{props.unit}</span>
      </div>
    </label>
  );
}

export function dkBadges(s: SensorLog) {
  const tti =
    s.triggerToImpact == null
      ? null
      : s.triggerToImpact < 265
        ? { tone: 'good' as Tone, text: 'Goal <265 ✓' }
        : { tone: 'warn' as Tone, text: 'Goal <265' };
  const aa =
    s.attackAngle == null
      ? null
      : s.attackAngle >= 8 && s.attackAngle <= 14
        ? { tone: 'good' as Tone, text: 'Goal 8–14° ✓' }
        : { tone: 'warn' as Tone, text: 'Goal 8–14°' };
  const zone =
    s.zoneDistance == null
      ? null
      : s.zoneDistance >= 28
        ? { tone: 'good' as Tone, text: 'Goal 28+ ✓' }
        : { tone: 'warn' as Tone, text: 'Goal 28+' };
  return { tti, aa, zone };
}

export default function SensorForm(props: { value: SensorLog; onChange: (s: SensorLog) => void }) {
  const [open, setOpen] = useState(false);
  const s = props.value;
  const set = (patch: Partial<SensorLog>) => props.onChange({ ...s, ...patch });
  const b = dkBadges(s);
  const dkCount = [s.barrelSpeed, s.triggerToImpact, s.attackAngle, s.zoneDistance].filter((x) => x != null).length;

  return (
    <div className="rounded-2xl border-2 border-ink bg-white">
      <button type="button" className="tap flex w-full items-center justify-between p-4 text-left" onClick={() => setOpen(!open)}>
        <div>
          <div className="text-base font-extrabold">Bat & Sensor Log</div>
          <div className="text-[13px] font-semibold text-ink/65">
            {batName(s).split(' (')[0]} · {s.drill}
            {dkCount ? ` · ${dkCount} DK stats` : ''}
          </div>
        </div>
        <span className="text-2xl font-black">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t-2 border-ink p-4">
          <label className="block">
            <div className="mb-1 text-[13px] font-bold">Bat Used</div>
            <select
              className="w-full rounded-xl border-2 border-ink bg-white px-3 py-2.5 font-bold"
              value={s.bat}
              onChange={(e) => set({ bat: e.target.value })}
            >
              {BATS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {s.bat === 'Other' && (
            <input
              className="w-full rounded-xl border-2 border-ink px-3 py-2.5 font-bold"
              placeholder="Which bat? (e.g. 29/19 Victus)"
              value={s.batOther}
              onChange={(e) => set({ batOther: e.target.value })}
            />
          )}
          <label className="block">
            <div className="mb-1 text-[13px] font-bold">Drill Type</div>
            <select
              className="w-full rounded-xl border-2 border-ink bg-white px-3 py-2.5 font-bold"
              value={s.drill}
              onChange={(e) => set({ drill: e.target.value })}
            >
              {DRILLS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="pt-1 text-[13px] font-extrabold uppercase tracking-wide text-ink/60">Diamond Kinetics (optional)</div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Barrel Speed" unit="mph" value={s.barrelSpeed} onChange={(v) => set({ barrelSpeed: v })} />
            <NumField label="Trigger→Impact" unit="ms" value={s.triggerToImpact} onChange={(v) => set({ triggerToImpact: v })} badge={b.tti} />
            <NumField label="Attack Angle" unit="°" value={s.attackAngle} onChange={(v) => set({ attackAngle: v })} badge={b.aa} />
            <NumField label="Zone Distance" unit="in" value={s.zoneDistance} onChange={(v) => set({ zoneDistance: v })} badge={b.zone} />
          </div>
        </div>
      )}
    </div>
  );
}
