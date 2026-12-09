import * as THREE from 'three';

/*
 * Shared building blocks for the low-poly 3D versions: brand palette, flat-shaded
 * materials with black outlines, and a few geometry helpers.
 */

/** Brand palette, shared with the 2D versions. */
export const C = {
  ink: 0x0a0a0a,
  acid: 0xe9ff4d,
  paper: 0xf2f0ea,
  floor: 0x1c1b19,
  wood: 0x8a6a4a,
  woodDark: 0x5e4630,
  grey: 0x9a988f,
  cork: 0xb98b5a,
  blue: 0x2f5bff,
  red: 0xff4d3d,
  green: 0x3e8e4f,
};

export const MEDAL = { gold: 0xf2b632, silver: 0xc8ccd2, bronze: 0xc27a3a } as const;

/** A flat side profile (x forward, y up) extruded to a given width and centred on z = 0. */
export function profile(points: [number, number][], width: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  return g;
}

export const edgeMat = new THREE.LineBasicMaterial({ color: C.ink });

/** One shared material per colour keeps the number of GPU state changes low. */
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
export function flatMaterial(color: number, emissive: number) {
  const key = `${color}-${emissive}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.85, metalness: 0, flatShading: true });
    materialCache.set(key, mat);
  }
  return mat;
}
export function texturedMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 });
}

/** A box/cylinder/etc. with flat shading, shadows and black outlines for the brutalist look. */
export function mesh(
  geometry: THREE.BufferGeometry,
  color: number,
  opts: { edges?: boolean; parent?: THREE.Object3D; map?: THREE.Texture; emissive?: number } = {}
) {
  const m = new THREE.Mesh(geometry, opts.map ? texturedMaterial(opts.map) : flatMaterial(color, opts.emissive ?? 0));
  // Only bigger objects cast shadows: small props add draw calls without visibly changing the shadows.
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  m.castShadow = Math.max(size.x, size.y, size.z) > 0.6;
  m.receiveShadow = true;
  if (opts.edges !== false) {
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), edgeMat);
    lines.raycast = () => {};
    m.add(lines);
  }
  opts.parent?.add(m);
  return m;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** A cylinder stretched between two points, used for the bike frame and lamp. */
export function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, parent: THREE.Object3D) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), color, { edges: false, parent });
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Draws text onto a canvas and returns it as a texture. */
export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
