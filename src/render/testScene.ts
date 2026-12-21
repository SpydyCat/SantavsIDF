import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  type Material,
  Mesh,
  type BufferGeometry,
  PlaneGeometry,
  type Scene,
} from 'three';
import { toonMaterial } from './toon';

/** Temporary scene used to check toon shading, outlines and the camera before real levels exist. */
export function buildTestScene(scene: Scene): void {
  const ground = new Mesh(new PlaneGeometry(80, 80), toonMaterial(0x6f6a62));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const santaStandIn = shaded(new CapsuleGeometry(0.45, 0.8, 6, 16), toonMaterial(0xd62828));
  santaStandIn.position.set(0, 0.85, 0);
  scene.add(santaStandIn);

  const crateColors = [0x8a7a5c, 0x7d8a6a, 0x6b7380];
  for (let i = 0; i < 9; i++) {
    const crate = shaded(new BoxGeometry(1.6, 1.6, 1.6), toonMaterial(crateColors[i % crateColors.length] ?? 0x888888));
    const angle = (i / 9) * Math.PI * 2;
    crate.position.set(Math.cos(angle) * 7, 0.8, Math.sin(angle) * 5);
    crate.rotation.y = angle;
    scene.add(crate);
  }

  const presentColors = [0x2a9d8f, 0xe9c46a, 0x3a86ff, 0xf4a261];
  presentColors.forEach((color, i) => {
    const present = shaded(new BoxGeometry(0.6, 0.6, 0.6), toonMaterial(color));
    present.position.set(-2 + i * 1.3, 0.3, 2.5);
    scene.add(present);
  });

  const mast = shaded(new CylinderGeometry(0.35, 0.5, 6, 12), toonMaterial(0x9aa3ad));
  mast.position.set(4, 3, -4);
  scene.add(mast);
}

function shaded(geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
