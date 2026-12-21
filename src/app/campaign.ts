/** The vertical slice's stages, in play order. */
export const STAGES = ['emp', 'ironDome'] as const;

export type StageId = (typeof STAGES)[number];

/** How the menus name each stage ("Continue: THE IRON DOME"). */
export const STAGE_TITLES: Record<StageId, string> = { emp: 'EMP', ironDome: 'THE IRON DOME' };

export function isStageId(value: unknown): value is StageId {
  return STAGES.some((stage) => stage === value);
}

/** The stage after `stage`, or null after the last one. */
export function nextStage(stage: StageId): StageId | null {
  return STAGES[STAGES.indexOf(stage) + 1] ?? null;
}

/** Whichever of the two comes later in the campaign. */
export function laterStage(a: StageId | null, b: StageId): StageId {
  return a !== null && STAGES.indexOf(a) > STAGES.indexOf(b) ? a : b;
}
