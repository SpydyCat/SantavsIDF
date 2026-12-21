import type { Vec2 } from '../core/math';
import type { DeviceKind } from '../entities/devices';
import type { EnemyType } from '../entities/Enemy';
import type { PickupKind } from '../entities/Pickup';

/**
 * Things that happened during a simulation step, for views, audio and the HUD
 * to react to. The simulation never waits on them.
 */
export type GameEvent =
  | { type: 'presentFired'; pos: Vec2 }
  /** A scrambled launcher's present that never made it out. */
  | { type: 'presentFizzled'; pos: Vec2 }
  | { type: 'explosion'; pos: Vec2; radius: number }
  | { type: 'enemyHit'; enemyId: number; pos: Vec2; blocked: boolean }
  | { type: 'enemyKilled'; enemyId: number; enemyType: EnemyType; pos: Vec2 }
  /** An enemy started winding up an attack, or struck (shot, bomb drop, shove). Always on screen. */
  | { type: 'enemyAttack'; enemyId: number; enemyType: EnemyType; pos: Vec2; height: number; phase: 'windup' | 'strike' }
  | { type: 'shieldBroken'; enemyId: number; pos: Vec2; facing: number }
  | { type: 'bark'; enemyId: number; text: string }
  | { type: 'santaHit'; damage: number }
  | { type: 'santaDied' }
  | { type: 'pickup'; kind: PickupKind; pos: Vec2 }
  | { type: 'silentNight'; pos: Vec2 }
  | { type: 'hookFired' }
  | { type: 'hookLatched'; pos: Vec2 }
  | { type: 'empPulse'; pos: Vec2; radius: number; source: DeviceKind }
  | { type: 'santaScrambled' }
  | { type: 'relaySabotaged'; deviceId: number; pos: Vec2 }
  | { type: 'deviceDestroyed'; deviceId: number; kind: DeviceKind; pos: Vec2 }
  | { type: 'empPlanted'; pos: Vec2 }
  /** The planted EMP device finished charging and can be detonated. */
  | { type: 'empArmed'; pos: Vec2 }
  | { type: 'empDetonated'; pos: Vec2 }
  | { type: 'gateOpened'; gateId: string };
