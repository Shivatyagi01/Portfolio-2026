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

export type SectionKey = 'work' | 'about' | 'services' | 'experience' | 'stack' | 'awards' | 'contact';
/** Clickable things: sections open the panel, 'lights' toggles the room lights. */
export type HotspotKey = SectionKey | 'lights';

export interface Hotspot {
  key: HotspotKey;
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
  key: HotspotKey,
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
  awards: { medal: 'gold' | 'silver' | 'bronze'; event: string; level: string; year?: string }[];
}

const MEDAL = { gold: 0xf2b632, silver: 0xc8ccd2, bronze: 0xc27a3a } as const;

/** A flat side profile (x forward, y up) extruded to a given width and centred on z = 0. */
function profile(points: [number, number][], width: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  return g;
}

export interface Room {
  root: THREE.Group;
  hotspots: Hotspot[];
  screen: THREE.MeshStandardMaterial;
  plant: THREE.Object3D;
  bike: { group: THREE.Group; body: THREE.Group; headlight: THREE.MeshStandardMaterial };
  lamp: { light: THREE.PointLight; bulb: THREE.MeshStandardMaterial; hotspot: Hotspot };
  /** Each medal's pivot (swings) and disc (flips). */
  medals: { pivot: THREE.Group; disc: THREE.Group; material: THREE.MeshStandardMaterial }[];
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

  /* ---------- Sport bike (About — off duty) ---------- */
  // Low-poly superbike in a blue / white racing livery. x points forward, wheels sit on y = 0.
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const RACE_BLUE = 0x1d3fd1;
  const GOLD = 0xd6a536;
  const bike = new THREE.Group();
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
  bike.position.set(1.7, 0, 1.0);
  bike.rotation.y = 0.55;
  root.add(bike);
  const bikeHotspot = hotspot('about', 'Off duty · the bike', bike, new THREE.Vector3(1.7, 2.6, 1.0), {
    position: [6.6, 3.4, 5.9],
    target: [1.7, 1.0, 1.0],
  });
  hotspots.push(bikeHotspot);

  /* ---------- Medal wall (Awards) ---------- */
  const awards = new THREE.Group();
  mesh(box(0.06, 1.95, 1.55), C.ink, { parent: awards });
  mesh(box(0.14, 0.09, 1.35), C.woodDark, { parent: awards }).position.set(0.08, 0.72, 0);
  const plaqueTex = canvasTexture(512, 220, (ctx) => {
    ctx.fillStyle = '#e9ff4d';
    ctx.fillRect(0, 0, 512, 220);
    ctx.fillStyle = '#0a0a0a';
    ctx.font = '92px Anton, Impact, sans-serif';
    ctx.fillText('AWARDS', 28, 106);
    ctx.font = '22px "JetBrains Mono", monospace';
    data.awards.slice(0, 3).forEach((a, i) =>
      ctx.fillText(`${a.medal.toUpperCase()} · ${a.event.toUpperCase()} · ${a.level.toUpperCase()}`, 30, 150 + i * 30)
    );
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.56), new THREE.MeshStandardMaterial({ map: plaqueTex }));
  plaque.rotation.y = Math.PI / 2;
  plaque.position.set(0.04, -0.6, 0);
  awards.add(plaque);
  const medals: Room['medals'] = [];
  const count = Math.max(1, data.awards.length);
  const gap = Math.min(0.42, 1.2 / count);
  data.awards.forEach((a, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.16, 0.68, (i - (count - 1) / 2) * gap);
    // Two-tone ribbon in a V
    for (const [side, color] of [[-1, C.acid], [1, C.blue]] as const) {
      const strip = mesh(box(0.02, 0.5, 0.09), color, { edges: false, parent: pivot });
      strip.position.set(0, -0.23, side * 0.05);
      strip.rotation.x = side * -0.17;
    }
    const material = new THREE.MeshStandardMaterial({
      color: MEDAL[a.medal],
      emissive: MEDAL[a.medal],
      emissiveIntensity: 0.08,
      metalness: 0.25,
      roughness: 0.35,
      flatShading: true,
    });
    const disc = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 14), material);
    outer.add(new THREE.LineSegments(new THREE.EdgesGeometry(outer.geometry, 25), edgeMat));
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 14), material);
    outer.rotation.z = inner.rotation.z = Math.PI / 2;
    disc.add(outer, inner);
    disc.position.y = -0.6;
    pivot.add(disc);
    awards.add(pivot);
    medals.push({ pivot, disc, material });
  });
  awards.position.set(-4.95, 3.65, 4.0);
  root.add(awards);
  hotspots.push(
    hotspot('awards', 'Awards', awards, new THREE.Vector3(-4.6, 5.0, 4.0), {
      position: [1.0, 3.8, 4.5],
      target: [-4.9, 3.5, 4.0],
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
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xfff3c4, emissiveIntensity: 1 });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
  bulbMesh.position.y = 3.38;
  lamp.add(bulbMesh);
  const lampLight = new THREE.PointLight(0xfff3c4, 6, 6, 1.5);
  lampLight.position.y = 3.4;
  lamp.add(lampLight);
  lamp.position.set(4.3, 0, -4.3);
  root.add(lamp);
  const lampHotspot = hotspot('lights', 'Lights off', lamp, new THREE.Vector3(4.3, 4.45, -4.3), {
    position: [0, 0, 0],
    target: [0, 0, 0],
  });
  hotspots.push(lampHotspot);

  for (const h of hotspots) root.add(h.marker);

  return {
    root,
    hotspots,
    screen: screenMat,
    plant: leaves,
    bike: { group: bike, body, headlight },
    lamp: { light: lampLight, bulb: bulbMat, hotspot: lampHotspot },
    medals,
  };
}
