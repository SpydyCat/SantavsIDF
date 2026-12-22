import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../src/core/math';
import { EMP_BOMB, EmpBomb, EmpCanister, Relay } from '../src/entities/devices';
import { TechSoldier } from '../src/entities/TechSoldier';
import type { PlayerControls, ScreenTest } from '../src/game/Game';
import type { LevelDefinition } from '../src/game/level';
import { COMPLETE_DELAY, LevelRunner, MEMORY_SPIRIT } from '../src/game/LevelRunner';
import { GAME_OVER_DELAY, type PlayEvent } from '../src/game/Mission';
import { gate, perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const idle: PlayerControls = {
  move: { x: 0, z: 0 },
  aim: null,
  dash: false,
  firing: false,
  throwPresent: false,
  reload: false,
  hook: false,
  special: false,
  interact: false,
};
const interact: PlayerControls = { ...idle, interact: true };
const onScreen: ScreenTest = { isOnScreen: () => true };

/**
 * A 40 × 40 test level: Santa starts in the south, three relays, a gate
 * across the north, the plant site behind it. A soldier pair guards the
 * east side next to a canister.
 */
function testLevel(): LevelDefinition {
  return {
    id: 'test',
    title: 'Test',
    music: 'Music/test.mp3',
    geometry: {
      width: 40,
      depth: 40,
      groundColor: 0,
      spawn: { x: 0, z: 15 },
      solids: [...perimeter(40, 40), gate('plaza', 0, -10, 40, 1)],
    },
    relays: [
      { id: 'r1', at: { x: -10, z: 10 } },
      { id: 'r2', at: { x: 10, z: 10 } },
      { id: 'r3', at: { x: 0, z: 0 } },
    ],
    relayGate: 'plaza',
    plantSite: { x: 0, z: -15 },
    encounters: [
      {
        id: 'east',
        enemies: [
          { type: 'techSoldier', at: { x: 17, z: 5 } },
          { type: 'techSoldier', at: { x: 17, z: 2 } },
        ],
        devices: [{ id: 'c1', kind: 'empCanister', at: { x: 14, z: -4 } }],
      },
    ],
    defendWaves: [{ at: 1, enemies: [{ type: 'drone', at: { x: 18, z: -18 } }] }],
    checkpoints: [
      { id: 'start', at: { x: 0, z: 15 }, zone: { x: 0, z: 15, width: 40, depth: 4 } },
      { id: 'middle', at: { x: 0, z: 3 }, zone: { x: 0, z: 3, width: 40, depth: 2 } },
      { id: 'plaza', at: { x: 0, z: -12 }, zone: { x: 0, z: -12.5, width: 40, depth: 2 } },
    ],
    memories: [{ id: 'm1', at: { x: -15, z: 15 }, title: 'A memory', lines: ['One line.'] }],
    announcements: [
      { id: 'hello', text: 'Welcome.', when: { moment: 'start' } },
      { id: 'first', text: 'One relay down.', when: { moment: 'relay1' } },
      { id: 'open', text: 'Gate open.', when: { moment: 'gateOpen' } },
      { id: 'east', text: 'East side.', when: { zone: { x: 15, z: 15, width: 6, depth: 6 } } },
      { id: 'back1', text: 'Back again.', when: { moment: 'respawn' } },
      { id: 'back2', text: 'And again.', when: { moment: 'respawn' } },
    ],
    signs: [],
  };
}

function run(runner: LevelRunner, steps: number, controls: PlayerControls = idle): PlayEvent[] {
  const events: PlayEvent[] = [];
  for (let i = 0; i < steps; i++) {
    runner.update(DT, controls, onScreen);
    events.push(...runner.drainEvents());
  }
  return events;
}

function teleport(runner: LevelRunner, p: Vec2): void {
  const santa = runner.game.santa;
  santa.pos = { ...p };
  santa.prevPos = { ...p };
}

/** Walks Santa next to `p` (teleporting) and presses interact for one step. */
function useAt(runner: LevelRunner, p: Vec2): PlayEvent[] {
  teleport(runner, { x: p.x, z: p.z + 1.2 });
  return run(runner, 1, interact);
}

function sabotageAll(runner: LevelRunner): PlayEvent[] {
  return runner.level.relays.flatMap((relay) => [...useAt(runner, relay.at), ...run(runner, 2)]);
}

/** Kills every enemy (as if Santa won each fight). */
/** Kills every enemy, along with the bombs and rounds they already let go (one could kill Santa). */
function clearEnemies(runner: LevelRunner): void {
  const game = runner.game;
  for (const enemy of game.enemies) game.hitEnemy(enemy, { kind: 'present', damage: 1e6, from: enemy.pos });
  game.blasts = [];
  game.projectiles = game.projectiles.filter((p) => p.team !== 'enemy');
}

function killSanta(runner: LevelRunner): void {
  runner.game.santa.receiveHit({ kind: 'bullet', damage: 1e6, from: runner.game.santa.pos });
}

/** Santa is down: wait for the game-over menu, then pick "Retry from checkpoint". */
function retryAfterDeath(runner: LevelRunner): PlayEvent[] {
  const events = run(runner, Math.ceil(GAME_OVER_DELAY / DT) + 1);
  expect(runner.gameOver).toBe(true);
  runner.retry();
  return [...events, ...runner.drainEvents()];
}

const texts = (events: PlayEvent[]) => events.flatMap((e) => (e.type === 'announcement' ? [e.text] : []));
const relaysIn = (runner: LevelRunner) => runner.game.devices.filter((d): d is Relay => d instanceof Relay);

describe('LevelRunner objective chain', () => {
  it('starts at the first checkpoint, with the gate shut and the start announcement queued', () => {
    const runner = new LevelRunner(testLevel());
    expect(runner.step).toBe('relays');
    expect(runner.game.santa.pos).toEqual({ x: 0, z: 15 });
    expect(runner.game.openGates.size).toBe(0);
    expect(runner.empBomb).toBeNull();
    expect(texts(runner.drainEvents())).toEqual(['Welcome.']);
    expect(runner.objectiveText()).toBe('Sabotage the relay nodes (0/3)');
  });

  it('counts relays and opens the gate when the last one goes down', () => {
    const runner = new LevelRunner(testLevel());
    const solidsBefore = runner.game.solids.length;
    const first = useAt(runner, { x: -10, z: 10 });
    expect(runner.relaysDone).toEqual(new Set(['r1']));
    expect(texts(first)).toContain('One relay down.');
    expect(runner.objectiveText()).toBe('Sabotage the relay nodes (1/3)');

    useAt(runner, { x: 10, z: 10 });
    expect(runner.game.openGates.size).toBe(0);
    const last = useAt(runner, { x: 0, z: 0 });
    expect(runner.step).toBe('plant');
    expect(runner.game.openGates.has('plaza')).toBe(true);
    expect(runner.game.solids.length).toBe(solidsBefore - 1);
    expect(last.some((e) => e.type === 'gateOpened')).toBe(true);
    expect(texts(last)).toContain('Gate open.');
    expect(runner.empBomb?.state).toBe('unplanted');
  });

  it('runs plant → defend → detonate → complete', () => {
    const runner = new LevelRunner(testLevel());
    sabotageAll(runner);
    useAt(runner, { x: 0, z: -15 });
    expect(runner.step).toBe('defend');
    expect(runner.empBomb?.state).toBe('charging');

    // The wave arrives a second in, alerted.
    run(runner, 70);
    const wave = runner.game.enemies.filter((e) => e.type === 'drone');
    expect(wave).toHaveLength(1);
    expect(wave[0]?.alerted).toBe(true);
    clearEnemies(runner);

    run(runner, Math.ceil(EMP_BOMB.chargeTime / DT));
    expect(runner.step).toBe('detonate');
    expect(runner.empBomb?.state).toBe('armed');

    const detonation = useAt(runner, { x: 0, z: -15 });
    expect(detonation.some((e) => e.type === 'empPulse' && e.source === 'empBomb')).toBe(true);
    const ending = run(runner, Math.ceil(COMPLETE_DELAY / DT) + 1);
    expect(ending.some((e) => e.type === 'levelComplete')).toBe(true);
    expect(runner.step).toBe('complete');
    expect(runner.paused).toBe(true);
  });

  it('stalls the charge while an enemy stands inside the ring', () => {
    const runner = new LevelRunner(testLevel());
    sabotageAll(runner);
    useAt(runner, { x: 0, z: -15 });
    // Stunned, so it only stands there: one burst could kill Santa.
    const soldier = new TechSoldier({ x: 3, z: -15 });
    soldier.stun(10);
    runner.game.addEnemy(soldier);
    const before = runner.empBomb?.progress ?? -1;
    run(runner, 120);
    expect(runner.empBomb?.contested).toBe(true);
    expect(runner.empBomb?.progress).toBe(before);
    expect(runner.objectiveText()).toContain('Stalled');

    clearEnemies(runner);
    run(runner, 60);
    expect(runner.empBomb?.contested).toBe(false);
    expect(runner.empBomb?.progress).toBeCloseTo(before + 1 / EMP_BOMB.chargeTime, 4);
  });
});

describe('LevelRunner checkpoints and respawn', () => {
  it('only moves the checkpoint forward', () => {
    const runner = new LevelRunner(testLevel());
    const events = [...(teleport(runner, { x: 0, z: 3 }), run(runner, 1))];
    expect(runner.checkpoint.id).toBe('middle');
    expect(events).toContainEqual({ type: 'checkpoint', id: 'middle' });
    teleport(runner, { x: 0, z: 15 });
    run(runner, 1);
    expect(runner.checkpoint.id).toBe('middle');
  });

  it('respawns at the last checkpoint with progress kept', () => {
    const runner = new LevelRunner(testLevel());
    useAt(runner, { x: -10, z: 10 });
    clearEnemies(runner);
    runner.game.hitDevice(runner.game.devices.find((d) => d instanceof EmpCanister)!, {
      kind: 'present',
      damage: 10,
      from: { x: 14, z: -4 },
    });
    run(runner, 2);
    teleport(runner, { x: 0, z: 3 });
    run(runner, 1);
    runner.game.spirit.add(40);
    const spirit = runner.game.spirit.value;
    const before = runner.game;

    killSanta(runner);
    const events = retryAfterDeath(runner);
    expect(runner.game).not.toBe(before);
    expect(runner.deaths).toBe(1);
    expect(runner.game.santa.pos).toEqual({ x: 0, z: 3 });
    expect(runner.game.santa.health.current).toBe(runner.game.santa.health.max);
    expect(runner.game.spirit.value).toBe(spirit);
    expect(relaysIn(runner).map((r) => r.state).sort()).toEqual(['active', 'active', 'sabotaged']);
    expect(runner.game.enemies).toHaveLength(0);
    expect(runner.game.devices.some((d) => d instanceof EmpCanister)).toBe(false);
    expect(events.some((e) => e.type === 'respawned')).toBe(true);
    expect(texts(events)).toContain('Back again.');
  });

  it('resets an encounter that was only partly cleared', () => {
    const runner = new LevelRunner(testLevel());
    const [first] = runner.game.enemies;
    runner.game.hitEnemy(first!, { kind: 'present', damage: 1e6, from: first!.pos });
    run(runner, 1);
    killSanta(runner);
    retryAfterDeath(runner);
    const soldiers = runner.game.enemies;
    expect(soldiers).toHaveLength(2);
    expect(soldiers.map((s) => s.pos)).toEqual([
      { x: 17, z: 5 },
      { x: 17, z: 2 },
    ]);
    expect(soldiers.every((s) => s.health.current === s.health.max && !s.alerted)).toBe(true);
  });

  it('loses a charge in progress but keeps the gate open', () => {
    const runner = new LevelRunner(testLevel());
    sabotageAll(runner);
    teleport(runner, { x: 0, z: -12.5 });
    run(runner, 1);
    useAt(runner, { x: 0, z: -15 });
    run(runner, 120);
    killSanta(runner);
    retryAfterDeath(runner);
    expect(runner.checkpoint.id).toBe('plaza');
    expect(runner.step).toBe('plant');
    expect(runner.game.openGates.has('plaza')).toBe(true);
    expect(runner.empBomb).toBeInstanceOf(EmpBomb);
    expect(runner.empBomb?.state).toBe('unplanted');
    // The wave is gone; only the uncleared east encounter is back.
    expect(runner.game.enemies.map((e) => e.type)).toEqual(['techSoldier', 'techSoldier']);
  });

  it('keeps an armed device armed', () => {
    const runner = new LevelRunner(testLevel());
    sabotageAll(runner);
    useAt(runner, { x: 0, z: -15 });
    run(runner, 70);
    clearEnemies(runner);
    run(runner, Math.ceil(EMP_BOMB.chargeTime / DT));
    expect(runner.step).toBe('detonate');
    killSanta(runner);
    retryAfterDeath(runner);
    expect(runner.step).toBe('detonate');
    expect(runner.empBomb?.state).toBe('armed');
  });

  it('takes turns with the respawn lines', () => {
    const runner = new LevelRunner(testLevel());
    runner.drainEvents();
    const lines: string[] = [];
    for (let i = 0; i < 3; i++) {
      killSanta(runner);
      lines.push(...texts(retryAfterDeath(runner)));
    }
    expect(lines).toEqual(['Back again.', 'And again.', 'Back again.']);
  });

  it('waits on the game-over menu instead of respawning by itself', () => {
    const runner = new LevelRunner(testLevel());
    const before = runner.game;
    killSanta(runner);
    const events = run(runner, Math.ceil(GAME_OVER_DELAY / DT) + 1);
    expect(events.filter((e) => e.type === 'gameOver')).toHaveLength(1);
    expect(runner.gameOver).toBe(true);
    expect(runner.paused).toBe(true);
    const time = runner.game.time;
    expect(run(runner, 600)).toEqual([]);
    expect(runner.game).toBe(before);
    expect(runner.game.time).toBe(time);
    expect(runner.deaths).toBe(1);
  });

  it('restarts from the checkpoint when asked mid-fight, without counting a death', () => {
    const runner = new LevelRunner(testLevel());
    teleport(runner, { x: 0, z: 3 });
    run(runner, 1);
    teleport(runner, { x: 10, z: -10 });
    runner.drainEvents();
    runner.retry();
    expect(runner.game.santa.pos).toEqual({ x: 0, z: 3 });
    expect(runner.deaths).toBe(0);
    expect(runner.retries).toBe(1);
    expect(runner.drainEvents()).toContainEqual({ type: 'respawned' });
  });
});

describe('LevelRunner memories and PA', () => {
  it('opens the memory scene, pauses the level and adds Christmas Spirit', () => {
    const runner = new LevelRunner(testLevel());
    teleport(runner, { x: -15, z: 15.5 });
    const events = run(runner, 1);
    expect(events).toContainEqual({ type: 'memoryFound', id: 'm1' });
    expect(runner.scene?.id).toBe('m1');
    expect(runner.paused).toBe(true);
    expect(runner.game.spirit.value).toBe(MEMORY_SPIRIT);

    const time = runner.game.time;
    run(runner, 30);
    expect(runner.game.time).toBe(time);
    runner.closeScene();
    run(runner, 1);
    expect(runner.game.time).toBeGreaterThan(time);
    expect(runner.scene).toBeNull();
  });

  it('keeps found memories after a death', () => {
    const runner = new LevelRunner(testLevel());
    teleport(runner, { x: -15, z: 15.5 });
    run(runner, 1);
    runner.closeScene();
    killSanta(runner);
    retryAfterDeath(runner);
    teleport(runner, { x: -15, z: 15.5 });
    run(runner, 1);
    expect(runner.memoriesFound).toEqual(new Set(['m1']));
    expect(runner.scene).toBeNull();
  });

  it('plays a zone announcement once', () => {
    const runner = new LevelRunner(testLevel());
    runner.drainEvents();
    teleport(runner, { x: 15, z: 15 });
    const first = texts(run(runner, 5));
    teleport(runner, { x: 0, z: 15 });
    run(runner, 1);
    teleport(runner, { x: 15, z: 15 });
    const second = texts(run(runner, 5));
    expect(first).toEqual(['East side.']);
    expect(second).toEqual([]);
  });
});
