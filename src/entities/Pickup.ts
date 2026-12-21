import type { Vec2 } from '../core/math';

export type PickupKind = 'cookies';

export interface Pickup {
  readonly id: number;
  readonly kind: PickupKind;
  readonly pos: Vec2;
  readonly radius: number;
  readonly heal: number;
  alive: boolean;
}

let nextPickupId = 1;

/** Cookies and milk (Design Doc §4.2): restores health. */
export function cookies(pos: Vec2): Pickup {
  return { id: nextPickupId++, kind: 'cookies', pos: { x: pos.x, z: pos.z }, radius: 0.6, heal: 30, alive: true };
}
