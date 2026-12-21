import { describe, expect, it } from 'vitest';
import { laterStage, nextStage } from '../src/app/campaign';
import { DEFAULT_SETTINGS, type KeyValueStore, SaveStore, defaultSave, parseSave } from '../src/app/save';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('campaign order', () => {
  it('runs EMP, then THE IRON DOME, then ends', () => {
    expect(nextStage('emp')).toBe('ironDome');
    expect(nextStage('ironDome')).toBeNull();
  });

  it('keeps the later of two stages', () => {
    expect(laterStage(null, 'emp')).toBe('emp');
    expect(laterStage('ironDome', 'emp')).toBe('ironDome');
    expect(laterStage('emp', 'ironDome')).toBe('ironDome');
  });
});

describe('parseSave', () => {
  it('falls back to the defaults for missing or broken data', () => {
    expect(parseSave(null)).toEqual(defaultSave());
    expect(parseSave('not json {')).toEqual(defaultSave());
    expect(parseSave('[1, 2]')).toEqual(defaultSave());
    expect(parseSave('"text"')).toEqual(defaultSave());
  });

  it('keeps the valid fields and drops the rest', () => {
    const save = parseSave(
      JSON.stringify({
        settings: { musicVolume: 'loud', sfxVolume: 0.3, screenShake: null },
        progress: { reached: 'ironDome', memories: ['m1', 3, 'm2', 'm1'], sliceComplete: 'yes' },
      }),
    );
    expect(save.settings).toEqual({ ...DEFAULT_SETTINGS, sfxVolume: 0.3 });
    expect(save.progress).toEqual({ reached: 'ironDome', memories: ['m1', 'm2'], sliceComplete: false });
  });

  it('clamps the volume and ignores unknown stages', () => {
    const save = parseSave(JSON.stringify({ settings: { musicVolume: 7, screenShake: -2 }, progress: { reached: 'moon' } }));
    expect(save.settings.musicVolume).toBe(1);
    expect(save.settings.screenShake).toBe(0);
    expect(save.progress.reached).toBeNull();
  });
});

describe('SaveStore', () => {
  it('writes every change and reads it back', () => {
    const storage = memoryStore();
    const save = new SaveStore(storage);
    save.setSetting('musicVolume', 0.2);
    save.setSetting('screenShake', 0.5);
    save.reach('emp');
    save.findMemory('bell-1');
    save.findMemory('bell-1');
    save.completeSlice();
    const again = new SaveStore(storage).data;
    expect(again.settings).toEqual({ ...DEFAULT_SETTINGS, musicVolume: 0.2, screenShake: 0.5 });
    expect(again.progress).toEqual({ reached: 'emp', memories: ['bell-1'], sliceComplete: true });
  });

  it('never moves progress backwards', () => {
    const save = new SaveStore(memoryStore());
    save.reach('ironDome');
    save.reach('emp');
    expect(save.data.progress.reached).toBe('ironDome');
  });

  it('keeps working in memory when storage refuses', () => {
    const refusing: KeyValueStore = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const save = new SaveStore(refusing);
    expect(save.data).toEqual(defaultSave());
    save.setSetting('sfxVolume', 0.8);
    expect(save.data.settings.sfxVolume).toBe(0.8);
    expect(new SaveStore(null).data).toEqual(defaultSave());
  });
});
