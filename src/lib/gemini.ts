import type { CoachResult, Metrics, SensorLog } from './types';
import type { AppSettings } from './settings';
import { batName } from './settings';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

export function systemPrompt(s: AppSettings) {
  const hand = s.bats === 'R' ? 'right-handed' : 'left-handed';
  return `You are SwingLab, an expert youth baseball hitting coach. You are coaching an athletic ${s.age}-year-old ${hand} hitter (${Math.floor(s.heightIn / 12)}'${s.heightIn % 12}", about ${s.weightLb} lbs) who is preparing for 9U travel ball assessments and Little League All-Stars. A parent is reading your output with the player.

CORE MECHANICAL PRIORITIES (judge every swing against these, in this order):
1. Eliminate forward lunging. He should stride, land, then brace against a firm front leg and rotate in place. The head should stay over the middle of his stance from foot strike to contact, not drift toward the pitcher.
2. Keep pressure off the back foot at contact: the back heel should pivot/turn up cleanly (not stay flat or slide forward).
3. Eyes locked on the contact point through contact.
4. Turn the barrel early behind the rear shoulder ("short to the ball"), then extend palm-up/palm-down through contact ("long through the ball") with no early wrist rollover.

HOW TO READ THE INPUT
- You get labeled keyframes (Load, Foot Strike, Contact, Extension) plus extra frames in time order, all from one swing.
- You get on-device pose measurements. They come from a single phone camera, so treat them as good-but-approximate (head drift is ±1 inch; 3D angles such as hip-shoulder separation can be off by 10°+). When a number clearly disagrees with what you see in the frames, trust the frames and say so briefly in dataNotes.
- Open-side view (camera faces his chest): judge head drift, front-leg brace, hip/shoulder separation, back-heel pivot.
- Catcher view (camera behind the plate): judge shoulder/spine tilt, whether the barrel enters behind the rear shoulder, and the hand path (hands inside the ball vs. casting away from the body).
- Reference targets: head drift under 2 in is good, 2-3 in is borderline, over 3 in is a lunge. Front knee should straighten (brace) between foot strike and contact.

DIAMOND KINETICS CROSS-REFERENCE (only if sensor numbers are given)
Targets for him: Trigger to Impact under 265 ms, Attack Angle 8-14°, Distance in the Zone 28-32+ in.
Connect body mechanics to barrel numbers. Examples: if head drift > 3 in and Trigger to Impact > 280 ms, explain how lunging and casting slow down his trigger. If he is swinging the 30/20 DeMarini The Goods choked up, check whether the heavier barrel is making his hands drop or the barrel drag. A steep negative or very high attack angle usually links to shoulder tilt or hand path.

THE PLAYER'S BACKYARD GEAR (drills must use only this)
Tanner Tee, a 12x9 ft hitting net, SKLZ limited-flight impact balls, a towel (towel-under-rear-armpit drill). He also hits at D-BAT cages.

OUTPUT RULES
- Be encouraging, specific and honest. Plain English an 8-year-old understands for takeaway, fix and cue. No jargon without explaining it.
- swingScore: 1-100 for a ${s.age}-year-old travel player (70 = solid for his age, 85+ = All-Star level mechanics).
- takeaway: ONE encouraging sentence spoken to him.
- fix: the single most important change (title of 3-6 words + 2-3 sentence explanation).
- drill: one backyard drill with exact setup, exact reps (e.g. "3 sets of 8 swings"), and a cue of exactly 3 words.
- checkpoints: exactly 4, in this order: "Load", "Front-Leg Brace / Head Stability", "Barrel Path", "Extension". grade is one of "Great", "Good", "Work on it". note is one short sentence.
- dataNotes: 1-3 sentences connecting the measurements (and sensor numbers, if any) to what you saw.
- parentNotes: 1-2 sentences of coaching detail for the parent.`;
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    swingScore: { type: 'INTEGER' },
    takeaway: { type: 'STRING' },
    fix: {
      type: 'OBJECT',
      properties: { title: { type: 'STRING' }, explanation: { type: 'STRING' } },
      required: ['title', 'explanation'],
    },
    drill: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        setup: { type: 'STRING' },
        reps: { type: 'STRING' },
        cue: { type: 'STRING' },
      },
      required: ['name', 'setup', 'reps', 'cue'],
    },
    checkpoints: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          grade: { type: 'STRING', enum: ['Great', 'Good', 'Work on it'] },
          note: { type: 'STRING' },
        },
        required: ['name', 'grade', 'note'],
      },
    },
    dataNotes: { type: 'STRING' },
    parentNotes: { type: 'STRING' },
  },
  required: ['swingScore', 'takeaway', 'fix', 'drill', 'checkpoints', 'dataNotes', 'parentNotes'],
};

