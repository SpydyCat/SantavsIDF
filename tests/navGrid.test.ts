import { describe, expect, it } from 'vitest';
import { type Vec2, add, distance, scale } from '../src/core/math';
import { boxAt, circleOverlapsBox } from '../src/world/collision';
import { NavGrid } from '../src/world/NavGrid';

/** Follows the flow field from `start` in small steps until it ends (in the goal's cell); returns the path. */
function walk(grid: NavGrid, start: Vec2, maxSteps = 400): Vec2[] {
  const path = [start];
  let p = start;
  for (let i = 0; i < maxSteps; i++) {
    const dir = grid.direction(p);
    if (!dir) break;
    p = add(p, scale(dir, 0.1));
    path.push(p);
  }
  return path;
}

describe('NavGrid', () => {
  const wall = boxAt(0, 0, 10, 1); // x -5..5, z -0.5..0.5

  it('leads around a wall to the target without touching it', () => {
    const grid = new NavGrid(20, 20, [wall]);
    const goal = { x: 0, z: -4 };
    grid.update(goal);
    const path = walk(grid, { x: 0, z: 4 });
    const end = path[path.length - 1]!;
    // The field ends in the goal's cell; from there enemies walk straight at Santa.
    expect(distance(end, goal)).toBeLessThanOrEqual(grid.cellSize * Math.SQRT2);
    for (const p of path) expect(circleOverlapsBox(p, 0.45, wall)).toBe(false);
  });

  it('heads straight for a target in open ground', () => {
    const grid = new NavGrid(20, 20, []);
    grid.update({ x: 6, z: 0 });
    const dir = grid.direction({ x: -6, z: 0 });
    expect(dir?.x).toBeGreaterThan(0.9);
  });

  it('returns null when the target cannot be reached', () => {
    // A closed box around the target.
    const walls = [boxAt(5, 3, 4, 0.6), boxAt(5, 7, 4, 0.6), boxAt(3, 5, 0.6, 4), boxAt(7, 5, 0.6, 4)];
    const grid = new NavGrid(20, 20, walls);
    grid.update({ x: 5, z: 5 });
    expect(grid.direction({ x: -6, z: -6 })).toBeNull();
    expect(grid.stepsFrom({ x: -6, z: -6 })).toBe(-1);
  });

  it('follows a moving target', () => {
    const grid = new NavGrid(20, 20, []);
    grid.update({ x: 6, z: 0 });
    grid.update({ x: -6, z: 0 });
    // From a cell's center the next step is straight along the row.
    expect(grid.direction({ x: 0.25, z: 0.25 })).toEqual({ x: -1, z: 0 });
  });
});
