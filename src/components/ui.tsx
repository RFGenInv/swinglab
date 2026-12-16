import type { ReactNode } from 'react';

export function Segmented<T extends string>(props: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; sub?: string }[];
}) {
  return (
    <div className="grid gap-1 rounded-2xl bg-ink/10 p-1" style={{ gridTemplateColumns: `repeat(${props.options.length}, 1fr)` }}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => props.onChange(o.value)}
            className={`tap rounded-xl px-2 py-2.5 text-center leading-tight ${on ? 'bg-navy text-white shadow' : 'text-ink'}`}
          >
            <div className="text-[15px] font-extrabold">{o.label}</div>
            {o.sub && <div className={`text-[11px] font-semibold ${on ? 'text-white/75' : 'text-ink/60'}`}>{o.sub}</div>}
          </button>
        );
      })}
    </div>
  );
}

export function Card(props: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border-2 border-ink bg-white p-4 ${props.className ?? ''}`}>{props.children}</div>;
}

export function BigButton(props: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'hit' | 'navy' | 'plain' | 'bad';
  className?: string;
}) {
  const tone = {
    hit: 'bg-hit text-ink border-ink',
    navy: 'bg-navy text-white border-navy',
    plain: 'bg-white text-ink border-ink',
    bad: 'bg-white text-bad border-bad',
  }[props.tone ?? 'hit'];
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={props.onClick}
      className={`tap w-full rounded-2xl border-2 px-4 py-4 text-lg font-extrabold disabled:opacity-40 ${tone} ${props.className ?? ''}`}
    >
      {props.children}
    </button>
  );
}

export function ProgressBar(props: { value: number; label: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm font-bold">
        <span>{props.label}</span>
        <span>{Math.round(props.value * 100)}%</span>
      </div>
      <div className="h-4 overflow-hidden rounded-full border-2 border-ink bg-white">
        <div className="h-full bg-hit transition-all" style={{ width: `${props.value * 100}%` }} />
      </div>
    </div>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'info';
export const toneClass: Record<Tone, string> = {
  good: 'bg-go text-white',
  warn: 'bg-warn text-ink',
  bad: 'bg-bad text-white',
  info: 'bg-ink/10 text-ink',
};

export function Badge(props: { tone: Tone; children: ReactNode }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${toneClass[props.tone]}`}>{props.children}</span>;
}
