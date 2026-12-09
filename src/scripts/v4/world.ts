import * as THREE from 'three';
import { C, mesh, box, canvasTexture } from '../three/kit';

/*
 * The mountain world for /v4: low-poly terrain, a closed-loop road that climbs over
 * one hill per portfolio section, checkpoint arches on each summit, trees, rocks and clouds.
 *
 * The road is a closed Catmull-Rom curve. Its control points alternate between summits
 * (checkpoints) and valleys, so checkpoint k sits exactly at curve parameter t = k / N.
 */

export interface CheckpointDef {
  key: string;
  label: string;
}

export interface Checkpoint extends CheckpointDef {
  t: number;
  position: THREE.Vector3;
  marker: THREE.Mesh;
  arch: THREE.Group;
}

export interface World {
  root: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  length: number;
  checkpoints: Checkpoint[];
  clouds: THREE.Group;
  /** Ground height at a point, for keeping the camera above the hills. */
  heightAt: (x: number, z: number) => number;
}

export const ROAD_WIDTH = 6;
const UP = new THREE.Vector3(0, 1, 0);

/** Small deterministic random generator, so the scenery is the same on every visit. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function buildWorld(defs: CheckpointDef[]): World {
  const root = new THREE.Group();
  const N = defs.length;

  /* ---------- Road curve: summit, valley, summit, valley… around a loop ---------- */
  const control: THREE.Vector3[] = [];
  const summitY: number[] = [];
  for (let i = 0; i < N * 2; i++) {
    const a = (i / (N * 2)) * Math.PI * 2 - Math.PI / 2;
    const summit = i % 2 === 0;
    const r = (summit ? 74 : 62) + Math.sin(i * 2.3) * 6;
    const y = summit ? 15 + Math.sin(i * 1.05) * 4 : 3 + Math.sin(i * 1.3) * 1.5;
    if (summit) summitY.push(y);
    control.push(new THREE.Vector3(Math.cos(a) * r * 1.2, y, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(control, true, 'catmullrom', 0.5);
  const length = curve.getLength();

  // Coarse samples of the road, used to blend the terrain into it.
  const COARSE = 360;
  const rx = new Float32Array(COARSE);
  const ry = new Float32Array(COARSE);
  const rz = new Float32Array(COARSE);
  for (let i = 0; i < COARSE; i++) {
    const p = curve.getPoint(i / COARSE);
    rx[i] = p.x;
    ry[i] = p.y;
    rz[i] = p.z;
  }
  const summits = defs.map((_, k) => curve.getPoint(k / N));

  /** Distance to the road (horizontal) and the road's height there. */
  function nearestRoad(x: number, z: number) {
    let best = Infinity;
    let h = 0;
    for (let i = 0; i < COARSE; i++) {
      const dx = x - rx[i];
      const dz = z - rz[i];
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        h = ry[i];
      }
    }
    return { dist: Math.sqrt(best), h };
  }

  /** Rolling hills, a hill under every checkpoint, and mountains around the outside. */
  function natural(x: number, z: number) {
    let h =
      2 +
      6 * Math.sin(x * 0.045) * Math.cos(z * 0.05) +
      3.5 * Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.09 + 0.7) +
      1.5 * Math.sin(x * 0.23 + z * 0.19);
    for (let k = 0; k < N; k++) {
      const dx = x - summits[k].x;
      const dz = z - summits[k].z;
      h += (summitY[k] - 1) * Math.exp(-(dx * dx + dz * dz) / (2 * 20 * 20));
    }
    const d = Math.hypot(x / 1.2, z);
    const angle = Math.atan2(z, x);
    h += smoothstep(100, 210, d) * (55 + 25 * Math.sin(angle * 5 + 0.5) + 12 * Math.sin(angle * 13));
    return h;
  }

  function heightAt(x: number, z: number) {
    const road = nearestRoad(x, z);
    const w = smoothstep(5, 24, road.dist);
    return THREE.MathUtils.lerp(road.h - 0.6, natural(x, z), w);
  }

  /* ---------- Terrain ---------- */
  const SIZE = 620;
  const SEG = 180;
  const plane = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  plane.rotateX(-Math.PI / 2);
  const pos = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  const terrainGeo = plane.toNonIndexed();
  terrainGeo.computeVertexNormals();
  const tpos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(tpos.count * 3);
  const rand = rng(7);
  const grassA = new THREE.Color(0x6fa64f);
  const grassB = new THREE.Color(0x4f8a42);
  const forest = new THREE.Color(0x3a6e3a);
  const rock = new THREE.Color(0x8c8a82);
  const snow = new THREE.Color(C.paper);
  const c = new THREE.Color();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < tpos.count; i += 3) {
    const y = (tpos.getY(i) + tpos.getY(i + 1) + tpos.getY(i + 2)) / 3;
    // Face slope: steep faces show rock.
    a.set(tpos.getX(i + 1) - tpos.getX(i), tpos.getY(i + 1) - tpos.getY(i), tpos.getZ(i + 1) - tpos.getZ(i));
    b.set(tpos.getX(i + 2) - tpos.getX(i), tpos.getY(i + 2) - tpos.getY(i), tpos.getZ(i + 2) - tpos.getZ(i));
    n.crossVectors(a, b).normalize();
    const steep = 1 - Math.abs(n.y);
    if (y > 52) c.copy(snow);
    else if (y > 30 || steep > 0.45) c.copy(rock);
    else if (y > 18) c.copy(forest);
    else c.copy(rand() > 0.5 ? grassA : grassB);
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.05);
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], (i + v) * 3);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  );
  terrain.receiveShadow = true;
  root.add(terrain);

  /* ---------- Road surface, markings, kerbs ---------- */
  const S = 1000;
  const frames: { p: THREE.Vector3; s: THREE.Vector3 }[] = [];
  for (let i = 0; i < S; i++) {
    const t = i / S;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const s = new THREE.Vector3().crossVectors(tan, UP).normalize();
    frames.push({ p, s });
  }
  /** A strip along the road between two (side offset, height) edges; keep() skips segments for dashes. */
  function strip(offA: number, liftA: number, offB: number, liftB: number, color: number, keep: (i: number) => boolean = () => true) {
    const verts: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < S; i++) {
      const { p, s } = frames[i];
      verts.push(p.x + s.x * offA, p.y + liftA, p.z + s.z * offA, p.x + s.x * offB, p.y + liftB, p.z + s.z * offB);
    }
    for (let i = 0; i < S; i++) {
      if (!keep(i)) continue;
      const j = (i + 1) % S;
      const a0 = i * 2, a1 = i * 2 + 1, b0 = j * 2, b1 = j * 2 + 1;
      index.push(a0, b0, a1, a1, b0, b1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    root.add(m);
    return m;
  }
  const W = ROAD_WIDTH / 2;
  strip(-W, 0.06, W, 0.06, 0x232323); // asphalt
  strip(-W + 0.25, 0.08, -W + 0.45, 0.08, C.paper); // edge lines
  strip(W - 0.45, 0.08, W - 0.25, 0.08, C.paper);
  strip(-0.12, 0.09, 0.12, 0.09, C.acid, (i) => Math.floor(i / 5) % 2 === 0); // centre dashes
  for (const side of [-1, 1]) {
    // Kerbs in alternating acid and ink, plus a skirt down to the ground
    strip(side * W, 0.14, side * (W + 0.6), 0.14, C.acid, (i) => Math.floor(i / 4) % 2 === 0);
    strip(side * W, 0.14, side * (W + 0.6), 0.14, C.ink, (i) => Math.floor(i / 4) % 2 === 1);
    strip(side * (W + 0.6), 0.14, side * (W + 0.6), -2, 0x2a2926);
  }

  /* ---------- Checkpoint arches on each summit ---------- */
  const checkpoints: Checkpoint[] = defs.map((def, k) => {
    const t = k / N;
    const p = curve.getPoint(t);
    // The arch stands a few metres before the summit, so the parked bike is framed in front of it.
    const archT = (t - 8 / length + 1) % 1;
    const ap = curve.getPoint(archT);
    const tanH = curve.getTangent(archT).setY(0).normalize();
    const s = new THREE.Vector3().crossVectors(tanH, UP).normalize();
    const arch = new THREE.Group();
    arch.matrix.makeBasis(s, UP, tanH.clone().negate());
    arch.quaternion.setFromRotationMatrix(arch.matrix);
    arch.position.copy(ap);
    const span = W + 1.2;
    for (const x of [-span, span]) {
      mesh(box(0.5, 7.4, 0.5), C.ink, { parent: arch }).position.set(x, 3.7, 0);
      mesh(box(1.2, 0.3, 1.2), C.ink, { parent: arch }).position.set(x, 0.15, 0);
    }
    const num = String(k + 1).padStart(2, '0');
    const tex = canvasTexture(1024, 200, (ctx) => {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, 1024, 200);
      ctx.fillStyle = '#e9ff4d';
      ctx.font = '130px Anton, Impact, sans-serif';
      ctx.fillText(def.label.toUpperCase(), 170, 160);
      ctx.font = '30px "JetBrains Mono", monospace';
      ctx.fillText(num, 40, 80);
      ctx.fillStyle = '#f2f0ea';
      ctx.font = '20px "JetBrains Mono", monospace';
      ctx.fillText('CHECKPOINT', 40, 160);
      ctx.strokeStyle = '#e9ff4d';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 1016, 192);
    });
    const bannerW = span * 2 + 0.5;
    const bannerH = bannerW * (200 / 1024);
    mesh(box(bannerW, bannerH + 0.1, 0.25), C.ink, { parent: arch }).position.set(0, 7.4, 0);
    for (const flip of [0, Math.PI]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), new THREE.MeshBasicMaterial({ map: tex }));
      face.rotation.y = flip;
      face.position.set(0, 7.4, flip ? -0.13 : 0.13);
      arch.add(face);
    }
    root.add(arch);

    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.7),
      new THREE.MeshStandardMaterial({ color: C.acid, emissive: C.acid, emissiveIntensity: 0.4, flatShading: true })
    );
    marker.add(new THREE.LineSegments(new THREE.EdgesGeometry(marker.geometry), new THREE.LineBasicMaterial({ color: C.ink })));
    marker.position.copy(ap).add(new THREE.Vector3(0, 10.2, 0));
    marker.userData.baseY = marker.position.y;
    root.add(marker);

    return { ...def, t, position: p, marker, arch };
  });

  /* ---------- Trees and rocks (instanced, so hundreds cost three draw calls) ---------- */
  const r = rng(42);
  const spots: { x: number; z: number; y: number; s: number }[] = [];
  for (let tries = 0; spots.length < 420 && tries < 6000; tries++) {
    const x = (r() - 0.5) * 380;
    const z = (r() - 0.5) * 330;
    const road = nearestRoad(x, z);
    if (road.dist < 8) continue;
    const y = heightAt(x, z);
    if (y > 34) continue;
    spots.push({ x, z, y, s: 0.7 + r() * 0.8 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.4, 5);
  const crownGeo = new THREE.ConeGeometry(1.6, 3.4, 6);
  const topGeo = new THREE.ConeGeometry(1.1, 2.4, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: C.woodDark, flatShading: true }), spots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0x2f6b3c, flatShading: true }), spots.length);
  const tops = new THREE.InstancedMesh(topGeo, new THREE.MeshStandardMaterial({ color: 0x3e8e4f, flatShading: true }), spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  spots.forEach((sp, i) => {
    q.setFromAxisAngle(UP, r() * Math.PI);
    sc.setScalar(sp.s);
    m4.compose(new THREE.Vector3(sp.x, sp.y + 0.7 * sp.s, sp.z), q, sc);
    trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(sp.x, sp.y + 2.8 * sp.s, sp.z), q, sc);
    crowns.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(sp.x, sp.y + 4.4 * sp.s, sp.z), q, sc);
    tops.setMatrixAt(i, m4);
  });
  for (const im of [trunks, crowns, tops]) {
    im.castShadow = true;
    im.receiveShadow = true;
    root.add(im);
  }

  const rockSpots: THREE.Matrix4[] = [];
  for (let tries = 0; rockSpots.length < 80 && tries < 2000; tries++) {
    const x = (r() - 0.5) * 400;
    const z = (r() - 0.5) * 340;
    if (nearestRoad(x, z).dist < 7) continue;
    const s = 0.6 + r() * 2.2;
    q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
    rockSpots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + s * 0.3, z), q, new THREE.Vector3(s, s * 0.7, s)));
  }
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x7d7b73, flatShading: true }),
    rockSpots.length
  );
  rockSpots.forEach((mat, i) => rocks.setMatrixAt(i, mat));
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  root.add(rocks);

  /* ---------- Clouds ---------- */
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(r() * 3);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + r() * 3, 0), cloudMat);
      puff.position.set(j * 4 - puffs * 2, r() * 2, (r() - 0.5) * 4);
      puff.scale.y = 0.7;
      cloud.add(puff);
    }
    const ang = r() * Math.PI * 2;
    const rad = 60 + r() * 140;
    cloud.position.set(Math.cos(ang) * rad, 48 + r() * 26, Math.sin(ang) * rad);
    clouds.add(cloud);
  }
  root.add(clouds);

  return { root, curve, length, checkpoints, clouds, heightAt };
}
