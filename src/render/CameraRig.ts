import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { type Vec2, clamp, damp, lerpVec } from '../core/math';

export interface CameraRigOptions {
  /** Vertical field of view in degrees. */
  fovDegrees: number;
  /** Camera angle below the horizon in degrees (90 would be straight down). */
  pitchDegrees: number;
  /** Ground width (world units) that is always visible around the focus point, whatever the aspect ratio. */
  minViewWidth: number;
  /** Ground depth (world units) that is always visible around the focus point. */
  minViewDepth: number;
  /** How quickly the camera catches up with its goal. Higher is snappier. */
  followSharpness: number;
}

/** Furthest the camera may pull back. Must stay well under the far clip plane. */
const MAX_VIEW_DISTANCE = 150;
const FAR_CLIP = 500;
/**
 * World units of the guaranteed view kept clear around Santa when the camera
 * leans away from him: at the sides, and at the top and bottom (more there,
 * since his head reaches up the screen).
 */
const KEEP_CLEAR = { side: 2, end: 3 };

const DEFAULT_OPTIONS: CameraRigOptions = {
  fovDegrees: 40,
  pitchDegrees: 55,
  minViewWidth: 26,
  minViewDepth: 16,
  followSharpness: 7,
};

/**
 * Fixed-angle 3/4 top-down camera (Design Doc §4.1). It pulls back far enough
 * that a minimum ground rectangle is always in frame, and it answers whether a
 * point is on screen, which is what enforces the no-off-screen-hits rule.
 */
export class CameraRig {
  readonly camera: PerspectiveCamera;
  private readonly options: CameraRigOptions;
  private readonly baseView: { width: number; depth: number };
  private focus: Vec2 = { x: 0, z: 0 };
  private distance = 20;
  private readonly scratch = new Vector3();
  private readonly scratchFar = new Vector3();

  constructor(aspect: number, options: Partial<CameraRigOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.baseView = { width: this.options.minViewWidth, depth: this.options.minViewDepth };
    this.camera = new PerspectiveCamera(this.options.fovDegrees, aspect, 0.5, FAR_CLIP);
    this.setAspect(aspect);
  }

  get focusPoint(): Vec2 {
    return { x: this.focus.x, z: this.focus.z };
  }

  get viewDistance(): number {
    return this.distance;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.distance = this.solveDistance();
    this.place();
  }

  /** Changes the guaranteed visible ground area (per-level zoom variance, Design Doc §4.1). */
  setMinimumView(width: number, depth: number): void {
    this.options.minViewWidth = width;
    this.options.minViewDepth = depth;
    this.distance = this.solveDistance();
    this.place();
  }

  /** Back to the view the rig was built with, after an arena widened it. */
  resetMinimumView(): void {
    this.setMinimumView(this.baseView.width, this.baseView.depth);
  }

  /** `goal` moved as little as needed for `subject` to stay inside the guaranteed view around it, clear of its edges. */
  keepInView(subject: Vec2, goal: Vec2): Vec2 {
    const reachX = Math.max(0, this.options.minViewWidth / 2 - KEEP_CLEAR.side);
    const reachZ = Math.max(0, this.options.minViewDepth / 2 - KEEP_CLEAR.end);
    return {
      x: subject.x + clamp(goal.x - subject.x, -reachX, reachX),
      z: subject.z + clamp(goal.z - subject.z, -reachZ, reachZ),
    };
  }

  snapTo(goal: Vec2): void {
    this.focus = { x: goal.x, z: goal.z };
    this.place();
  }

  update(dt: number, goal: Vec2): void {
    this.focus = lerpVec(this.focus, goal, damp(this.options.followSharpness, dt));
    this.place();
  }

  /**
   * Draws one frame with the whole picture shifted by `offset` in normalized
   * screen units (screen shake), then puts the camera straight back. The
   * shift is the same for every point, near or far, so its size alone bounds
   * how far anything moves. The on-screen test and aiming always see the
   * steady camera.
   */
  drawShaken(offset: { x: number; y: number }, draw: () => void): void {
    if (offset.x === 0 && offset.y === 0) {
      draw();
      return;
    }
    // In a perspective projection these two terms add a constant to every projected x and y.
    const m = this.camera.projectionMatrix.elements;
    m[8] -= offset.x;
    m[9] -= offset.y;
    draw();
    this.camera.updateProjectionMatrix();
  }

  /**
   * True if the ground point at the given height projects inside the frame,
   * shrunk on every side by `margin` (in normalized screen units, 0–1).
   */
  isOnScreen(point: Vec2, height = 1, margin = 0.04): boolean {
    const p = this.scratch.set(point.x, height, point.z).project(this.camera);
    const limit = 1 - margin;
    return p.z > -1 && p.z < 1 && Math.abs(p.x) <= limit && Math.abs(p.y) <= limit;
  }

  /** Where the ray through a screen point (normalized device coordinates) meets the plane y = `height`. */
  groundPointAt(ndcX: number, ndcY: number, height = 0): Vec2 | null {
    const near = this.scratch.set(ndcX, ndcY, -1).unproject(this.camera);
    const far = this.scratchFar.set(ndcX, ndcY, 1).unproject(this.camera);
    const dirY = far.y - near.y;
    if (Math.abs(dirY) < 1e-9) return null;
    const t = (height - near.y) / dirY;
    if (t < 0) return null;
    return { x: near.x + (far.x - near.x) * t, z: near.z + (far.z - near.z) * t };
  }

  private place(): void {
    const pitch = MathUtils.degToRad(this.options.pitchDegrees);
    this.camera.position.set(
      this.focus.x,
      Math.sin(pitch) * this.distance,
      this.focus.z + Math.cos(pitch) * this.distance,
    );
    this.camera.lookAt(this.focus.x, 0, this.focus.z);
    this.camera.updateMatrixWorld(true);
  }

  /**
   * Smallest camera distance at which the minimum view rectangle fits in frame (binary search).
   * The search stays well inside the far clip plane; past it nothing is "on screen" and the
   * fit test would stop being monotonic.
   */
  private solveDistance(): number {
    const savedFocus = this.focus;
    this.focus = { x: 0, z: 0 };
    let tooClose = this.camera.near;
    let farEnough = MAX_VIEW_DISTANCE;
    for (let i = 0; i < 50; i++) {
      const mid = (tooClose + farEnough) / 2;
      this.distance = mid;
      this.place();
      if (this.fitsMinimumView()) farEnough = mid;
      else tooClose = mid;
    }
    this.focus = savedFocus;
    return farEnough;
  }

  /** The small margin keeps the guaranteed rectangle off the exact frame edge, where float rounding decides. */
  private fitsMinimumView(): boolean {
    const hw = this.options.minViewWidth / 2;
    const hd = this.options.minViewDepth / 2;
    const margin = 0.01;
    return (
      this.isOnScreen({ x: -hw, z: -hd }, 0, margin) &&
      this.isOnScreen({ x: hw, z: -hd }, 0, margin) &&
      this.isOnScreen({ x: -hw, z: hd }, 0, margin) &&
      this.isOnScreen({ x: hw, z: hd }, 0, margin)
    );
  }
}
