import { useState } from 'react';
import AnalyzeTab from './components/AnalyzeTab';
import ProgressTab from './components/ProgressTab';
import SettingsDrawer from './components/SettingsDrawer';
import { loadSettings, saveSettings, type AppSettings } from './lib/settings';

type Tab = 'analyze' | 'progress';

export default function App() {
  const [tab, setTab] = useState<Tab>('analyze');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const updateSettings = (s: AppSettings) => {
    setSettings(s);
    saveSettings(s);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe bg-navy px-4 pb-3 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="h-9 w-9 rounded-xl" />
            <div className="text-2xl font-black tracking-tight">
              Swing<span className="text-hit">Lab</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="tap rounded-xl bg-white/15 px-3 py-2 text-sm font-extrabold"
            aria-label="Settings"
          >
            ⚙︎ Settings
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className={tab === 'analyze' ? '' : 'hidden'}>
          <AnalyzeTab settings={settings} onOpenSettings={() => setShowSettings(true)} />
        </div>
        {tab === 'progress' && <ProgressTab key={dataVersion} />}
        <div className="h-4" />
      </main>

      <nav className="pb-safe grid grid-cols-3 gap-2 border-t-2 border-ink bg-white px-3 pt-2">
        {(
          [
            ['analyze', '⚾', 'Analyze'],
            ['progress', '📈', 'Progress'],
          ] as const
        ).map(([key, icon, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`tap rounded-2xl py-2 text-center ${tab === key ? 'bg-navy text-white' : 'text-ink'}`}
          >
            <div className="text-xl leading-none">{icon}</div>
            <div className="text-[13px] font-extrabold">{label}</div>
          </button>
        ))}
        <button type="button" onClick={() => setShowSettings(true)} className="tap rounded-2xl py-2 text-center text-ink">
          <div className="text-xl leading-none">⚙︎</div>
          <div className="text-[13px] font-extrabold">Settings</div>
        </button>
      </nav>

      {showSettings && (
        <SettingsDrawer
          settings={settings}
          onChange={updateSettings}
          onClose={() => setShowSettings(false)}
          onDataChanged={() => setDataVersion((v) => v + 1)}
        />
      )}
    </div>
  );
}
