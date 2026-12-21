import { type StageId, isStageId, laterStage } from './campaign';

const SAVE_KEY = 'santa-vs-idf/save';
export const DEFAULT_MUSIC_VOLUME = 0.45;

export interface Settings {
  /** 0 to 1. */
  musicVolume: number;
}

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
    settings: { musicVolume: DEFAULT_MUSIC_VOLUME },
    progress: { reached: null, memories: [], sliceComplete: false },
  };
}

/** Reads saved JSON, keeping each field that is valid and defaulting the rest. Never throws. */
export function parseSave(raw: string | null): SaveData {
  const save = defaultSave();
  const data = parseJson(raw);
  const settings = record(data?.settings);
  const progress = record(data?.progress);
  const volume = settings?.musicVolume;
  if (typeof volume === 'number' && Number.isFinite(volume)) save.settings.musicVolume = clamp01(volume);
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

  setMusicVolume(volume: number): void {
    this.current.settings.musicVolume = clamp01(volume);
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
