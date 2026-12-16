import { useEffect, useRef, useState } from 'react';
import { MODELS, type AppSettings } from '../lib/settings';
import { exportBackup, importBackup } from '../lib/db';
import { testKey } from '../lib/gemini';
import { BigButton, Segmented } from './ui';

export default function SettingsDrawer(props: {
  settings: AppSettings;
  onChange: (s: AppSettings) => void;
  onClose: () => void;
  onDataChanged: () => void;
}) {
  const s = props.settings;
  const set = (patch: Partial<AppSettings>) => props.onChange({ ...s, ...patch });
  const [showKey, setShowKey] = useState(false);
  const [msg, setMsg] = useState('');
  const [usage, setUsage] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const isCustom = !MODELS.some((m) => m.id === s.model);

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => setUsage(`${((e.usage ?? 0) / 1e6).toFixed(1)} MB used on this phone`))
      .catch(() => {});
  }, []);

  async function doExport() {
    const blob = await exportBackup();
    const name = `swinglab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'SwingLab backup' });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  async function doImport(file?: File) {
    if (!file) return;
    try {
      const n = await importBackup(file);
      setMsg(`Imported ${n} swings ✓`);
      props.onDataChanged();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={props.onClose}>
      <div className="pb-safe max-h-[92vh] overflow-y-auto rounded-t-3xl border-t-2 border-ink bg-paper p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-ink/30" />
        <div className="mb-4 flex items-center justify-between">
          <div className="text-2xl font-black">Settings</div>
          <button type="button" onClick={props.onClose} className="tap rounded-xl bg-navy px-4 py-2 font-extrabold text-white">
            Done
          </button>
        </div>

        <section className="space-y-3">
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-ink/60">AI coach (Google Gemini)</div>
          <div className="flex items-center rounded-xl border-2 border-ink bg-white px-3">
            <input
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Paste your Gemini API key"
              className="w-full bg-transparent py-3 font-mono text-sm outline-none"
              value={s.apiKey}
              onChange={(e) => set({ apiKey: e.target.value.trim() })}
            />
            <button type="button" className="text-sm font-extrabold text-hit" onClick={() => setShowKey(!showKey)}>
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
          <p className="text-[12px] leading-snug text-ink/60">
            Get a key at <b>aistudio.google.com</b> → Get API key. It's saved only on this phone and sent only to Google.
          </p>
          <select
            className="w-full rounded-xl border-2 border-ink bg-white px-3 py-3 font-bold"
            value={isCustom ? 'custom' : s.model}
            onChange={(e) => set({ model: e.target.value === 'custom' ? '' : e.target.value })}
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
            <option value="custom">Other model name…</option>
          </select>
          {isCustom && (
            <input
              className="w-full rounded-xl border-2 border-ink bg-white px-3 py-3 font-mono text-sm"
              placeholder="e.g. gemini-3-pro-preview"
              autoCapitalize="off"
              value={s.model}
              onChange={(e) => set({ model: e.target.value.trim() })}
            />
          )}
          <BigButton
            tone="plain"
            disabled={!s.apiKey || !s.model}
            onClick={async () => {
              setMsg('Checking…');
              try {
                setMsg(`Key works ✓ (${await testKey(s.apiKey, s.model)})`);
              } catch (e) {
                setMsg(`Key problem: ${(e as Error).message}`);
              }
            }}
          >
            Test key
          </BigButton>
        </section>

        <section className="mt-6 space-y-3">
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-ink/60">Hitter</div>
          <Segmented
            value={s.bats}
            onChange={(v) => set({ bats: v })}
            options={[
              { value: 'R', label: 'Bats Right' },
              { value: 'L', label: 'Bats Left' },
            ]}
          />
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['Age', 'age', 'yrs'],
                ['Height', 'heightIn', 'in'],
                ['Weight', 'weightLb', 'lb'],
              ] as const
            ).map(([label, key, unit]) => (
              <label key={key} className="block">
                <div className="mb-1 text-[13px] font-bold">{label}</div>
                <div className="flex items-center rounded-xl border-2 border-ink bg-white px-2">
                  <input
                    inputMode="numeric"
                    className="w-full bg-transparent py-2.5 font-bold outline-none"
                    value={s[key]}
                    onChange={(e) => {
                      const n = parseFloat(e.target.value);
                      if (Number.isFinite(n) && n > 0) set({ [key]: n } as Partial<AppSettings>);
                    }}
                  />
                  <span className="text-xs font-bold text-ink/60">{unit}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-[12px] leading-snug text-ink/60">Height sets the inch scale for head drift (55 in = 4'7").</p>
        </section>

        <section className="mt-6 space-y-3">
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-ink/60">Backup</div>
          <div className="grid grid-cols-2 gap-2">
            <BigButton tone="navy" onClick={doExport}>
              Export
            </BigButton>
            <BigButton tone="plain" onClick={() => importRef.current?.click()}>
              Import
            </BigButton>
          </div>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              doImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <p className="text-[12px] leading-snug text-ink/60">
            All swings live only on this phone. Export now and then and save the file to iCloud Drive so nothing is lost. {usage}
          </p>
        </section>

        {msg && <div className="mt-4 rounded-xl border-2 border-ink bg-white p-3 text-sm font-bold">{msg}</div>}
        <div className="h-6" />
      </div>
    </div>
  );
}
