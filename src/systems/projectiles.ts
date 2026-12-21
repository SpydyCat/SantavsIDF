import { type Vec2, add, lerpVec, normalize, scale } from '../core/math';
import type { Device } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import type { Hit, HitOutcome, Team } from '../entities/hits';
import type { Explosive, Projectile } from '../entities/Projectile';
import type { Santa } from '../entities/Santa';
import { type Box, raycastBoxes } from '../world/collision';
import { type RingWall, firstRingHit } from '../world/ring';
import { segmentCircleT } from './combat';

export interface ProjectileWorld {
  readonly solids: readonly Box[];
  readonly barriers: readonly RingWall[];
  readonly enemies: readonly Enemy[];
  readonly devices: readonly Device[];
  readonly santa: Santa;
  hitEnemy(enemy: Enemy, hit: Hit): HitOutcome;
  hitDevice(device: Device, hit: Hit): void;
  hitSanta(hit: Hit): void;
  explode(pos: Vec2, explosive: Explosive, team: Team): void;
}

/** How far in front of a wall an impact is placed, so explosions are not buried in it. */
const WALL_STANDOFF = 0.05;

/** Moves one projectile a step and resolves anything it hits. Sets `alive = false` when it is spent. */
export function stepProjectile(p: Projectile, dt: number, world: ProjectileWorld): void {
  if (!p.alive) return;
  p.prevPos = p.pos;
  const next = add(p.pos, scale(p.vel, dt));
  p.life -= dt;

  const wall = raycastBoxes(p.pos, next, world.solids, (b) => b.blocksShots);
  const shell = firstRingHit(p.pos, next, world.barriers);
  const wallT = Math.min(wall ? wall.t : 1, shell ?? 1);
  const target = firstTarget(p, next, wallT, world);

  if (target) {
    const impact = lerpVec(p.pos, next, target.t);
    const from = add(impact, scale(normalize(p.vel), -1));
    const hit: Hit = { kind: hitKindOf(p), damage: p.damage, from };
    if (target.enemy) world.hitEnemy(target.enemy, hit);
    else if (target.device) world.hitDevice(target.device, hit);
    else world.hitSanta(hit);
    detonate(p, impact, world);
    return;
  }

  if (shell !== null && (!wall || shell <= wall.t)) {
    detonate(p, add(lerpVec(p.pos, next, shell), scale(normalize(p.vel), -WALL_STANDOFF)), world);
    return;
  }
  if (wall) {
    detonate(p, add(wall.point, scale(wall.normal, WALL_STANDOFF)), world);
    return;
  }

  p.pos = next;
  if (p.life <= 0) detonate(p, p.pos, world);
}

function hitKindOf(p: Projectile): Hit['kind'] {
  return p.kind === 'present' ? 'present' : 'bullet';
}

function detonate(p: Projectile, at: Vec2, world: ProjectileWorld): void {
  p.pos = at;
  p.alive = false;
  if (p.explosive) world.explode(at, p.explosive, p.team);
}

interface Target {
  t: number;
  enemy?: Enemy;
  device?: Device;
}

/**
 * Nearest body on the projectile's path this step, before any wall. Enemy
 * shots only hit Santa (and pass through him while he dashes); Santa's hit
 * enemies and shootable devices.
 */
function firstTarget(p: Projectile, next: Vec2, maxT: number, world: ProjectileWorld): Target | null {
  if (p.team === 'enemy') {
    const santa = world.santa;
    if (!santa.alive || santa.isInvulnerable) return null;
    const t = segmentCircleT(p.pos, next, santa.pos, santa.radius + p.radius);
    return t !== null && t <= maxT ? { t } : null;
  }
  let best: Target | null = null;
  const consider = (center: Vec2, radius: number, target: Omit<Target, 't'>) => {
    const t = segmentCircleT(p.pos, next, center, radius + p.radius);
    if (t !== null && t <= maxT && (best === null || t < best.t)) best = { t, ...target };
  };
  for (const enemy of world.enemies) if (enemy.alive) consider(enemy.pos, enemy.radius, { enemy });
  for (const device of world.devices) if (device.alive && device.shootable) consider(device.pos, device.radius, { device });
  return best;
}
