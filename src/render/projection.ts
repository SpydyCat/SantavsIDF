import { type Camera, Vector3 } from 'three';
import type { Vec2 } from '../core/math';

/** A ground point at some height, as seen through the camera. */
export interface Projected {
  /** Normalized device coordinates: x right, y up, ±1 at the screen edges. */
  ndcX: number;
  ndcY: number;
}

export type Projector = (p: Vec2, height: number) => Projected;

/** Projects world points through `camera`. Points behind the camera are mirrored so they still point the right way. */
export function cameraProjector(camera: Camera): Projector {
  const v = new Vector3();
  return (p, height) => {
    v.set(p.x, height, p.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = v.z > 0;
    v.applyMatrix4(camera.projectionMatrix);
    return behind ? { ndcX: -v.x, ndcY: -v.y } : { ndcX: v.x, ndcY: v.y };
  };
}
