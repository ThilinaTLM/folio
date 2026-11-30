/**
 * The image viewer's zoom and pan maths, kept pure. A view is the image's top-left corner `(x, y)` in viewport
 * pixels and a `scale` (viewport pixels per image pixel); the image is drawn with `translate(x, y) scale(s)`.
 */
export interface Size {
  w: number;
  h: number;
}
export interface View {
  scale: number;
  x: number;
  y: number;
}

export const MAX_SCALE = 8;
/** Above this the picture is drawn with hard pixels (pixel art, screenshots). */
export const PIXELATE_ABOVE = 2;
const STEP = 1.25;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The scale that shows the whole image in the viewport; small images are not enlarged. */
export function fitScale(vp: Size, img: Size): number {
  if (vp.w <= 0 || vp.h <= 0 || img.w <= 0 || img.h <= 0) return 1;
  return Math.min(vp.w / img.w, vp.h / img.h, 1);
}

/** Keep the image on screen: centred on an axis where it is smaller than the viewport, else no gap at the edges. */
export function clampView(v: View, vp: Size, img: Size): View {
  const fit = fitScale(vp, img);
  const scale = clamp(v.scale, fit, Math.max(MAX_SCALE, fit));
  const axis = (pos: number, vpLen: number, imgLen: number) => {
    const len = imgLen * scale;
    return len <= vpLen ? (vpLen - len) / 2 : clamp(pos, vpLen - len, 0);
  };
  return { scale, x: axis(v.x, vp.w, img.w), y: axis(v.y, vp.h, img.h) };
}

/** The image at `scale`, centred. */
export const centered = (scale: number, vp: Size, img: Size): View =>
  clampView({ scale, x: 0, y: 0 }, vp, img);

export const fitView = (vp: Size, img: Size): View => centered(fitScale(vp, img), vp, img);

/** Change the scale so the image point under `(px, py)` (viewport coordinates) stays under it. */
export function zoomAt(v: View, scale: number, px: number, py: number, vp: Size, img: Size): View {
  const fit = fitScale(vp, img);
  const next = clamp(scale, fit, Math.max(MAX_SCALE, fit));
  const k = next / v.scale;
  return clampView({ scale: next, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, vp, img);
}

/** One keyboard or button step in (`1`) or out (`-1`); lands exactly on fit and on 100% when it passes them. */
export function stepScale(scale: number, dir: 1 | -1, fit: number): number {
  const next = scale * STEP ** dir;
  const stops = [fit, 1].filter((s) => s >= fit);
  for (const s of stops) if ((scale - s) * (next - s) < 0) return s;
  return next;
}

/** Wheel delta to a zoom factor (a pinch on a trackpad arrives as ctrl+wheel with small deltas). */
export function wheelFactor(deltaY: number, deltaMode = 0, pinch = false): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-clamp(px, -120, 120) * (pinch ? 0.01 : 0.0025));
}

export const isFit = (v: View, vp: Size, img: Size) => Math.abs(v.scale - fitScale(vp, img)) < 1e-3;

/** Where a double-click or double-tap goes: from fit to 100% (200% if fit already is 100%), otherwise back to fit. */
export function toggleScale(v: View, vp: Size, img: Size): number {
  const fit = fitScale(vp, img);
  if (!isFit(v, vp, img)) return fit;
  return fit >= 1 - 1e-3 ? 2 : 1;
}

export const percent = (scale: number) => `${Math.round(scale * 100)}%`;

export const pixelated = (scale: number) => scale > PIXELATE_ABOVE;
