import type { Vec2 } from '../core/math';

/** What delivers the blast, for views: a dropped bomb, a missile arcing in, or a pulse from the ground. */
export type BlastKind = 'bomb' | 'missile' | 'pulse';

/** A telegraphed area attack: a ring on the ground that detonates when its fuse runs out. */
export interface BlastSpec {
  /** Defaults to 'bomb'. */
  kind?: BlastKind;
  /** Center of the ring on the ground. */
  pos: Vec2;
  /** Where the bomb was released (the view drops it from here). */
  origin: Vec2;
  radius: number;
  /** Seconds between the ring appearing and the blast. */
  fuse: number;
  /** Damage at the center; half at the rim. */
  damage: number;
}

export interface Blast extends BlastSpec {
  readonly id: number;
  /** Seconds until it detonates. */
  timeLeft: number;
  alive: boolean;
}

let nextBlastId = 1;

export function makeBlast(spec: BlastSpec): Blast {
  return {
    ...spec,
    pos: { ...spec.pos },
    origin: { ...spec.origin },
    id: nextBlastId++,
    timeLeft: spec.fuse,
    alive: true,
  };
}

/** 0 when the ring appears, 1 at the moment of the blast. */
export function blastProgress(blast: Blast): number {
  return 1 - Math.max(0, blast.timeLeft) / blast.fuse;
}
