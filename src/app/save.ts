import { type StageId, isStageId, laterStage } from './campaign';

const SAVE_KEY = 'santa-vs-idf/save';
/** Every setting is a level from 0 to 1. */
export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  /** Scales the camera shake; 0 turns it off. */
  screenShake: number;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { musicVolume: 0.45, sfxVolume: 0.7, screenShake: 1 };

export interface Progress {
  /** The furthest stage started. "Continue" starts it again; null before the first game. */
  reached: StageId | null;
  /** Ids of the Rudolph memories found, over every run. */
  memories: string[];
  sliceComplete: boolean;
}

export interface SaveData {
  settings: Settings;
  progress: Progress;
}

/** The part of `Storage` the save needs, so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function defaultSave(): SaveData {
  return {
    settings: { ...DEFAULT_SETTINGS },
    progress: { reached: null, memories: [], sliceComplete: false },
  };
}

/** Reads saved JSON, keeping each field that is valid and defaulting the rest. Never throws. */
export function parseSave(raw: string | null): SaveData {
  const save = defaultSave();
  const data = parseJson(raw);
  const settings = record(data?.settings);
  const progress = record(data?.progress);
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = settings?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) save.settings[key] = clamp01(value);
  }
  if (isStageId(progress?.reached)) save.progress.reached = progress.reached;
  if (Array.isArray(progress?.memories)) {
    save.progress.memories = [...new Set(progress.memories.filter((m): m is string => typeof m === 'string'))];
  }
  if (progress?.sliceComplete === true) save.progress.sliceComplete = true;
  return save;
}

/**
 * Settings and progress, kept in localStorage. A browser that refuses storage
 * (private mode, blocked cookies) still gets a working game that forgets on reload.
 */
export class SaveStore {
  private current: SaveData;

  constructor(private readonly storage: KeyValueStore | null) {
    this.current = parseSave(this.read());
  }

  get data(): Readonly<SaveData> {
    return this.current;
  }

  setSetting(key: keyof Settings, value: number): void {
    this.current.settings[key] = clamp01(value);
    this.write();
  }

  reach(stage: StageId): void {
    this.current.progress.reached = laterStage(this.current.progress.reached, stage);
    this.write();
  }

  findMemory(id: string): void {
    if (this.current.progress.memories.includes(id)) return;
    this.current.progress.memories.push(id);
    this.write();
  }

  completeSlice(): void {
    this.current.progress.sliceComplete = true;
    this.write();
  }

  private read(): string | null {
    try {
      return this.storage?.getItem(SAVE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private write(): void {
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify(this.current));
    } catch {
      // Storage full or refused: keep playing from memory.
    }
  }
}

/** `window.localStorage`, or null where merely touching it throws. */
export function browserStorage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseJson(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    return record(JSON.parse(raw));
  } catch {
    return null;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}
