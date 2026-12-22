import type { Vec2 } from '../core/math';
import type { Zone } from '../entities/body';
import type { DeviceKind } from '../entities/devices';
import type { EnemyType } from '../entities/Enemy';
import type { Team } from '../entities/hits';
import type { PickupKind } from '../entities/Pickup';
import type { CauseOfDeath } from '../entities/Wounds';

/**
 * Things that happened during a simulation step, for views, audio and the HUD
 * to react to. The simulation never waits on them.
 */
export type GameEvent =
  /** A round left Santa's rifle. */
  | { type: 'shotFired'; pos: Vec2; dir: Vec2 }
  /** The rifle started reloading: the magazine ran dry, or the player asked. */
  | { type: 'reloadStarted' }
  | { type: 'reloadFinished' }
  /** A scrambled rifle's round that jammed instead of firing. */
  | { type: 'roundJammed'; pos: Vec2 }
  | { type: 'presentFired'; pos: Vec2 }
  /** A scrambled present that fizzled and never made it out. */
  | { type: 'presentFizzled'; pos: Vec2 }
  | { type: 'explosion'; pos: Vec2; radius: number; team: Team }
  /** `zone` is the body zone a round or shrapnel struck (people only); `blocked` means a shield or armor stopped it. */
  | { type: 'enemyHit'; enemyId: number; pos: Vec2; blocked: boolean; zone: Zone | null }
  | { type: 'enemyKilled'; enemyId: number; enemyType: EnemyType; pos: Vec2 }
  /** An enemy started winding up an attack, or struck (shot, bomb drop, shove). Always on screen. */
  | { type: 'enemyAttack'; enemyId: number; enemyType: EnemyType; pos: Vec2; height: number; phase: 'windup' | 'strike' }
  | { type: 'shieldBroken'; enemyId: number; pos: Vec2; facing: number }
  | { type: 'bark'; enemyId: number; text: string }
  /** Blood Santa lost; `zone` is where a round or shrapnel struck, `blocked` that armor stopped it. */
  | { type: 'santaHit'; damage: number; zone: Zone | null; blocked: boolean }
  | { type: 'santaDied'; cause: CauseOfDeath | null }
  | { type: 'firstAidStarted' }
  /** A field dressing went on: the bleeding stopped. */
  | { type: 'firstAidFinished' }
  /** A round flew low enough to hit the ground. */
  | { type: 'roundGrounded'; pos: Vec2 }
  /** A squad that lost Santa radioed for a drone (`text`, which Santa hears); it launches from `pos`. */
  | { type: 'droneCalled'; enemyId: number; pos: Vec2; text: string }
  | { type: 'santaDashed'; pos: Vec2 }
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
  | { type: 'gateOpened'; gateId: string }
  /** An air-defense battery launched an interceptor at one of Santa's presents. */
  | { type: 'interceptorLaunched'; pos: Vec2 }
  /** An interceptor caught a present in mid-air: no explosion, no damage. */
  | { type: 'presentIntercepted'; pos: Vec2 }
  /** A missile left its launcher for a telegraphed strike at Santa. */
  | { type: 'missileLaunched'; pos: Vec2 }
  /** The mobile radar locked onto Santa. */
  | { type: 'radarLock'; enemyId: number; pos: Vec2 }
  /** THE IRON DOME overloaded: its shell shatters. */
  | { type: 'domeCracked'; pos: Vec2 };
