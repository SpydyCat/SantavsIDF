import { BoxGeometry, Group, Mesh, PlaneGeometry } from 'three';
import type { LevelGeometry, Solid } from '../../world/geometry';
import { toonMaterial } from '../toon';

/** Builds meshes for a level's ground and solids. Returns one group so the level can be removed in one go. */
export function buildGeometryView(level: LevelGeometry): Group {
  const group = new Group();
  group.name = 'level-geometry';

  const ground = new Mesh(new PlaneGeometry(level.width, level.depth), toonMaterial(level.groundColor));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  for (const solid of level.solids) group.add(solidMesh(solid));
  return group;
}

function solidMesh(solid: Solid): Mesh {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const fenceLook = solid.style === 'fence';
  const material = toonMaterial(solid.color, fenceLook ? { transparent: true, opacity: 0.45 } : {});
  const mesh = new Mesh(new BoxGeometry(width, solid.height, depth), material);
  mesh.position.set((box.minX + box.maxX) / 2, solid.height / 2, (box.minZ + box.maxZ) / 2);
  mesh.castShadow = !fenceLook;
  mesh.receiveShadow = true;
  return mesh;
}
