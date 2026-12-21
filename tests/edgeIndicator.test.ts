import { describe, expect, it } from 'vitest';
import { edgeIndicator, ndcToPixels } from '../src/ui/edgeIndicator';

describe('off-screen indicators', () => {
  it('shows nothing for a point on screen', () => {
    expect(edgeIndicator(0.5, -0.9, 0.05)).toBeNull();
    expect(edgeIndicator(1, 1, 0.05)).toBeNull();
  });

  it('pins a point off to one side to that edge, level with it', () => {
    const p = edgeIndicator(3, 0.6, 0.05);
    expect(p?.x).toBeCloseTo(0.95);
    expect(p?.y).toBeCloseTo(0.19);
  });

  it('pins a point off a corner to the corner', () => {
    const p = edgeIndicator(-4, -4, 0.1);
    expect(p).toEqual({ x: -0.9, y: -0.9 });
  });

  it('keeps the direction from the screen center', () => {
    const p = edgeIndicator(0.5, 2, 0);
    expect(p?.y).toBeCloseTo(1);
    expect(p?.x).toBeCloseTo(0.25);
  });

  it('converts device coordinates to pixels with y pointing down', () => {
    expect(ndcToPixels(-1, 1, 1280, 720)).toEqual({ x: 0, y: 0 });
    expect(ndcToPixels(0, 0, 1280, 720)).toEqual({ x: 640, y: 360 });
    expect(ndcToPixels(1, -1, 1280, 720)).toEqual({ x: 1280, y: 720 });
  });
});
