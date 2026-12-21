import type { Vec2 } from '../core/math';
import { type Box, circleOverlapsBox } from './collision';

const UNREACHED = -1;

/** 8-neighborhood offsets: [dc, dr]. Orthogonal first so ties prefer straight moves. */
const NEIGHBORS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * A walkability grid over the level plus a flow field toward one target
 * (Santa). Ground enemies that cannot walk straight at Santa follow the
 * field around walls. Recomputing it is a breadth-first search over the grid.
 */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly walkable: Uint8Array;
  private readonly distance: Int32Array;
  private readonly queue: Int32Array;
  /** Cell the flow field currently leads to; -2 before the first update. */
  private targetCell = -2;

  constructor(
    width: number,
    depth: number,
    solids: readonly Box[],
    readonly agentRadius = 0.55,
    readonly cellSize = 0.5,
  ) {
    this.minX = -width / 2;
    this.minZ = -depth / 2;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(depth / cellSize);
    const cells = this.cols * this.rows;
    this.walkable = new Uint8Array(cells).fill(1);
    this.distance = new Int32Array(cells).fill(UNREACHED);
    this.queue = new Int32Array(cells);
    for (const box of solids) this.markBlocked(box);
  }

  isWalkable(p: Vec2): boolean {
    const cell = this.cellAt(p);
    return cell >= 0 && this.walkable[cell] === 1;
  }

  /** Points the flow field at `target`. Cheap when the target has not changed cells. */
  update(target: Vec2): void {
    const start = this.cellAt(target);
    if (start === this.targetCell) return;
    this.targetCell = start;
    this.distance.fill(UNREACHED);
    if (start < 0) return;
    // The target's own cell may be marked blocked (Santa is slimmer than the agent radius); search from it anyway.
    let head = 0;
    let tail = 0;
    this.distance[start] = 0;
    this.queue[tail++] = start;
    while (head < tail) {
      const cell = this.queue[head++]!;
      const col = cell % this.cols;
      const row = (cell - col) / this.cols;
      const next = this.distance[cell]! + 1;
      for (const [dc, dr] of NEIGHBORS) {
        const n = this.neighbor(col, row, dc, dr);
        if (n < 0 || this.distance[n] !== UNREACHED) continue;
        this.distance[n] = next;
        this.queue[tail++] = n;
      }
    }
  }

  /** Unit direction to walk from `from` to get closer to the target, or null if the target is unreachable from here. */
  direction(from: Vec2): Vec2 | null {
    const cell = this.cellAt(from);
    if (cell < 0) return null;
    const col = cell % this.cols;
    const row = (cell - col) / this.cols;
    let best = -1;
    let bestDistance = this.distance[cell] === UNREACHED ? Number.MAX_SAFE_INTEGER : this.distance[cell]!;
    for (const [dc, dr] of NEIGHBORS) {
      const n = this.neighbor(col, row, dc, dr);
      if (n < 0) continue;
      const d = this.distance[n]!;
      if (d !== UNREACHED && d < bestDistance) {
        bestDistance = d;
        best = n;
      }
    }
    if (best < 0) return null;
    const center = this.cellCenter(best);
    const dx = center.x - from.x;
    const dz = center.z - from.z;
    const len = Math.hypot(dx, dz);
    return len > 1e-9 ? { x: dx / len, z: dz / len } : null;
  }

  /** Steps from `p`'s cell to the target, or -1 if unreachable. */
  stepsFrom(p: Vec2): number {
    const cell = this.cellAt(p);
    return cell < 0 ? UNREACHED : this.distance[cell]!;
  }

  private cellAt(p: Vec2): number {
    const col = Math.floor((p.x - this.minX) / this.cellSize);
    const row = Math.floor((p.z - this.minZ) / this.cellSize);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return -1;
    return row * this.cols + col;
  }

  private cellCenter(cell: number): Vec2 {
    const col = cell % this.cols;
    const row = (cell - col) / this.cols;
    return { x: this.minX + (col + 0.5) * this.cellSize, z: this.minZ + (row + 0.5) * this.cellSize };
  }

  /** Index of a walkable neighbor, or -1. Diagonals may not cut corners. */
  private neighbor(col: number, row: number, dc: number, dr: number): number {
    const c = col + dc;
    const r = row + dr;
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    const n = r * this.cols + c;
    if (this.walkable[n] !== 1) return -1;
    if (dc !== 0 && dr !== 0) {
      if (this.walkable[row * this.cols + c] !== 1 || this.walkable[r * this.cols + col] !== 1) return -1;
    }
    return n;
  }

  private markBlocked(box: Box): void {
    const r = this.agentRadius;
    const c0 = Math.max(0, Math.floor((box.minX - r - this.minX) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((box.maxX + r - this.minX) / this.cellSize));
    const r0 = Math.max(0, Math.floor((box.minZ - r - this.minZ) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((box.maxZ + r - this.minZ) / this.cellSize));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cell = row * this.cols + col;
        if (circleOverlapsBox(this.cellCenter(cell), r, box)) this.walkable[cell] = 0;
      }
    }
  }
}
