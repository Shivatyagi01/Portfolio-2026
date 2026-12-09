import * as THREE from 'three';
import { C, mesh, box, bar, profile } from './kit';

export interface Bike {
  group: THREE.Group;
  /** Everything above the wheels, so it can shake or lean on its own. */
  body: THREE.Group;
  /** Wheels spin around their local z axis. */
  wheels: THREE.Group[];
  headlight: THREE.MeshStandardMaterial;
}

/**
 * Low-poly superbike in a blue / white racing livery.
 * Local axes: x points forward, y up, wheels touch the ground at y = 0. About 3 units long.
 */
export function buildBike(): Bike {
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const RACE_BLUE = 0x1d3fd1;
  const GOLD = 0xd6a536;
  const bike = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const body = new THREE.Group(); // everything above the wheels: shakes when the bike "revs"
  bike.add(body);
  for (const x of [-1.15, 1.15]) {
    const wheel = new THREE.Group();
    mesh(new THREE.TorusGeometry(0.4, 0.12, 8, 24), C.ink, { edges: false, parent: wheel });
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16), 0x2a2a2a, { edges: false, parent: wheel }).rotation.x = Math.PI / 2;
    for (let k = 0; k < 5; k++) {
      const spoke = mesh(box(0.05, 0.3, 0.06), GOLD, { edges: false, parent: wheel });
      spoke.rotation.z = (k * Math.PI * 2) / 5;
      spoke.translateY(0.15);
    }
    for (const z of [-0.09, 0.09]) {
      const disc = mesh(new THREE.CylinderGeometry(x > 0 ? 0.25 : 0.18, x > 0 ? 0.25 : 0.18, 0.02, 14), C.grey, { edges: false, parent: wheel });
      disc.rotation.x = Math.PI / 2;
      disc.position.z = z;
      if (x < 0) break; // a single smaller disc at the back
    }
    wheel.position.set(x, 0.52, 0);
    bike.add(wheel);
    wheels.push(wheel);
  }
  // Front forks (gold) and swingarm
  for (const z of [-0.13, 0.13]) {
    bar(v(1.15, 0.52, z), v(0.72, 1.6, z), 0.055, GOLD, body);
    bar(v(-1.15, 0.52, z), v(-0.25, 0.78, z), 0.06, 0x2a2a2a, body);
  }
  // Engine and exhaust
  mesh(box(0.85, 0.55, 0.42), 0x2a2a2a, { parent: body }).position.set(0.05, 0.78, 0);
  mesh(box(0.55, 0.2, 0.3), C.grey, { parent: body }).position.set(0.15, 0.42, 0);
  bar(v(-0.45, 0.72, 0.24), v(-1.15, 1.0, 0.24), 0.1, C.grey, body);
  // Bodywork: fairing, white side panel, tank, seat, tail and screen
  mesh(profile([[1.02, 1.55], [0.9, 1.18], [0.4, 0.82], [-0.08, 0.72], [-0.12, 1.1], [0.38, 1.45], [0.76, 1.72]], 0.5), RACE_BLUE, { parent: body });
  mesh(profile([[0.62, 1.3], [0.24, 0.98], [0.02, 0.98], [0.34, 1.32]], 0.52), C.paper, { parent: body });
  mesh(profile([[0.46, 1.46], [-0.05, 1.64], [-0.46, 1.48], [-0.4, 1.18], [0.4, 1.18]], 0.56), RACE_BLUE, { parent: body });
  mesh(profile([[-0.44, 1.46], [-0.96, 1.52], [-1.0, 1.43], [-0.44, 1.38]], 0.36), C.ink, { parent: body });
  mesh(profile([[-0.42, 1.36], [-1.0, 1.43], [-1.5, 1.66], [-1.42, 1.5], [-0.62, 1.12]], 0.34), RACE_BLUE, { parent: body });
  mesh(profile([[-1.1, 1.5], [-1.45, 1.63], [-1.43, 1.56], [-1.12, 1.45]], 0.36), C.paper, { parent: body });
  mesh(profile([[0.74, 1.7], [0.46, 1.92], [0.38, 1.66]], 0.3), 0x22262e, { parent: body });
  // Twin headlights: they light up at night and flash when the bike revs
  const headlight = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, emissive: 0xdfe8ff, emissiveIntensity: 0.2 });
  for (const z of [-0.12, 0.12]) {
    const lightMesh = new THREE.Mesh(box(0.06, 0.07, 0.13), headlight);
    lightMesh.position.set(1.0, 1.43, z);
    lightMesh.rotation.z = -0.5;
    body.add(lightMesh);
  }
  // Clip-on handlebars, mirrors and a tail light
  bar(v(0.66, 1.62, -0.36), v(0.66, 1.62, 0.36), 0.03, C.ink, body);
  for (const z of [-0.32, 0.32]) mesh(box(0.06, 0.08, 0.14), C.ink, { parent: body }).position.set(0.68, 1.82, z);
  mesh(box(0.05, 0.05, 0.16), C.red, { edges: false, emissive: 0x661010, parent: body }).position.set(-1.47, 1.58, 0);
  return { group: bike, body, wheels, headlight };
}
