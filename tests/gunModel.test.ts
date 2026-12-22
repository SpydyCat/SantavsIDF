import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type GunBuild, SLOT_CHOICES, STARTING_BUILD, buildProblem, parseBuild } from '../src/content/gunParts';
import { gunLength } from '../src/game/gunStats';
import { GUN_INCH, gunModel } from '../src/render/gun/gunModel';

/** The starting build with one slot changed at a time, every choice of every slot, plus the extremes. */
function sampleBuilds(): GunBuild[] {
  const builds: GunBuild[] = [STARTING_BUILD];
  for (const [slot, choices] of Object.entries(SLOT_CHOICES)) {
    for (const choice of choices) builds.push({ ...STARTING_BUILD, [slot]: choice });
  }
  for (const barrel of [2.5, 30]) builds.push({ ...STARTING_BUILD, barrel });
  builds.push(parseBuild('caliber:.50,action:auto,barrel:2.5,magazinePosition:top'));
  builds.push(parseBuild('caliber:.50,barrel:30,magazineSize:drum,stock:heavy,optic:x8,muzzle:suppressor,foregrip:bipod'));
  builds.push(parseBuild('caliber:9mm,barrel:2.5,magazinePosition:grip,stock:none,magazineSize:drum'));
  builds.push(parseBuild('magazinePosition:bullpup,stock:folding,optic:x8,magazineSize:drum'));
  return builds.filter((b) => buildProblem(b) === null);
}

const bounds = (build: GunBuild) => new Box3().setFromObject(gunModel(build).root);

describe('the gun drawn from its parts', () => {
  it('is as long as its parts add up to', () => {
    for (const build of sampleBuilds()) {
      const size = bounds(build).getSize(new Vector3());
      expect(size.z / GUN_INCH, JSON.stringify(build)).toBeGreaterThan(gunLength(build) * 0.9);
      expect(size.z / GUN_INCH, JSON.stringify(build)).toBeLessThan(gunLength(build) * 1.12);
    }
  });

  it('puts Santa\'s hand (the origin) on the gun, and the muzzle at its front', () => {
    for (const build of sampleBuilds()) {
      const box = bounds(build);
      const model = gunModel(build);
      expect(box.containsPoint(new Vector3(0, 0, 0)), JSON.stringify(build)).toBe(true);
      expect(model.muzzle.z, JSON.stringify(build)).toBeGreaterThan(box.max.z - 3 * GUN_INCH);
      expect(model.muzzle.z, JSON.stringify(build)).toBeGreaterThan(0);
    }
  });

  it('makes a bullpup shorter than the same gun fed from the front', () => {
    const front = bounds(STARTING_BUILD).getSize(new Vector3()).z;
    const bullpup = bounds({ ...STARTING_BUILD, magazinePosition: 'bullpup' }).getSize(new Vector3()).z;
    expect((front - bullpup) / GUN_INCH).toBeCloseTo(9, 0);
  });

  it('stands a top magazine up above the gun', () => {
    const front = bounds(STARTING_BUILD);
    const top = bounds({ ...STARTING_BUILD, magazinePosition: 'top' });
    expect(top.max.y).toBeGreaterThan(front.max.y + 4 * GUN_INCH);
    expect(top.min.y).toBeGreaterThan(front.min.y);
  });

  it('draws each build once, in one mesh per material', () => {
    const a = gunModel(STARTING_BUILD).root;
    const b = gunModel({ ...STARTING_BUILD }).root;
    const meshes = (root: typeof a) => root.children.filter((c): c is Mesh => c instanceof Mesh);
    expect(meshes(a).length).toBeLessThanOrEqual(4);
    expect(meshes(a)[0]!.geometry).toBe(meshes(b)[0]!.geometry);
    expect(a).not.toBe(b);
  });
});
