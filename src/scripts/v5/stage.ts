import * as THREE from 'three';
import * as S from './shapes';

export type ShapeKey = 'sphere' | 'portrait' | 'rings' | 'tunnel' | 'circuit' | 'orbit' | 'medal' | 'portal';
export type ProjectDef = { name: string; img: string; url: string };

type Options = {
  projects: ProjectDef[];
  photo: string;
  onProgress: (p: number) => void;
};

const VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aSeed;
  uniform float uTime, uSize, uPixel, uCharge, uKick, uBreath, uFlash, uDetail;
  uniform vec3 uMouse;
  uniform float uMouseOn;
  varying vec3 vColor;
  void main() {
    vec3 p = position;
    float n = sin(p.x * 1.7 + uTime * 0.9 + aSeed * 6.28) * sin(p.y * 1.3 + uTime * 0.7) * sin(p.z * 1.5 + uTime * 0.8);
    p += normalize(p + 0.0001) * n * 0.07 * uBreath * (1.0 - uDetail * 0.85);
    p += normalize(p + 0.0001) * uCharge * (0.15 + 0.35 * aSeed) * (0.7 + 0.3 * sin(uTime * 40.0 + aSeed * 30.0));
    p += normalize(p + 0.0001) * uKick * (0.5 + aSeed * 2.5);
    vec4 world = modelMatrix * vec4(p, 1.0);
    vec2 d = world.xy - uMouse.xy;
    float dist = length(d);
    float f = smoothstep(1.7, 0.0, dist) * uMouseOn;
    world.xy += normalize(d + 0.0001) * f * 0.85;
    world.z += f * 0.5;
    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixel * mix(0.55 + aSeed * 0.9, 0.78 + aSeed * 0.2, uDetail) * (1.0 - uDetail * 0.1) / max(0.6, -mv.z);
    vColor = mix(color, vec3(1.0), uFlash) * (1.0 + f * 0.8 + uCharge * 0.6);
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vColor * a, a);
  }
`;
const PANEL_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uHover, uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(uv.x * 6.0 + uTime * 3.0) * 0.06 * uHover;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const PANEL_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uOpacity, uHover, uTime, uFocus;
  uniform vec2 uCover;
  varying vec2 vUv;
  void main() {
    vec2 uv = (vUv - 0.5) * uCover + 0.5;
    float wave = sin(uv.y * 28.0 + uTime * 7.0) * 0.004 * uHover;
    vec2 off = vec2(0.014 * uHover + wave, 0.0);
    vec3 c = vec3(texture2D(uTex, uv + off).r, texture2D(uTex, uv).g, texture2D(uTex, uv - off).b);
    c *= 0.93 + 0.07 * sin(vUv.y * 700.0 + uTime * 2.0);
    float dim = mix(0.45, 1.0, max(uFocus, uHover));
    c = mix(c * vec3(0.75, 0.7, 1.1), c, max(uFocus, uHover)) * dim;
    float bx = min(vUv.x, 1.0 - vUv.x);
    float by = min(vUv.y, 1.0 - vUv.y);
    float edge = 1.0 - smoothstep(0.0, 0.008, min(bx, by * 1.6));
    c = mix(c, vec3(0.91, 1.0, 0.3), edge * (0.55 + 0.45 * uHover));
    gl_FragColor = vec4(c, uOpacity);
  }
`;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

