import type { Vec2 } from '../core/math';
import type { BossPartType, EnemyType } from '../entities/Enemy';
import type { LevelGeometry } from '../world/geometry';

/** An axis-aligned rectangle on the ground, by center and size. */
export interface Zone {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export function inZone(p: Vec2, zone: Zone): boolean {
  return Math.abs(p.x - zone.x) <= zone.width / 2 && Math.abs(p.z - zone.z) <= zone.depth / 2;
}

/** Enemies a level can place (boss parts belong to their boss fight). */
export type HostileType = Exclude<EnemyType, 'dummy' | BossPartType>;

export interface EnemyPlacement {
  type: HostileType;
  at: Vec2;
  /** Radians about Y; 0 faces +Z (south, toward the camera). Drones ignore it. */
  facing?: number;
}

export interface DevicePlacement {
  /** Unique within the level, so a spent device stays spent after a respawn. */
  id: string;
  kind: 'empCanister' | 'jammer';
  at: Vec2;
  /** Jammers only: seconds on screen before the first pulse. */
  firstDelay?: number;
}

/** A group of enemies that is cleared once all of them are dead. Cleared encounters stay cleared after a death. */
export interface Encounter {
  id: string;
  enemies: EnemyPlacement[];
  devices?: DevicePlacement[];
}

export interface Checkpoint {
  id: string;
  /** Where Santa respawns. */
  at: Vec2;
  /** Walking into it makes this the active checkpoint (only moving forward). */
  zone: Zone;
}

/** A Rudolph memory item (Design Doc §4.5): an optional collectible that unlocks a short scene. */
export interface MemoryItem {
  id: string;
  at: Vec2;
  title: string;
  lines: string[];
}

/** Points in the objective chain that PA announcements can hang off. */
export type LevelMoment =
  | 'start'
  | 'relay1'
  | 'relay2'
  | 'relay3'
  | 'gateOpen'
  | 'planted'
  | 'contested'
  | 'halfCharged'
  | 'armed'
  | 'detonated'
  | 'respawn';

/** A line over the base's PA system, played once: at a moment, or when Santa first walks into a zone. */
export interface Announcement {
  id: string;
  text: string;
  when: { moment: LevelMoment } | { zone: Zone };
}

/** An environmental joke: a label pinned to a spot in the world. */
export interface Sign {
  at: Vec2;
  /** Height above the ground the label hangs at. */
  height: number;
  text: string;
}

/** Enemies that arrive while the EMP device charges, `at` seconds after planting. Alerted on arrival. */
export interface DefendWave {
  at: number;
  enemies: EnemyPlacement[];
}

/**
 * Everything one level is made of, as data. The objective chain is fixed for
 * now (sabotage every relay → plant → defend → detonate); other levels will
 * bring their own.
 */
export interface LevelDefinition {
  id: string;
  title: string;
  /** Path under Assets/ of the level's music. */
  music: string;
  geometry: LevelGeometry;
  relays: { id: string; at: Vec2 }[];
  /** The gate that opens once every relay is down. */
  relayGate: string;
  /** Where the EMP device is planted. */
  plantSite: Vec2;
  encounters: Encounter[];
  defendWaves: DefendWave[];
  /** In the order Santa reaches them; the first is the start. */
  checkpoints: Checkpoint[];
  memories: MemoryItem[];
  announcements: Announcement[];
  signs: Sign[];
}
