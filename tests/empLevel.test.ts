import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../src/core/math';
import { EMP_LEVEL } from '../src/content/levels/emp';
import { inZone } from '../src/game/level';
import { circleOverlapsBox } from '../src/world/collision';
import { NavGrid } from '../src/world/NavGrid';

const level = EMP_LEVEL;
const { geometry } = level;
const allBoxes = geometry.solids.map((s) => s.box);
const openBoxes = geometry.solids.filter((s) => s.gate !== level.relayGate).map((s) => s.box);

/** Steps from the spawn to `p` on a nav grid over `boxes`, or -1 if `p` cannot be reached. */
function stepsFromSpawn(boxes: typeof allBoxes): (p: Vec2) => number {
  const grid = new NavGrid(geometry.width, geometry.depth, boxes);
  grid.update(geometry.spawn);
  return (p) => grid.stepsFrom(p);
}

/** Every spot the player or an enemy has to stand on or walk to, with a name for failure messages. */
function spots(): { name: string; at: Vec2; radius: number }[] {
  return [
    ...level.relays.map((r) => ({ name: `relay ${r.id}`, at: r.at, radius: 0.65 })),
    { name: 'plant site', at: level.plantSite, radius: 0.6 },
    ...level.checkpoints.map((c) => ({ name: `checkpoint ${c.id}`, at: c.at, radius: 0.45 })),
    ...level.memories.map((m) => ({ name: `memory ${m.id}`, at: m.at, radius: 0.45 })),
    ...level.encounters.flatMap((e) => [
      ...e.enemies.map((enemy, i) => ({ name: `${e.id} enemy ${i}`, at: enemy.at, radius: 0.55 })),
      ...(e.devices ?? []).map((d) => ({ name: `device ${d.id}`, at: d.at, radius: 0.5 })),
    ]),
    ...level.defendWaves.flatMap((w) => w.enemies.map((enemy, i) => ({ name: `wave ${w.at}s enemy ${i}`, at: enemy.at, radius: 0.55 }))),
  ];
}

const behindGate = (p: Vec2) => p.z < -37;

/** No spot Santa can reach is further than this from cover (Design Doc §4.4: no long empty runs). */
const COVER_REACH = 5;

/** What Santa can hide behind: every solid except fences (see-through), the gate (it opens) and the outer walls. */
function coverBoxes(): typeof allBoxes {
  const inside = (b: (typeof allBoxes)[number]) =>
    b.maxX > -geometry.width / 2 && b.minX < geometry.width / 2 && b.maxZ > -geometry.depth / 2 && b.minZ < geometry.depth / 2;
  return geometry.solids.filter((s) => s.style !== 'fence' && !s.gate).map((s) => s.box).filter(inside);
}

describe('EMP level data', () => {
  it('has unique ids', () => {
    const unique = (ids: string[]) => new Set(ids).size === ids.length;
    expect(unique(level.relays.map((r) => r.id))).toBe(true);
    expect(unique(level.encounters.map((e) => e.id))).toBe(true);
    expect(unique(level.encounters.flatMap((e) => (e.devices ?? []).map((d) => d.id)))).toBe(true);
    expect(unique(level.checkpoints.map((c) => c.id))).toBe(true);
    expect(unique(level.memories.map((m) => m.id))).toBe(true);
    expect(unique(level.announcements.map((a) => a.id))).toBe(true);
  });

  it('has three relays, three memories and a gate', () => {
    expect(level.relays).toHaveLength(3);
    expect(level.memories).toHaveLength(3);
    expect(geometry.solids.some((s) => s.gate === level.relayGate)).toBe(true);
  });

  it('places nothing inside a solid or outside the level', () => {
    for (const spot of spots()) {
      const inside = allBoxes.some((box) => circleOverlapsBox(spot.at, spot.radius, box));
      expect(inside, `${spot.name} overlaps a solid`).toBe(false);
      expect(Math.abs(spot.at.x) < geometry.width / 2 && Math.abs(spot.at.z) < geometry.depth / 2, `${spot.name} is outside`).toBe(true);
    }
  });

  it('keeps the plaza sealed until the gate opens', () => {
    const closed = stepsFromSpawn(allBoxes);
    for (const spot of spots()) {
      const reachable = closed(spot.at) >= 0;
      expect(reachable, `${spot.name} reachability with the gate shut`).toBe(!behindGate(spot.at));
    }
  });

  it('can reach every spot once the gate is open', () => {
    const open = stepsFromSpawn(openBoxes);
    for (const spot of spots()) expect(open(spot.at), `${spot.name} unreachable`).toBeGreaterThanOrEqual(0);
  });

  it('keeps cover within a few steps of every spot Santa can reach', () => {
    const open = stepsFromSpawn(openBoxes);
    const cover = coverBoxes();
    for (let z = -geometry.depth / 2 + 0.5; z < geometry.depth / 2; z++) {
      for (let x = -geometry.width / 2 + 0.5; x < geometry.width / 2; x++) {
        if (open({ x, z }) < 0) continue;
        const nearest = Math.min(...cover.map((b) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ))));
        expect(nearest, `(${x}, ${z}) is ${nearest.toFixed(1)} from cover`).toBeLessThanOrEqual(COVER_REACH);
      }
    }
  });

  it('respawns Santa inside each checkpoint zone, in level order', () => {
    for (const checkpoint of level.checkpoints) expect(inZone(checkpoint.at, checkpoint.zone), checkpoint.id).toBe(true);
    const order = level.checkpoints.map((c) => c.at.z);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
  });

  it('times the defend waves in order, inside the charge', () => {
    const times = level.defendWaves.map((w) => w.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('keeps PA lines and signs short enough to read in combat', () => {
    for (const line of level.announcements) expect(line.text.length, line.id).toBeLessThanOrEqual(120);
    for (const sign of level.signs) expect(sign.text.length, sign.text).toBeLessThanOrEqual(75);
    for (const memory of level.memories) {
      expect(memory.lines.length).toBeGreaterThanOrEqual(2);
      for (const line of memory.lines) expect(line.length, memory.id).toBeLessThanOrEqual(130);
    }
  });
});
