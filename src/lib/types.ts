export type CameraView = 'open' | 'catcher';
export type ClipMode = 'single' | 'multi';
export type Bats = 'R' | 'L';

export interface Pt {
  x: number;
  y: number;
  z: number;
  v: number; // visibility 0..1
}

/** One analyzed video frame. `lm` = image landmarks (0..1), `w` = 3D world landmarks (meters). */
export interface PoseFrame {
  t: number; // seconds into the video
  lm: Pt[] | null;
  w: Pt[] | null;
}

export interface KeyIdx {
  load: number;
  strike: number;
  contact: number;
  ext: number;
}

export interface Metrics {
  view: CameraView;
  inchesPerPx: number;
  // open-side
  headDriftIn?: number; // + = toward pitcher (lunge)
  headDropIn?: number; // + = head moved down
  frontKneeStrike?: number; // degrees (180 = straight)
  frontKneeContact?: number;
  kneeBraceChange?: number; // + = straightened (braced)
  hipShoulderSepMax?: number; // degrees
  rearHeelRiseIn?: number;
  // catcher view
  shoulderTiltContact?: number; // degrees, + = rear shoulder lower
  spineTiltContact?: number; // degrees from vertical
  castIn?: number; // + = hands drifted away from body early (casting)
  handsToShoulderStrikeIn?: number;
}

export interface SensorLog {
  bat: string;
  batOther: string;
  drill: string;
  barrelSpeed?: number;
  triggerToImpact?: number;
  attackAngle?: number;
  zoneDistance?: number;
}

export interface Checkpoint {
  name: string;
  grade: string;
  note: string;
}

export interface CoachResult {
  swingScore: number;
  takeaway: string;
  fix: { title: string; explanation: string };
  drill: { name: string; setup: string; reps: string; cue: string };
  checkpoints: Checkpoint[];
  dataNotes?: string;
  parentNotes?: string;
}

export interface Keyframe {
  label: string;
  thumb: string; // small JPEG data URL with skeleton drawn
}

export interface Session {
  id: string;
  createdAt: number;
  fileName: string;
  view: CameraView;
  clipMode: ClipMode;
  swingNumber?: number;
  sensor: SensorLog;
  metrics: Metrics;
  keyframes: Keyframe[];
  coach?: CoachResult;
  model?: string;
}

export const KEY_LABELS = ['Load', 'Foot Strike', 'Contact', 'Extension'] as const;
