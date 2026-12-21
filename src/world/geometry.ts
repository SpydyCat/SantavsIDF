import type { ModelKey } from '../assets/manifest';
import type { Vec2 } from '../core/math';
import { type Box, boxAt } from './collision';

/**
 * How a solid is drawn. Fences block movement but are see-through and let
 * shots pass. Gates are force fields that switch off during the level.
 */
export type SolidStyle = 'wall' | 'crate' | 'fence' | 'gate';

/** A solid piece of level geometry: its collision box plus what it looks like. */
export interface Solid {
  box: Box;
  height: number;
  color: number;
  style: SolidStyle;
  /** Model drawn in place of a plain box, stretched to fill the box exactly (fences are tiled). */
  model?: ModelKey;
  /** Set on the pieces of a gate, so the level can open it (see Game.openGate). */
  gate?: string;
}

export interface LevelGeometry {
  /** Ground plane size; the ground is centered on the origin. */
  width: number;
  depth: number;
  groundColor: number;
  solids: Solid[];
  spawn: Vec2;
}

export function wall(cx: number, cz: number, width: number, depth: number, height = 2.6, color = 0x8c8a86): Solid {
  return { box: boxAt(cx, cz, width, depth), height, color, style: 'wall' };
}

export function crate(cx: number, cz: number, size = 1.4, model: ModelKey = 'crateA'): Solid {
  return { box: boxAt(cx, cz, size, size), height: size, color: 0x8a7a5c, style: 'crate', model };
}

/** A solid prop drawn with a model, e.g. a container or a concrete barrier. */
export function prop(model: ModelKey, cx: number, cz: number, width: number, depth: number, height: number): Solid {
  return { box: boxAt(cx, cz, width, depth), height, color: 0x8c8a86, style: 'crate', model };
}

/** A chain-link fence: blocks walking, not shots or sight. */
export function fence(cx: number, cz: number, width: number, depth: number): Solid {
  return { box: boxAt(cx, cz, width, depth, false), height: 2.2, color: 0xa7b0b8, style: 'fence', model: 'metalFence' };
}

/** A piece of a force-field gate: blocks walking, shots and sight until the gate `id` opens. */
export function gate(id: string, cx: number, cz: number, width: number, depth: number): Solid {
  return { box: boxAt(cx, cz, width, depth), height: 2.8, color: 0x4cc9ff, style: 'gate', gate: id };
}

/** Four walls enclosing a width × depth room centered on the origin. */
export function perimeter(width: number, depth: number, thickness = 1): Solid[] {
  const hw = width / 2;
  const hd = depth / 2;
  return [
    wall(0, -hd - thickness / 2, width + thickness * 2, thickness),
    wall(0, hd + thickness / 2, width + thickness * 2, thickness),
    wall(-hw - thickness / 2, 0, thickness, depth),
    wall(hw + thickness / 2, 0, thickness, depth),
  ];
}
