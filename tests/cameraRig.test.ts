import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/render/CameraRig';
import { MAX_SHAKE } from '../src/render/juice';

describe('CameraRig', () => {
  it('keeps the minimum view rectangle in frame for wide, standard and tall screens', () => {
    for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1, 9 / 16]) {
      const rig = new CameraRig(aspect, { minViewWidth: 26, minViewDepth: 16 });
      rig.snapTo({ x: 10, z: -5 });
      for (const [dx, dz] of [
        [-13, -8],
        [13, -8],
        [-13, 8],
        [13, 8],
      ] as const) {
        expect(rig.isOnScreen({ x: 10 + dx, z: -5 + dz }, 0, 0), `aspect ${aspect.toFixed(2)}`).toBe(true);
      }
    }
  });

  it('does not pull back much further than needed', () => {
    const rig = new CameraRig(16 / 9, { minViewWidth: 26, minViewDepth: 16 });
    rig.snapTo({ x: 0, z: 0 });
    // A slightly larger rectangle must already poke out of frame on some side.
    const corners = [
      [-15, -10],
      [15, -10],
      [-15, 10],
      [15, 10],
    ] as const;
    const allVisible = corners.every(([x, z]) => rig.isOnScreen({ x, z }, 0, 0));
    expect(allVisible).toBe(false);
  });

  it('screen shake shifts the whole picture by exactly its offset, then restores the camera', () => {
    const rig = new CameraRig(16 / 9);
    rig.snapTo({ x: 4, z: 6 });
    const steady = rig.camera.projectionMatrix.clone();
    for (const point of [new Vector3(4, 0, 6), new Vector3(-6, 2.5, 12), new Vector3(14, 0, -1)]) {
      const before = point.clone().project(rig.camera);
      rig.drawShaken({ x: 0.03, y: -0.02 }, () => {
        const during = point.clone().project(rig.camera);
        expect(during.x - before.x).toBeCloseTo(0.03, 9);
        expect(during.y - before.y).toBeCloseTo(-0.02, 9);
      });
    }
    expect(rig.camera.projectionMatrix.equals(steady)).toBe(true);
  });

  it('screen shake never carries anything that passed the on-screen test out of frame', () => {
    const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * MAX_SHAKE, y: y * MAX_SHAKE })));
    const escaped: string[] = [];
    for (const aspect of [21 / 9, 16 / 9, 1, 9 / 16]) {
      const rig = new CameraRig(aspect);
      rig.snapTo({ x: 4, z: 6 });
      let checked = 0;
      for (let x = -30; x <= 38; x += 0.5) {
        for (let z = -30; z <= 42; z += 0.5) {
          for (const height of [0, 2.5]) {
            // Only the band along the edges can be shaken out; deeper inside is safe by a wide margin.
            if (!rig.isOnScreen({ x, z }, height) || rig.isOnScreen({ x, z }, height, 0.12)) continue;
            checked++;
            for (const offset of corners) {
              rig.drawShaken(offset, () => {
                if (!rig.isOnScreen({ x, z }, height, 0)) escaped.push(`aspect ${aspect.toFixed(2)} at ${x}, ${z}, ${height}`);
              });
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(100);
    }
    expect(escaped).toEqual([]);
  });

  it('reports far-away points as off screen', () => {
    const rig = new CameraRig(16 / 9);
    rig.snapTo({ x: 0, z: 0 });
    expect(rig.isOnScreen({ x: 0, z: 0 })).toBe(true);
    expect(rig.isOnScreen({ x: 60, z: 0 })).toBe(false);
    expect(rig.isOnScreen({ x: 0, z: -60 })).toBe(false);
    expect(rig.isOnScreen({ x: 0, z: 60 })).toBe(false);
  });

  it('a margin shrinks the on-screen area', () => {
    const rig = new CameraRig(16 / 9, { minViewWidth: 26, minViewDepth: 16 });
    rig.snapTo({ x: 0, z: 0 });
    // Find a point just inside the right edge with no margin.
    let x = 0;
    while (rig.isOnScreen({ x: x + 0.05, z: 0 }, 0, 0)) x += 0.05;
    expect(rig.isOnScreen({ x, z: 0 }, 0, 0)).toBe(true);
    expect(rig.isOnScreen({ x, z: 0 }, 0, 0.1)).toBe(false);
  });

  it('groundPointAt is the inverse of projecting a ground point', () => {
    const rig = new CameraRig(16 / 9);
    rig.snapTo({ x: 3, z: 2 });
    const center = rig.groundPointAt(0, 0);
    expect(center).not.toBeNull();
    expect(center!.x).toBeCloseTo(3, 4);
    expect(center!.z).toBeCloseTo(2, 4);
  });

  it('screen up is world -Z (the camera looks north)', () => {
    const rig = new CameraRig(16 / 9);
    rig.snapTo({ x: 0, z: 0 });
    const top = rig.groundPointAt(0, 0.5)!;
    const bottom = rig.groundPointAt(0, -0.5)!;
    expect(top.z).toBeLessThan(bottom.z);
    const right = rig.groundPointAt(0.5, 0)!;
    expect(right.x).toBeGreaterThan(0);
  });

  it('follows its goal smoothly and converges', () => {
    const rig = new CameraRig(16 / 9);
    rig.snapTo({ x: 0, z: 0 });
    rig.update(1 / 60, { x: 10, z: 0 });
    const afterOneStep = rig.focusPoint.x;
    expect(afterOneStep).toBeGreaterThan(0);
    expect(afterOneStep).toBeLessThan(10);
    for (let i = 0; i < 600; i++) rig.update(1 / 60, { x: 10, z: 0 });
    expect(rig.focusPoint.x).toBeCloseTo(10, 3);
  });

  it('setMinimumView zooms out for a larger area', () => {
    const rig = new CameraRig(16 / 9, { minViewWidth: 20, minViewDepth: 12 });
    const before = rig.viewDistance;
    rig.setMinimumView(30, 18);
    expect(rig.viewDistance).toBeGreaterThan(before);
  });
});