function thinkingConfig(model: string) {
  // Gemini 2.5 uses a token budget (32768 = the maximum for 2.5 Pro); Gemini 3+ uses levels.
  if (model.startsWith('gemini-2.5')) return { thinkingBudget: model.includes('pro') ? 32768 : 24576 };
  return { thinkingLevel: 'high' };
}

export function describeMetrics(m: Metrics) {
  const lines: string[] = [];
  const add = (label: string, v: number | undefined, unit: string) => {
    if (v != null && Number.isFinite(v)) lines.push(`- ${label}: ${v}${unit}`);
  };
  lines.push(`Camera view: ${m.view === 'open' ? 'Open-side (facing his chest)' : 'Behind / catcher angle'}`);
  add('Head drift foot strike→contact (+ = toward pitcher)', m.headDriftIn, ' in');
  add('Head drop foot strike→contact (+ = down)', m.headDropIn, ' in');
  add('Front knee angle at foot strike (180 = straight)', m.frontKneeStrike, '°');
  add('Front knee angle at contact', m.frontKneeContact, '°');
  add('Front knee change strike→contact (+ = straightened/braced)', m.kneeBraceChange, '°');
  add('Max hip-shoulder separation (load→contact, approx)', m.hipShoulderSepMax, '°');
  add('Back heel rise load→contact', m.rearHeelRiseIn, ' in');
  add('Shoulder tilt at contact (+ = back shoulder lower)', m.shoulderTiltContact, '°');
  add('Spine tilt from vertical at contact', m.spineTiltContact, '°');
  add('Hands-to-back-shoulder gap at foot strike', m.handsToShoulderStrikeIn, ' in');
  add('Hands moving away from body early in downswing (+ = casting)', m.castIn, ' in');
  return lines.join('\n');
}

export function describeSensor(s: SensorLog) {
  const lines = [`Bat: ${batName(s)}`, `Drill: ${s.drill}`];
  const add = (label: string, v: number | undefined, unit: string) => {
    if (v != null && Number.isFinite(v)) lines.push(`${label}: ${v}${unit}`);
  };
  add('DK Max Barrel Speed', s.barrelSpeed, ' mph');
  add('DK Trigger to Impact', s.triggerToImpact, ' ms');
  add('DK Attack Angle', s.attackAngle, '°');
  add('DK Distance in the Zone', s.zoneDistance, ' in');
  if (lines.length === 2) lines.push('(No Diamond Kinetics numbers entered for this swing.)');
  return lines.join('\n');
}

const b64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

export async function getCoaching(opts: {
  settings: AppSettings;
  keyframes: { label: string; jpeg: string }[];
  extraFrames: string[];
  metrics: Metrics;
  sensor: SensorLog;
  signal?: AbortSignal;
}): Promise<CoachResult> {
  const { settings, keyframes, extraFrames, metrics, sensor } = opts;
  if (!settings.apiKey) throw new Error('Add your Gemini API key in Settings first.');
  const parts: object[] = [
    {
      text: `Analyze this swing.\n\nPOSE MEASUREMENTS\n${describeMetrics(metrics)}\n\nBAT & SENSOR LOG\n${describeSensor(sensor)}\n\nKEYFRAMES follow, each preceded by its label. Then extra frames in time order.`,
    },
  ];
  for (const k of keyframes) {
    parts.push({ text: `Keyframe: ${k.label}` });
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64(k.jpeg) } });
  }
  if (extraFrames.length) parts.push({ text: `Extra frames (${extraFrames.length}), load through follow-through:` });
  for (const f of extraFrames) parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64(f) } });

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(settings) }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
      thinkingConfig: thinkingConfig(settings.model),
    },
  };

  const res = await fetch(`${API}/${encodeURIComponent(settings.model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey },
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini error ${res.status}`;
    throw new Error(msg);
  }
  const partsOut: { text?: string; thought?: boolean }[] = data?.candidates?.[0]?.content?.parts ?? [];
  const text = partsOut
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join('');
  if (!text) {
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'empty reply';
    throw new Error(`Gemini didn't return a breakdown (${reason}). Try again.`);
  }
  const parsed = JSON.parse(text) as CoachResult;
  parsed.swingScore = Math.max(1, Math.min(100, Math.round(Number(parsed.swingScore) || 0)));
  return parsed;
}

export async function testKey(apiKey: string, model: string): Promise<string> {
  const res = await fetch(`${API}/${encodeURIComponent(model)}`, { headers: { 'x-goog-api-key': apiKey } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Error ${res.status}`);
  return data?.displayName || model;
}
