import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, type MeshToonMaterial } from 'three';
import { toonMaterial } from '../toon';

// Unit-length parts, pointing along +Z.
const bodyGeometry = new CylinderGeometry(0.09, 0.09, 0.72, 10).rotateX(Math.PI / 2);
const noseGeometry = new ConeGeometry(0.09, 0.26, 10).rotateX(Math.PI / 2).translate(0, 0, 0.49);
const finGeometry = new BoxGeometry(0.34, 0.02, 0.14).translate(0, 0, -0.3);

const materials = new Map<number, MeshToonMaterial>();

function material(color: number): MeshToonMaterial {
  let m = materials.get(color);
  if (!m) {
    m = toonMaterial(color);
    materials.set(color, m);
  }
  return m;
}

/** A missile `length` long, pointing along +Z. Materials are shared, so nothing needs disposing. */
export function makeMissile(length: number, bodyColor: number, noseColor: number): Group {
  const missile = new Group();
  const fins = [new Mesh(finGeometry, material(bodyColor)), new Mesh(finGeometry, material(bodyColor))];
  fins[1]!.rotation.z = Math.PI / 2;
  missile.add(new Mesh(bodyGeometry, material(bodyColor)), new Mesh(noseGeometry, material(noseColor)), ...fins);
  missile.scale.setScalar(length);
  return missile;
}
