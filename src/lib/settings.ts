import type { Bats, SensorLog } from './types';

export const BATS = [
  '29/18 Marucci CATX2 Connect (USA)',
  '29/19 Louisville Slugger Supra (USSSA)',
  '30/20 DeMarini The Goods (choked up 1" to 29")',
  'Other',
];

export const DRILLS = ['Tanner Tee', '45° Side Toss', 'Front Toss', 'Pitching Machine / D-BAT', 'Live Game'];

export const MODELS = [
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (max thinking)' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro preview (high thinking)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (faster, high thinking)' },
];

export interface AppSettings {
  apiKey: string;
  model: string;
  bats: Bats;
  age: number;
  heightIn: number;
  weightLb: number;
}

const DEFAULTS: AppSettings = {
  apiKey: '',
  model: 'gemini-2.5-pro',
  bats: 'R',
  age: 8,
  heightIn: 55,
  weightLb: 90,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function loadSettings(): AppSettings {
  return read('swinglab.settings', DEFAULTS);
}

export function saveSettings(s: AppSettings) {
  try {
    localStorage.setItem('swinglab.settings', JSON.stringify(s));
  } catch {
    /* storage full or blocked */
  }
}

const SENSOR_DEFAULT: SensorLog = { bat: BATS[0], batOther: '', drill: DRILLS[0] };

/** Bat & drill are remembered; the Diamond Kinetics numbers start blank each swing. */
export function loadLastSensor(): SensorLog {
  const s = read('swinglab.lastSensor', SENSOR_DEFAULT);
  return { bat: s.bat, batOther: s.batOther, drill: s.drill };
}

export function saveLastSensor(s: SensorLog) {
  try {
    localStorage.setItem(
      'swinglab.lastSensor',
      JSON.stringify({ bat: s.bat, batOther: s.batOther, drill: s.drill }),
    );
  } catch {
    /* ignore */
  }
}

export function batName(s: SensorLog) {
  return s.bat === 'Other' ? s.batOther.trim() || 'Other' : s.bat;
}
