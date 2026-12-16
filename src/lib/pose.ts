import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame, Pt } from './types';
import { grab, seek } from './video';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

let landmarkerP: Promise<PoseLandmarker> | null = null;
let clock = 0; // MediaPipe needs ever-increasing timestamps

async function create(delegate: 'GPU' | 'CPU') {
  const fileset = await FilesetResolver.forVisionTasks(import.meta.env.BASE_URL + 'mediapipe');
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.4,
    minPosePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  });
}

export function getLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerP) {
    landmarkerP = create('GPU').catch(() => create('CPU'));
    landmarkerP.catch(() => {
      landmarkerP = null;
    });
  }
  return landmarkerP;
}

function toPts(list: { x: number; y: number; z: number; visibility?: number }[] | undefined): Pt[] | null {
  if (!list || !list.length) return null;
  return list.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 }));
}

/** Runs pose detection on the video at each of the given times. */
export async function detectAt(
  video: HTMLVideoElement,
  times: number[],
  onProgress?: (done: number, total: number) => void,
  shouldStop?: () => boolean,
): Promise<PoseFrame[]> {
  const lm = await getLandmarker();
  const canvas = document.createElement('canvas');
  const out: PoseFrame[] = [];
  for (let i = 0; i < times.length; i++) {
    if (shouldStop?.()) break;
    await seek(video, times[i]);
    grab(video, 640, canvas);
    clock += 50;
    let frame: PoseFrame = { t: times[i], lm: null, w: null };
    try {
      const r = lm.detectForVideo(canvas, clock);
      frame = { t: times[i], lm: toPts(r.landmarks[0]), w: toPts(r.worldLandmarks[0]) };
    } catch {
      /* skip unreadable frame */
    }
    out.push(frame);
    onProgress?.(i + 1, times.length);
  }
  return out;
}

export function evenTimes(t0: number, t1: number, n: number) {
  if (n <= 1) return [t0];
  const step = (t1 - t0) / (n - 1);
  return Array.from({ length: n }, (_, i) => t0 + i * step);
}

export const CONNECTIONS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
  [0, 11], [0, 12],
];
