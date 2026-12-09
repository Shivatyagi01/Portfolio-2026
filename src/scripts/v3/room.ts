import * as THREE from 'three';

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

export type SectionKey = 'work' | 'about' | 'services' | 'experience' | 'stack' | 'contact';

export interface Hotspot {
  key: SectionKey;
  label: string;
  group: THREE.Group;
  marker: THREE.Mesh;
  edges: THREE.LineSegments[];
  /** Where the camera sits, and what it looks at, when this object is opened. */
  focus: { position: THREE.Vector3; target: THREE.Vector3 };
}

const edgeMat = new THREE.LineBasicMaterial({ color: C.ink });

/** One shared material per colour keeps the number of GPU state changes low. */
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
function flatMaterial(color: number, emissive: number) {
  const key = `${color}-${emissive}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.85, metalness: 0, flatShading: true });
    materialCache.set(key, mat);
  }
  return mat;
}
function texturedMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 });
}

/** A box/cylinder/etc. with flat shading, shadows and black outlines for the brutalist look. */
function mesh(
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

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** A cylinder stretched between two points, used for the bike frame and lamp. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, parent: THREE.Object3D) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), color, { edges: false, parent });
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Draws text onto a canvas and returns it as a texture. */
function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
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

function hotspot(
  key: SectionKey,
  label: string,
  group: THREE.Group,
  markerAt: THREE.Vector3,
  focus: { position: [number, number, number]; target: [number, number, number] }
): Hotspot {
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22),
    new THREE.MeshStandardMaterial({ color: C.acid, emissive: C.acid, emissiveIntensity: 0.35, flatShading: true })
  );
  marker.add(new THREE.LineSegments(new THREE.EdgesGeometry(marker.geometry), edgeMat));
  marker.position.copy(markerAt);
  marker.userData.key = key;
  group.userData.key = key;
  const edges: THREE.LineSegments[] = [];
  const outline = edgeMat.clone();
  group.traverse((o) => {
    if (o instanceof THREE.LineSegments) {
      o.material = outline;
      edges.push(o);
    }
  });
  group.userData.baseY = group.position.y;
  return {
    key,
    label,
    group,
    marker,
    edges,
    focus: { position: new THREE.Vector3(...focus.position), target: new THREE.Vector3(...focus.target) },
  };
}

export interface RoomData {
  experience: { company: string; years: string }[];
  services: string[];
}

export interface Room {
  root: THREE.Group;
  hotspots: Hotspot[];
  screen: THREE.MeshStandardMaterial;
  bikeWheels: THREE.Object3D[];
  plant: THREE.Object3D;
}

export function buildRoom(textures: { photo: THREE.Texture; firstProject: THREE.Texture }, data: RoomData): Room {
  const root = new THREE.Group();
  const hotspots: Hotspot[] = [];

  /* ---------- Shell: floor slab and two walls (cut-away diorama) ---------- */
  const floor = mesh(box(10.6, 0.5, 10.6), C.floor, { parent: root });
  floor.position.set(0, -0.25, 0);
  // Floor planks
  for (let i = -4; i <= 4; i += 1.33) {
    const line = mesh(box(10, 0.01, 0.02), 0x2a2926, { edges: false, parent: root });
    line.position.set(0, 0.005, i);
  }
  const backWall = mesh(box(10.6, 6, 0.3), C.paper, { parent: root });
  backWall.position.set(0, 3, -5.15);
  const leftWall = mesh(box(0.3, 6, 10.6), C.paper, { parent: root });
  leftWall.position.set(-5.15, 3, 0);
  // Skirting
  mesh(box(10, 0.25, 0.06), C.ink, { parent: root }).position.set(0, 0.125, -4.97);
  mesh(box(0.06, 0.25, 10), C.ink, { parent: root }).position.set(-4.97, 0.125, 0);

  // Acid rug
  const rug = mesh(box(4.4, 0.04, 3.2), C.acid, { parent: root });
  rug.position.set(0.6, 0.02, 0.8);

  /* ---------- Desk + monitor (Projects) ---------- */
  const desk = new THREE.Group();
  mesh(box(3.4, 0.15, 1.5), C.wood, { parent: desk }).position.set(0, 1.5, 0);
  for (const [x, z] of [[-1.55, -0.6], [1.55, -0.6], [-1.55, 0.6], [1.55, 0.6]]) {
    mesh(box(0.12, 1.5, 0.12), C.ink, { parent: desk }).position.set(x, 0.75, z);
  }
  // Monitor
  mesh(box(0.5, 0.05, 0.3), C.ink, { parent: desk }).position.set(0, 1.6, -0.35);
  mesh(box(0.1, 0.55, 0.08), C.ink, { parent: desk }).position.set(0, 1.85, -0.4);
  mesh(box(1.9, 1.15, 0.08), C.ink, { parent: desk }).position.set(0, 2.55, -0.38);
  const screenMat = new THREE.MeshStandardMaterial({ map: textures.firstProject, emissive: 0xffffff, emissiveMap: textures.firstProject, emissiveIntensity: 0.55 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.04), screenMat);
  screen.position.set(0, 2.55, -0.335);
  desk.add(screen);
  // Keyboard, mouse, mug
  mesh(box(1.1, 0.05, 0.35), C.grey, { parent: desk }).position.set(-0.1, 1.6, 0.25);
  mesh(box(0.14, 0.05, 0.22), C.grey, { parent: desk }).position.set(0.75, 1.6, 0.28);
  const mug = mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.25, 12), C.acid, { edges: false, parent: desk });
  mug.position.set(-1.25, 1.7, 0.2);
  desk.position.set(1.3, 0, -3.95);
  root.add(desk);
  hotspots.push(
    hotspot('work', 'Projects', desk, new THREE.Vector3(1.3, 3.65, -4.3), {
      position: [2.6, 3.4, 1.8],
      target: [1.3, 2.5, -4.3],
    })
  );

  // Chair (decor)
  const chair = new THREE.Group();
  mesh(box(0.9, 0.12, 0.9), C.ink, { parent: chair }).position.set(0, 0.95, 0);
  mesh(box(0.9, 1.0, 0.1), C.ink, { parent: chair }).position.set(0, 1.5, 0.42);
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), C.grey, { edges: false, parent: chair }).position.set(0, 0.5, 0);
  mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 5), C.ink, { parent: chair }).position.set(0, 0.06, 0);
  chair.position.set(1.4, 0, -2.6);
  chair.rotation.y = -0.25;
  root.add(chair);

  /* ---------- Phone on the desk (Contact) ---------- */
  const phone = new THREE.Group();
  mesh(box(0.3, 0.05, 0.55), C.ink, { parent: phone });
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.47),
    new THREE.MeshStandardMaterial({ color: C.acid, emissive: C.acid, emissiveIntensity: 0.5 })
  );
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.03;
  phone.add(phoneScreen);
  phone.position.set(2.55, 1.6, -3.6);
  phone.rotation.y = -0.4;
  root.add(phone);
  hotspots.push(
    hotspot('contact', 'Contact', phone, new THREE.Vector3(2.55, 2.25, -3.6), {
      position: [3.3, 3.2, -1.9],
      target: [2.55, 1.6, -3.6],
    })
  );

  /* ---------- Photo frame (About) ---------- */
  const frame = new THREE.Group();
  mesh(box(1.5, 2.15, 0.1), C.ink, { parent: frame });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.88), new THREE.MeshStandardMaterial({ map: textures.photo }));
  photo.position.z = 0.056;
  frame.add(photo);
  frame.position.set(-1.9, 3.55, -4.95);
  root.add(frame);
  hotspots.push(
    hotspot('about', 'About me', frame, new THREE.Vector3(-1.9, 4.95, -4.6), {
      position: [-1.2, 3.8, 0.2],
      target: [-1.9, 3.5, -4.9],
    })
  );

  /* ---------- Bookshelf (Stack) ---------- */
  const shelf = new THREE.Group();
  const sw = 1.7, sh = 3.6, sd = 0.8;
  mesh(box(0.08, sh, sd), C.woodDark, { parent: shelf }).position.set(-sw / 2, sh / 2, 0);
  mesh(box(0.08, sh, sd), C.woodDark, { parent: shelf }).position.set(sw / 2, sh / 2, 0);
  mesh(box(sw, sh, 0.05), C.woodDark, { parent: shelf }).position.set(0, sh / 2, -sd / 2);
  const bookColors = [C.acid, C.ink, C.red, C.blue, C.paper, C.grey, C.acid, C.green];
  for (let s = 0; s < 4; s++) {
    const y = 0.05 + s * 0.9;
    mesh(box(sw, 0.07, sd), C.woodDark, { parent: shelf }).position.set(0, y, 0);
    if (s === 3) continue;
    let x = -sw / 2 + 0.12;
    let i = s * 3;
    while (x < sw / 2 - 0.2) {
      const w = 0.1 + ((i * 37) % 5) * 0.025;
      const h = 0.5 + ((i * 53) % 4) * 0.07;
      const book = mesh(box(w, h, 0.55), bookColors[i % bookColors.length], { parent: shelf });
      book.position.set(x + w / 2, y + 0.04 + h / 2, 0.05);
      if (i % 7 === 3) book.rotation.z = 0.18;
      x += w + 0.02;
      i++;
    }
  }
  // Small cube "trophy" on top shelf
  mesh(box(0.35, 0.35, 0.35), C.acid, { parent: shelf }).position.set(-0.3, 2.95, 0);
  shelf.position.set(-3.95, 0, -4.5);
  root.add(shelf);
  hotspots.push(
    hotspot('stack', 'My stack', shelf, new THREE.Vector3(-3.95, 4.15, -4.4), {
      position: [-2.4, 2.9, 0.2],
      target: [-3.95, 1.8, -4.5],
    })
  );

  /* ---------- Corkboard with notes (Experience) ---------- */
  const cork = new THREE.Group();
  const corkTex = canvasTexture(768, 480, (ctx) => {
    ctx.fillStyle = '#b98b5a';
    ctx.fillRect(0, 0, 768, 480);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(80,50,20,${Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * 768, Math.random() * 480, 3, 3);
    }
    data.experience.slice(0, 4).forEach((e, i) => {
      const x = 40 + (i % 2) * 360;
      const y = 30 + Math.floor(i / 2) * 220;
      ctx.save();
      ctx.translate(x + 150, y + 90);
      ctx.rotate(((i % 2 ? 1 : -1) * (2 + i)) * (Math.PI / 180));
      ctx.fillStyle = i === 0 ? '#e9ff4d' : '#f2f0ea';
      ctx.fillRect(-150, -90, 300, 180);
      ctx.strokeStyle = '#0a0a0a';
      ctx.lineWidth = 4;
      ctx.strokeRect(-150, -90, 300, 180);
      ctx.fillStyle = '#0a0a0a';
      ctx.font = '40px Anton, Impact, sans-serif';
      ctx.textAlign = 'center';
      const name = e.company.replace(' Pvt Ltd.', '').toUpperCase();
      ctx.fillText(name.length > 16 ? name.slice(0, 15) + '…' : name, 0, 0);
      ctx.font = '22px "JetBrains Mono", monospace';
      ctx.fillText(e.years.replace('—', '-'), 0, 45);
      ctx.fillStyle = '#ff4d3d';
      ctx.beginPath();
      ctx.arc(0, -70, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  });
  mesh(box(0.1, 1.75, 2.8), C.woodDark, { parent: cork });
  const corkFace = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshStandardMaterial({ map: corkTex }));
  corkFace.rotation.y = Math.PI / 2;
  corkFace.position.x = 0.055;
  cork.add(corkFace);
  cork.position.set(-4.95, 3.4, -1.7);
  root.add(cork);
  hotspots.push(
    hotspot('experience', 'Experience', cork, new THREE.Vector3(-4.6, 4.65, -1.7), {
      position: [-0.4, 3.7, -1.2],
      target: [-4.9, 3.4, -1.7],
    })
  );

  /* ---------- "What I do" poster (Services) ---------- */
  const poster = new THREE.Group();
  const posterTex = canvasTexture(512, 700, (ctx) => {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, 512, 700);
    ctx.fillStyle = '#e9ff4d';
    ctx.font = '150px Anton, Impact, sans-serif';
    ctx.fillText('WHAT', 30, 170);
    ctx.fillText('I DO', 30, 320);
    ctx.font = '24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f2f0ea';
    data.services.forEach((s, i) => ctx.fillText(`${String(i + 1).padStart(2, '0')}  ${s.toUpperCase()}`, 34, 420 + i * 58));
    ctx.strokeStyle = '#e9ff4d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 690);
  });
  const posterFace = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 2.25), new THREE.MeshStandardMaterial({ map: posterTex }));
  posterFace.rotation.y = Math.PI / 2;
  poster.add(posterFace);
  mesh(box(0.04, 2.3, 1.7), C.ink, { parent: poster }).position.x = -0.03;
  poster.position.set(-4.97, 3.4, 1.9);
  root.add(poster);
  hotspots.push(
    hotspot('services', 'Services', poster, new THREE.Vector3(-4.6, 4.9, 1.9), {
      position: [-0.6, 3.6, 2.4],
      target: [-4.9, 3.4, 1.9],
    })
  );

  /* ---------- Bike (About — off-duty) ---------- */
  const bike = new THREE.Group();
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const R = v(-0.85, 0.5), B = v(-0.1, 0.45), S = v(-0.32, 1.28), H = v(0.55, 1.22), F = v(0.85, 0.5);
  const wheels: THREE.Object3D[] = [];
  for (const p of [R, F]) {
    const wheel = new THREE.Group();
    mesh(new THREE.TorusGeometry(0.45, 0.055, 8, 28), C.ink, { edges: false, parent: wheel });
    for (let k = 0; k < 4; k++) {
      const spoke = mesh(box(0.86, 0.015, 0.015), C.grey, { edges: false, parent: wheel });
      spoke.rotation.z = (k * Math.PI) / 4;
    }
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), C.grey, { edges: false, parent: wheel }).rotation.x = Math.PI / 2;
    wheel.position.copy(p);
    bike.add(wheel);
    wheels.push(wheel);
  }
  for (const [a, b] of [[R, B], [R, S], [B, S], [S, H], [B, H], [H, F]]) bar(a, b, 0.045, C.acid, bike);
  bar(S, v(-0.34, 1.42), 0.03, C.ink, bike);
  mesh(box(0.35, 0.07, 0.16), C.ink, { parent: bike }).position.set(-0.36, 1.46, 0);
  bar(H, v(0.6, 1.45), 0.03, C.ink, bike);
  bar(v(0.6, 1.45, -0.32), v(0.6, 1.45, 0.32), 0.03, C.ink, bike);
  mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), C.ink, { edges: false, parent: bike })
    .rotation.set(Math.PI / 2, 0, 0);
  bike.children[bike.children.length - 1].position.copy(B);
  bike.position.set(3.4, 0, 1.6);
  bike.rotation.y = 0.55;
  bike.scale.setScalar(1.25);
  root.add(bike);
  hotspots.push(
    hotspot('about', 'Off duty', bike, new THREE.Vector3(3.4, 2.45, 1.6), {
      position: [6.2, 2.8, 5.2],
      target: [3.4, 0.9, 1.6],
    })
  );

  /* ---------- Decor: plant and floor lamp ---------- */
  const plant = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.7, 8), C.paper, { parent: plant }).position.y = 0.35;
  const leaves = new THREE.Group();
  for (const [x, y, z, s] of [[0, 1.2, 0, 0.55], [0.25, 1.6, 0.1, 0.4], [-0.2, 1.55, -0.1, 0.42], [0.05, 1.95, 0, 0.32]]) {
    mesh(new THREE.IcosahedronGeometry(s, 0), C.green, { parent: leaves }).position.set(x, y, z);
  }
  plant.add(leaves);
  plant.position.set(-4.1, 0, 4.0);
  root.add(plant);

  const lamp = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 10), C.ink, { parent: lamp }).position.y = 0.03;
  bar(v(0, 0), v(0, 3.6), 0.035, C.ink, lamp);
  const shade = mesh(new THREE.ConeGeometry(0.45, 0.6, 10, 1, true), C.acid, { parent: lamp });
  shade.position.y = 3.6;
  const bulb = new THREE.PointLight(0xfff3c4, 6, 6, 1.5);
  bulb.position.y = 3.4;
  lamp.add(bulb);
  lamp.position.set(4.3, 0, -4.3);
  root.add(lamp);

  for (const h of hotspots) root.add(h.marker);

  return { root, hotspots, screen: screenMat, bikeWheels: wheels, plant: leaves };
}