export function createStage(canvas: HTMLCanvasElement, opts: Options) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = () => window.innerWidth < 760;
  const N = window.innerWidth < 760 ? 9000 : 22000;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x05060a, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x05060a, 14, 46);
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0, 10);

  /* ---------- Layout and shapes ---------- */
  let layout: S.Layout = calcLayout();
  function calcLayout(): S.Layout {
    const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    return { mobile: isMobile(), viewW: viewH * camera.aspect, viewH };
  }

  let photoData: ImageData | null = null;
  const shapes = {} as Record<ShapeKey | 'arc', S.Shape>;
  const tunnelBase = S.tunnelBase(N);
  const portalBase = S.portalBase(N);
  shapes.tunnel = { pos: new Float32Array(N * 3), col: new Float32Array(N * 3) };
  shapes.portal = { pos: new Float32Array(N * 3), col: new Float32Array(N * 3) };
  function buildShapes() {
    shapes.sphere = S.sphere(N, layout);
    shapes.portrait = S.portrait(N, layout, photoData, shapes.sphere);
    shapes.rings = S.rings(N, layout);
    shapes.circuit = S.circuit(N, layout);
    shapes.orbit = S.orbit(N, layout);
    shapes.arc = S.arc(N, layout);
    shapes.medal = S.medal(N, layout);
  }
  buildShapes();

  /* ---------- The swarm ---------- */
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  const delay = new Float32Array(N);
  const rand = S.rng(5);
  for (let i = 0; i < N; i++) {
    seed[i] = rand();
    delay[i] = rand();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    uTime: { value: 0 },
    uDetail: { value: 0 },
    uSize: { value: isMobile() ? 34 : 28 },
    uPixel: { value: renderer.getPixelRatio() },
    uCharge: { value: 0 },
    uKick: { value: 0 },
    uBreath: { value: reduced ? 0 : 1 },
    uFlash: { value: 0 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uMouseOn: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  /* ---------- Warp tunnel panels ---------- */
  const PANEL_GAP = 7;
  const panels: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  const tunnelGroup = new THREE.Group();
  scene.add(tunnelGroup);
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  let loaded = 0;
  const total = opts.projects.length + 1;
  const bump = () => opts.onProgress(++loaded / total);

  function panelSize() {
    return isMobile() ? { w: 2.6, h: 1.62, x: 0.35, cx: 0, cy: 0.4 } : { w: 3.9, h: 2.44, x: 1.35, cx: 1.25, cy: 0.35 };
  }
  opts.projects.forEach((p, i) => {
    const { w, h } = panelSize();
    const m = new THREE.ShaderMaterial({
      vertexShader: PANEL_VERT,
      fragmentShader: PANEL_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTex: { value: null },
        uOpacity: { value: 0 },
        uHover: { value: 0 },
        uFocus: { value: 0 },
        uTime: { value: 0 },
        uCover: { value: new THREE.Vector2(1, 1) },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 1), m);
    mesh.scale.set(w, h, 1);
    mesh.userData.index = i;
    panels.push(mesh);
    tunnelGroup.add(mesh);
    loader.load(
      p.img,
      (tex) => {
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        const img = tex.image as { width: number; height: number };
        m.uniforms.uTex.value = tex;
        const ia = img.width / img.height;
        const pa = w / h;
        m.uniforms.uCover.value.set(ia > pa ? pa / ia : 1, ia > pa ? 1 : ia / pa);
        bump();
      },
      undefined,
      bump
    );
  });
  function placePanels() {
    const { w, h, x, cx, cy } = panelSize();
    panels.forEach((m, i) => {
      const side = i % 2 ? 1 : -1;
      m.scale.set(w, h, 1);
      m.position.set(cx + side * x, cy + ((i % 3) - 1) * 0.3, -i * PANEL_GAP);
      m.rotation.set(0, -side * (isMobile() ? 0.12 : 0.32), 0);
    });
  }
  placePanels();

  // The photo for the portrait, sampled through a canvas.
  const photo = new Image();
  photo.decoding = 'async';
  photo.onload = () => {
    const W = 220;
    // Head and shoulders: the photo is 400×600 with the face near the top left of centre.
    const crop = { x: photo.width * 0.08, y: photo.height * 0.1, w: photo.width * 0.62, h: photo.height * 0.46 };
    const H = Math.round((W * crop.h) / crop.w);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(photo, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H);
      photoData = ctx.getImageData(0, 0, W, H);
      shapes.portrait = S.portrait(N, layout, photoData, shapes.sphere);
    }
    bump();
  };
  photo.onerror = bump;
  photo.src = opts.photo;

  /* ---------- Morph state ---------- */
  let from: ShapeKey = 'sphere';
  let to: ShapeKey = 'sphere';
  let mixT = 0;
  let workProgress = 0;
  let intro = reduced ? 1 : 0;
  const target = new Float32Array(N * 3);
  const targetCol = new Float32Array(N * 3);

  function weightOf(k: ShapeKey) {
    return (from === k ? 1 - mixT : 0) + (to === k ? mixT : 0);
  }

  function computeTargets(time: number) {
    const travel = workProgress * PANEL_GAP * (panels.length - 1) + time * 1.2;
    if (from === 'tunnel' || to === 'tunnel') S.tunnel(shapes.tunnel, tunnelBase, travel, time);
    if (from === 'portal' || to === 'portal') S.portal(shapes.portal, portalBase, time, layout);
    // The leap: orbit and medal meet halfway along the jump arc.
    const viaArc = (from === 'orbit' && to === 'medal') || (from === 'medal' && to === 'orbit');
    let A = shapes[from];
    let B = shapes[to];
    let t = mixT;
    if (viaArc) {
      const forward = from === 'orbit';
      const tt = forward ? t : 1 - t;
      if (tt < 0.5) {
        A = shapes.orbit;
        B = shapes.arc;
        t = tt * 2;
      } else {
        A = shapes.arc;
        B = shapes.medal;
        t = tt * 2 - 1;
      }
    }
    const a = A.pos;
    const b = B.pos;
    const ca = A.col;
    const cb = B.col;
    for (let i = 0; i < N; i++) {
      // Each particle starts its trip a little later than the last, so shapes flow, not snap.
      let k = (t * 1.6 - delay[i] * 0.6);
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      k = k * k * (3 - 2 * k);
      // Intro: everything bursts out of the centre, overshoots, then settles.
      let s = 1;
      if (intro < 1) {
        let q = (intro * 1.4 - delay[i] * 0.4);
        q = q < 0 ? 0 : q > 1 ? 1 : q;
        s = q < 0.45 ? (q / 0.45) * 2.3 : 2.3 - 1.3 * (1 - Math.pow(1 - (q - 0.45) / 0.55, 3));
      }
      const p = i * 3;
      target[p] = (a[p] + (b[p] - a[p]) * k) * s;
      target[p + 1] = (a[p + 1] + (b[p + 1] - a[p + 1]) * k) * s;
      target[p + 2] = (a[p + 2] + (b[p + 2] - a[p + 2]) * k) * s;
      targetCol[p] = ca[p] + (cb[p] - ca[p]) * k;
      targetCol[p + 1] = ca[p + 1] + (cb[p + 1] - ca[p + 1]) * k;
      targetCol[p + 2] = ca[p + 2] + (cb[p + 2] - ca[p + 2]) * k;
    }
  }

  /* ---------- Pointer ---------- */
  const ndc = new THREE.Vector2(9, 9);
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  let pointerActive = false;
  let hovered = -1;
  let hoverCb: (i: number) => void = () => {};
  function pointer(x: number, y: number, active = true) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    pointerActive = active;
  }

  /* ---------- Loop ---------- */
  const clock = new THREE.Clock();
  let charge = 0;
  let charging = false;
  let kick = 0;
  let flash = 0;
  let focused = 0;
  let running = true;
  const camGoal = new THREE.Vector3();

  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    const time = clock.elapsedTime;
    uniforms.uTime.value = time;

    computeTargets(time);
    const follow = 1 - Math.exp(-dt * (intro < 1 ? 9 : 5.5));
    for (let i = 0; i < N * 3; i++) {
      pos[i] += (target[i] - pos[i]) * follow;
      col[i] += (targetCol[i] - col[i]) * follow;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;

    // Charge, release kick and flash
    charge += ((charging ? 1 : 0) - charge) * Math.min(1, dt * (charging ? 1.2 : 6));
    uniforms.uCharge.value = charge;
    kick *= Math.exp(-dt * 3.2);
    uniforms.uKick.value = kick;
    flash *= Math.exp(-dt * 4);
    uniforms.uFlash.value = flash;

    // Pointer: repel field on the z=0 plane, gentle camera parallax.
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(plane, hit)) uniforms.uMouse.value.copy(hit);
    uniforms.uMouseOn.value += ((pointerActive && !reduced ? 1 : 0) - uniforms.uMouseOn.value) * Math.min(1, dt * 4);
    camGoal.set(reduced ? 0 : ndc.x * 0.35 * (pointerActive ? 1 : 0), reduced ? 0 : ndc.y * 0.2 * (pointerActive ? 1 : 0), 10);
    camera.position.lerp(camGoal, 1 - Math.exp(-dt * 2));
    camera.lookAt(0, 0, 0);

    // The portrait wants small, steady points so the face stays crisp.
    uniforms.uDetail.value = weightOf('portrait');

    // Tunnel panels
    const w = weightOf('tunnel');
    tunnelGroup.visible = w > 0.01;
    if (tunnelGroup.visible) {
      tunnelGroup.position.z = 2 + workProgress * PANEL_GAP * (panels.length - 1);
      let best = -1;
      let bestD = Infinity;
      panels.forEach((m, i) => {
        const z = m.position.z + tunnelGroup.position.z;
        const d = Math.abs(z - 2);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
        const near = 1 - THREE.MathUtils.smoothstep(z, 5.5, 8.5);
        const far = THREE.MathUtils.smoothstep(z, -34, -14);
        m.material.uniforms.uOpacity.value = near * far * w;
        m.material.uniforms.uTime.value = time;
        const isHover = i === hovered ? 1 : 0;
        m.material.uniforms.uHover.value += (isHover - m.material.uniforms.uHover.value) * Math.min(1, dt * 8);
        m.material.uniforms.uFocus.value += ((i === best ? 1 : 0) - m.material.uniforms.uFocus.value) * Math.min(1, dt * 5);
      });
      focused = best;
      // Hover test against visible panels only
      let h = -1;
      if (pointerActive && w > 0.6) {
        const hits = raycaster.intersectObjects(panels, false);
        const first = hits.find((x) => (x.object as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>).material.uniforms.uOpacity.value > 0.5);
        h = first ? (first.object.userData.index as number) : -1;
      }
      if (h !== hovered) {
        hovered = h;
        hoverCb(h);
      }
    } else if (hovered !== -1) {
      hovered = -1;
      hoverCb(-1);
    }

    renderer.render(scene, camera);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    layout = calcLayout();
    buildShapes();
    placePanels();
  }

  return {
    frame,
    resize,
    pointer,
    setMorph(a: ShapeKey, b: ShapeKey, t: number) {
      from = a;
      to = b;
      mixT = t;
    },
    setWork(p: number) {
      workProgress = p;
    },
    setIntro(v: number) {
      intro = v;
    },
    setCharging(on: boolean) {
      if (!on && charging && charge > 0.25) kick = Math.min(1.6, charge * 1.8);
      charging = on;
    },
    burst(strength = 1.2) {
      kick = strength;
      flash = 0.8;
    },
    setRunning(on: boolean) {
      running = on;
      if (on) clock.getDelta();
    },
    onHover(cb: (i: number) => void) {
      hoverCb = cb;
    },
    get hovered() {
      return hovered;
    },
    get focused() {
      return focused;
    },
    get charge() {
      return charge;
    },
  };
}

export type Stage = ReturnType<typeof createStage>;
