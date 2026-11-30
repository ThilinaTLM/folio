import { describe, expect, it } from 'vitest';
import {
  centered,
  clampView,
  fitScale,
  fitView,
  isFit,
  percent,
  pixelated,
  stepScale,
  toggleScale,
  wheelFactor,
  zoomAt,
} from './zoom.ts';

const vp = { w: 800, h: 600 };
const photo = { w: 6000, h: 4000 };

describe('fit', () => {
  it('shows the whole image and never enlarges a small one', () => {
    expect(fitScale(vp, photo)).toBeCloseTo(0.1333, 3);
    expect(fitScale(vp, { w: 100, h: 50 })).toBe(1);
    expect(fitScale({ w: 0, h: 0 }, photo)).toBe(1);
  });
  it('centres', () => {
    const v = fitView(vp, photo);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo((600 - 4000 * v.scale) / 2);
  });
});

describe('clampView', () => {
  it('clamps the scale to fit … 800%', () => {
    expect(clampView({ scale: 20, x: 0, y: 0 }, vp, photo).scale).toBe(8);
    expect(clampView({ scale: 0.01, x: 0, y: 0 }, vp, photo).scale).toBeCloseTo(
      fitScale(vp, photo),
    );
  });
  it('leaves no gap at the edges of a large image', () => {
    const v = clampView({ scale: 1, x: 500, y: -99999 }, vp, photo);
    expect(v.x).toBe(0);
    expect(v.y).toBe(600 - 4000);
  });
  it('centres an axis that fits', () => {
    expect(centered(1, vp, { w: 400, h: 2000 }).x).toBe(200);
  });
});

describe('zoomAt', () => {
  it('keeps the point under the cursor still', () => {
    const v0 = centered(1, vp, photo);
    const px = 300;
    const py = 200;
    const ix = (px - v0.x) / v0.scale;
    const iy = (py - v0.y) / v0.scale;
    const v1 = zoomAt(v0, 2.5, px, py, vp, photo);
    expect(v1.scale).toBe(2.5);
    expect(v1.x + ix * 2.5).toBeCloseTo(px);
    expect(v1.y + iy * 2.5).toBeCloseTo(py);
  });
  it('zooming out to fit recentres', () => {
    const v = zoomAt(centered(1, vp, photo), 0.001, 10, 10, vp, photo);
    expect(isFit(v, vp, photo)).toBe(true);
    expect(v.x).toBeCloseTo(0);
  });
});

describe('stepScale', () => {
  it('multiplies and lands on 100% and fit', () => {
    expect(stepScale(1, 1, 0.1)).toBe(1.25);
    expect(stepScale(0.9, 1, 0.1)).toBe(1);
    expect(stepScale(1.1, -1, 0.1)).toBe(1);
    expect(stepScale(0.11, -1, 0.1)).toBe(0.1);
  });
});

describe('wheelFactor', () => {
  it('zooms in on negative delta, out on positive, faster for a pinch', () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1);
    expect(wheelFactor(100)).toBeLessThan(1);
    expect(wheelFactor(-5, 0, true)).toBeGreaterThan(wheelFactor(-5, 0, false));
  });
  it('bounds a huge delta', () => {
    expect(wheelFactor(-1e6)).toBe(wheelFactor(-120));
  });
});

describe('toggle and labels', () => {
  it('goes fit → 100% → fit', () => {
    const fit = fitView(vp, photo);
    expect(toggleScale(fit, vp, photo)).toBe(1);
    expect(toggleScale(centered(1, vp, photo), vp, photo)).toBeCloseTo(fitScale(vp, photo));
  });
  it('goes to 200% for an image that already shows at 100%', () => {
    const small = { w: 100, h: 50 };
    expect(toggleScale(fitView(vp, small), vp, small)).toBe(2);
  });
  it('formats and pixelates above 200%', () => {
    expect(percent(0.1333)).toBe('13%');
    expect(pixelated(2)).toBe(false);
    expect(pixelated(2.01)).toBe(true);
  });
});
