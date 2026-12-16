/** Helpers for reading frames out of a video file in the browser (works on iPhone Safari). */

export function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    let done = false;
    const timer = setTimeout(() => {
      if (!done) reject(new Error('This video could not be opened. Try an .MOV or .MP4 from your Photos.'));
    }, 20000);
    v.addEventListener('error', () => {
      done = true;
      clearTimeout(timer);
      reject(new Error('This video format is not supported by the browser.'));
    });
    v.addEventListener(
      'loadeddata',
      () => {
        done = true;
        clearTimeout(timer);
        resolve(v);
      },
      { once: true },
    );
    v.src = url;
    v.load();
    // iPhone Safari sometimes needs a play/pause before frames become available.
    v.play()
      .then(() => v.pause())
      .catch(() => {});
  });
}

export function seek(v: HTMLVideoElement, t: number): Promise<void> {
  const target = Math.max(0, Math.min(t, (v.duration || 0) - 0.001));
  return new Promise((resolve) => {
    if (Math.abs(v.currentTime - target) < 0.0005 && v.readyState >= 2) {
      resolve();
      return;
    }
    let finished = false;
    const end = () => {
      if (finished) return;
      finished = true;
      v.removeEventListener('seeked', end);
      // let Safari paint the new frame
      requestAnimationFrame(() => resolve());
    };
    v.addEventListener('seeked', end);
    setTimeout(end, 2500);
    v.currentTime = target;
  });
}

/** Draws the current video frame onto a canvas no wider than maxW. */
export function grab(v: HTMLVideoElement, maxW: number, canvas?: HTMLCanvasElement) {
  const scale = Math.min(1, maxW / v.videoWidth);
  const c = canvas ?? document.createElement('canvas');
  const w = Math.round(v.videoWidth * scale);
  const h = Math.round(v.videoHeight * scale);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: false })!;
  ctx.drawImage(v, 0, 0, w, h);
  return c;
}

export function canvasToJpeg(c: HTMLCanvasElement, quality = 0.82) {
  return c.toDataURL('image/jpeg', quality);
}

/** Runs video jobs one at a time so two tasks never fight over the same video's position. */
export function makeQueue() {
  let p: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const r = p.then(fn);
    p = r.catch(() => {});
    return r;
  };
}
export type VideoQueue = ReturnType<typeof makeQueue>;
