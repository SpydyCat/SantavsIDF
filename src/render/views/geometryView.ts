import { BoxGeometry, Group, Mesh, type Object3D, PlaneGeometry } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { ModelKey } from '../../assets/manifest';
import type { LevelGeometry, Solid } from '../../world/geometry';
import { toonMaterial } from '../toon';

/** Builds the ground and every solid of a level. Returns one group so the level can be removed in one go. */
export function buildGeometryView(level: LevelGeometry, assets: AssetLibrary): Group {
  const group = new Group();
  group.name = 'level-geometry';

  const ground = new Mesh(new PlaneGeometry(level.width, level.depth), toonMaterial(level.groundColor));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  for (const solid of level.solids) {
    if (solid.style === 'gate') group.add(gateMesh(solid));
    else if (!solid.model) group.add(boxMesh(solid));
    else if (solid.style === 'fence') group.add(fenceRow(solid, solid.model, assets));
    else group.add(fittedModel(solid, solid.model, assets));
  }
  return group;
}

function boxMesh(solid: Solid): Mesh {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const seeThrough = solid.style === 'fence';
  const material = toonMaterial(solid.color, seeThrough ? { transparent: true, opacity: 0.45 } : {});
  const mesh = new Mesh(new BoxGeometry(width, solid.height, depth), material);
  mesh.position.set((box.minX + box.maxX) / 2, solid.height / 2, (box.minZ + box.maxZ) / 2);
  mesh.castShadow = !seeThrough;
  mesh.receiveShadow = true;
  return mesh;
}

/** A see-through glowing force field, tagged with its gate id so it can be switched off. */
function gateMesh(solid: Solid): Mesh {
  const { box } = solid;
  const material = toonMaterial(solid.color, {
    emissive: solid.color,
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0.4,
  });
  const mesh = new Mesh(new BoxGeometry(box.maxX - box.minX, solid.height, box.maxZ - box.minZ), material);
  mesh.position.set((box.minX + box.maxX) / 2, solid.height / 2, (box.minZ + box.maxZ) / 2);
  mesh.userData.gate = solid.gate;
  mesh.userData.outlineParameters = { visible: false };
  return mesh;
}

/**
 * A model stretched to fill the solid's box exactly, so what you see is what
 * you collide with. It is turned 90° when that matches the box's long side.
 */
function fittedModel(solid: Solid, key: ModelKey, assets: AssetLibrary): Object3D {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const size = assets.size(key);
  const turn = size.x >= size.z !== width >= depth;
  const inner = assets.instance(key);
  inner.rotation.y = turn ? Math.PI / 2 : 0;
  const outer = new Group();
  outer.add(inner);
  outer.scale.set(width / (turn ? size.z : size.x), solid.height / size.y, depth / (turn ? size.x : size.z));
  outer.position.set((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2);
  return outer;
}

/** Fence panels tiled along the box's long side, each stretched to share the length evenly. */
function fenceRow(solid: Solid, key: ModelKey, assets: AssetLibrary): Object3D {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const alongZ = depth > width;
  const length = alongZ ? depth : width;
  const panel = assets.size(key);
  const count = Math.max(1, Math.round(length / panel.x));
  const panelLength = length / count;
  const row = new Group();
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  for (let i = 0; i < count; i++) {
    const offset = -length / 2 + panelLength * (i + 0.5);
    const inner = assets.instance(key);
    inner.rotation.y = alongZ ? Math.PI / 2 : 0;
    const outer = new Group();
    outer.add(inner);
    outer.scale.set(
      alongZ ? 1 : panelLength / panel.x,
      solid.height / panel.y,
      alongZ ? panelLength / panel.x : 1,
    );
    outer.position.set(alongZ ? cx : cx + offset, 0, alongZ ? cz + offset : cz);
    row.add(outer);
  }
  return row;
}
