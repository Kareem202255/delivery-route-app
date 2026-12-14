import { describe, expect, it } from 'vitest';
import { fitSize, grayscaleContrast, shrinkSize } from './preprocess';

describe('shrinkSize (cloud upload)', () => {
  it('downscales to 2000px on the long side but never enlarges', () => {
    expect(shrinkSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(shrinkSize(3024, 4032)).toEqual({ width: 1500, height: 2000 });
    expect(shrinkSize(600, 400)).toEqual({ width: 600, height: 400 });
  });
});

describe('fitSize', () => {
  it('downscales big photos to 2000px on the long side', () => {
    expect(fitSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitSize(3000, 4000)).toEqual({ width: 1500, height: 2000 });
  });

  it('keeps mid-size images and enlarges small screenshots up to 2x', () => {
    expect(fitSize(1600, 1200)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(600, 400)).toEqual({ width: 1200, height: 800 });
  });
});

describe('grayscaleContrast', () => {
  it('converts to gray and stretches a low-contrast image to full range', () => {
    // Grey paper (180) with darker grey ink (120), coloured slightly.
    const px = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i++) {
      const v = i < 20 ? 120 : 180;
      px.set([v + 10, v, v - 10, 200], i * 4);
    }
    grayscaleContrast(px);
    expect([px[0], px[1], px[2], px[3]]).toEqual([0, 0, 0, 255]);
    expect([px[396], px[397], px[398]]).toEqual([255, 255, 255]);
  });

  it('only grays an already high-contrast image (keeps anti-aliased edges)', () => {
    const px = new Uint8ClampedArray([10, 10, 10, 255, 128, 128, 128, 255, ...Array(98 * 4).fill(250)]);
    grayscaleContrast(px);
    expect(px[0]).toBe(10);
    expect(px[4]).toBe(128);
  });

  it('leaves a flat image alone instead of amplifying noise', () => {
    const px = new Uint8ClampedArray([200, 200, 200, 255, 205, 205, 205, 255]);
    grayscaleContrast(px);
    expect(px[0]).toBe(200);
    expect(px[4]).toBe(205);
  });
});
