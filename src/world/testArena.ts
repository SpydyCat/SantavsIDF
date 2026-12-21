import { type LevelGeometry, crate, fence, perimeter, wall } from './geometry';

/**
 * A small walled yard for testing movement and combat before real levels exist.
 * Smoke tests rely on these numbers: Santa spawns at the origin, and the wall
 * directly to his right starts at x = 8.
 */
export function testArena(): LevelGeometry {
  return {
    width: 40,
    depth: 30,
    groundColor: 0x6f6a62,
    spawn: { x: 0, z: 0 },
    solids: [
      ...perimeter(40, 30),
      wall(8.5, 0, 1, 8),
      wall(-6, -6, 8, 1),
      crate(-4, 4),
      crate(-2.6, 4.2, 1.2, 0x7d8a6a),
      crate(4, -3, 1.6, 0x6b7380),
      crate(12, 6),
      crate(13.4, 6.4, 1.2, 0x7d8a6a),
      fence(-5, -11, 14, 0.2),
    ],
  };
}
