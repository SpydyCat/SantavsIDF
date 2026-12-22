import { type Vec2, add, dot, length, lerpVec, normalize, scale, sub } from '../core/math';
import type { Rng } from '../core/random';
import { type Strike, sideOf, zoneAt } from '../entities/body';
import type { Device } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import type { Hit, HitOutcome, Team } from '../entities/hits';
import type { Explosive, Projectile } from '../entities/Projectile';
import type { Santa } from '../entities/Santa';
import type { GameEvent } from '../game/events';
import { type Box, raycastBoxes } from '../world/collision';
import { type RingWall, firstRingHit } from '../world/ring';
import { segmentCircleT } from './combat';

export interface ProjectileWorld {
  readonly solids: readonly Box[];
  readonly barriers: readonly RingWall[];
  readonly enemies: readonly Enemy[];
  readonly devices: readonly Device[];
  readonly santa: Santa;
  readonly rng: Rng;
  hitEnemy(enemy: Enemy, hit: Hit): HitOutcome;
  hitDevice(device: Device, hit: Hit): void;
  hitSanta(hit: Hit): void;
  explode(pos: Vec2, explosive: Explosive, team: Team): void;
  emit(event: GameEvent): void;
}

/** How far in front of a wall an impact is placed, so explosions are not buried in it. */
const WALL_STANDOFF = 0.05;
/** Shootable devices (jammer pylons) stand this tall. */
const DEVICE_TOP = 2.6;

/** Moves one projectile a step and resolves anything it hits. Sets `alive = false` when it is spent. */
export function stepProjectile(p: Projectile, dt: number, world: ProjectileWorld): void {
  if (!p.alive) return;
  p.prevPos = p.pos;
  p.prevHeight = p.height;
  const next = add(p.pos, scale(p.vel, dt));
  const run = length(scale(p.vel, dt));
  p.life -= dt;

  const wall = raycastBoxes(p.pos, next, world.solids, (b) => b.blocksShots);
  const shell = firstRingHit(p.pos, next, world.barriers);
  const ground = groundT(p, run);
  const stopT = Math.min(wall ? wall.t : 1, shell ?? 1, ground ?? 1);
  const target = firstTarget(p, next, stopT, run, world);

  if (target) {
    const impact = lerpVec(p.pos, next, target.t);
    const from = add(impact, scale(normalize(p.vel), -1));
    const hit: Hit = { kind: p.kind === 'present' ? 'present' : 'bullet', damage: p.damage, from };
    if (p.caliber) {
      hit.round = { caliber: p.caliber, power: p.power, strike: target.strike, armorRoll: world.rng(), fatalRoll: world.rng() };
    }
    if (target.enemy) world.hitEnemy(target.enemy, hit);
    else if (target.device) world.hitDevice(target.device, hit);
    else world.hitSanta(hit);
    detonate(p, impact, target.t, run, world);
    return;
  }

  if (ground !== null && ground <= stopT) {
    detonate(p, lerpVec(p.pos, next, ground), ground, run, world);
    world.emit({ type: 'roundGrounded', pos: { ...p.pos } });
    return;
  }
  if (shell !== null && (!wall || shell <= wall.t)) {
    detonate(p, add(lerpVec(p.pos, next, shell), scale(normalize(p.vel), -WALL_STANDOFF)), shell, run, world);
    return;
  }
  if (wall) {
    detonate(p, add(wall.point, scale(wall.normal, WALL_STANDOFF)), wall.t, run, world);
    return;
  }

  p.pos = next;
  p.height += p.slope * run;
  if (p.life <= 0) detonate(p, p.pos, 0, 0, world);
}

/** The fraction of this step at which a descending round reaches the ground, or null if it does not. */
function groundT(p: Projectile, run: number): number | null {
  if (p.slope >= 0 || run <= 0) return null;
  const t = p.height / (-p.slope * run);
  return t <= 1 ? Math.max(0, t) : null;
}

/** Stops the projectile `t` of the way through a step of length `run`; explosives go off there. */
function detonate(p: Projectile, at: Vec2, t: number, run: number, world: ProjectileWorld): void {
  p.pos = at;
  p.height += p.slope * run * t;
  p.alive = false;
  if (p.explosive) world.explode(at, p.explosive, p.team);
}

interface Target {
  t: number;
  strike: Strike;
  enemy?: Enemy;
  device?: Device;
}

/**
 * Nearest body on the projectile's path this step, before anything that
 * stops it. A round only strikes a body where its height meets one, measured
 * where it crosses the body's center line (over the head or beside it, it
 * flies on; a steep climb still reaches a drone right overhead). Enemy shots
 * only hit Santa; Santa's hit enemies and shootable devices. Presents hit
 * whatever they touch.
 */
function firstTarget(p: Projectile, next: Vec2, maxT: number, run: number, world: ProjectileWorld): Target | null {
  const dir = normalize(p.vel);
  let best: Target | null = null;
  const consider = (center: Vec2, radius: number, strikeAt: (height: number, side: number) => Strike | null, found: Omit<Target, 't' | 'strike'>, facing = 0) => {
    const t = segmentCircleT(p.pos, next, center, radius + p.radius);
    if (t === null || t > maxT || (best !== null && t >= best.t)) return;
    const along = Math.max(run * t, dot(sub(center, p.pos), dir));
    const strike = p.caliber ? strikeAt(p.height + p.slope * along, sideOf(p.pos, dir, center, radius, facing)) : 'hull';
    if (strike) best = { t, strike, ...found };
  };

  if (p.team === 'enemy') {
    const santa = world.santa;
    if (santa.alive) consider(santa.pos, santa.radius, zoneAt, {}, santa.facing);
    return best;
  }
  for (const enemy of world.enemies) {
    if (enemy.alive) consider(enemy.pos, enemy.radius, (h, side) => enemy.strikeAt(h, side), { enemy }, enemy.facing);
  }
  for (const device of world.devices) {
    if (device.alive && device.shootable) consider(device.pos, device.radius, (h) => (h >= 0 && h <= DEVICE_TOP ? 'hull' : null), { device });
  }
  return best;
}
