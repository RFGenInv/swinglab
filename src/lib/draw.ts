import { CONNECTIONS } from './pose';
import type { Bats } from './types';
import { sidesFor } from './analysis';

type P2 = { x: number; y: number };

/** Draws the skeleton. `pts` are in video pixels; `s` scales them to the canvas. */
export function drawSkeleton(ctx: CanvasRenderingContext2D, pts: P2[], s: number, bats: Bats) {
  const { front } = sidesFor(bats);
  const frontSet = new Set([front.sh, front.el, front.wr, front.hip, front.kn, front.an, front.he, front.ft]);
  const lw = Math.max(2, 4 * s * (ctx.canvas.width / 600));
  ctx.lineCap = 'round';
  for (const [a, b] of CONNECTIONS) {
    if (a === 0 || b === 0) continue;
    const isFront = frontSet.has(a) && frontSet.has(b);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = lw + 3;
    ctx.beginPath();
    ctx.moveTo(pts[a].x * s, pts[a].y * s);
    ctx.lineTo(pts[b].x * s, pts[b].y * s);
    ctx.stroke();
    ctx.strokeStyle = isFront ? '#ff7a1a' : '#39ff88';
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  for (let i = 11; i <= 32; i++) {
    if (i >= 17 && i <= 22) continue; // skip finger points
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pts[i].x * s, pts[i].y * s, lw * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // head marker
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(pts[0].x * s, pts[0].y * s, lw * 3, 0, Math.PI * 2);
  ctx.stroke();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number) {
  ctx.font = `800 ${size}px -apple-system, system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  const pad = size * 0.3;
  const bx = Math.min(Math.max(4, x - w / 2 - pad), ctx.canvas.width - w - pad * 2 - 4);
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(bx, y - size, w + pad * 2, size * 1.35);
  ctx.fillStyle = color;
  ctx.fillText(text, bx + pad, y);
}

/**
 * Open-side view reference lines: yellow = head & front knee at foot strike,
 * magenta = head at contact. The gap between the two head lines is the head drift.
 */
export function drawDriftLines(
  ctx: CanvasRenderingContext2D,
  s: number,
  headStrikeX: number,
  kneeStrikeX: number,
  headContactX: number | null,
  driftIn: number | undefined,
) {
  const h = ctx.canvas.height;
  const fs = Math.max(13, ctx.canvas.width / 30);
  ctx.setLineDash([]);
  ctx.lineWidth = Math.max(3, ctx.canvas.width / 160);
  ctx.strokeStyle = '#ffe600';
  ctx.beginPath();
  ctx.moveTo(headStrikeX * s, 0);
  ctx.lineTo(headStrikeX * s, h);
  ctx.stroke();
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(kneeStrikeX * s, h * 0.45);
  ctx.lineTo(kneeStrikeX * s, h);
  ctx.stroke();
  ctx.setLineDash([]);
  label(ctx, 'Strike', headStrikeX * s, fs * 1.4, '#ffe600', fs);
  if (headContactX != null) {
    ctx.strokeStyle = '#ff2bd6';
    ctx.beginPath();
    ctx.moveTo(headContactX * s, 0);
    ctx.lineTo(headContactX * s, h);
    ctx.stroke();
    const txt = driftIn != null ? `Head ${driftIn >= 0 ? '+' : ''}${driftIn.toFixed(1)} in` : 'Contact';
    label(ctx, txt, headContactX * s, fs * 3, '#ff2bd6', fs);
  }
}
