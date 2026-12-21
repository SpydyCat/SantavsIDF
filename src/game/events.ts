import type { Vec2 } from '../core/math';
import type { EnemyType } from '../entities/Enemy';
import type { PickupKind } from '../entities/Pickup';

/**
 * Things that happened during a simulation step, for views, audio and the HUD
 * to react to. The simulation never waits on them.
 */
export type GameEvent =
  | { type: 'presentFired'; pos: Vec2 }
  | { type: 'explosion'; pos: Vec2; radius: number }
  | { type: 'enemyHit'; enemyId: number; pos: Vec2; blocked: boolean }
  | { type: 'enemyKilled'; enemyId: number; enemyType: EnemyType; pos: Vec2 }
  | { type: 'santaHit'; damage: number }
  | { type: 'santaDied' }
  | { type: 'pickup'; kind: PickupKind; pos: Vec2 }
  | { type: 'silentNight'; pos: Vec2 }
  | { type: 'hookFired' }
  | { type: 'hookLatched'; pos: Vec2 };
