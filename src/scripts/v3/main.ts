import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { buildRoom, C, type Hotspot, type RoomData, type SectionKey } from './room';

interface Options {
  projectImages: string[];
  photo: string;
  data: RoomData;
}

const HOME = {
  position: new THREE.Vector3(14.5, 11.5, 14.5),
  target: new THREE.Vector3(-0.4, 1.3, -0.6),
};

export function initRoom(opts: Options) {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const ui = {
    loader: document.getElementById('loader'),
    loaderBar: document.getElementById('loader-bar'),
    loaderPct: document.getElementById('loader-pct'),
    tooltip: document.getElementById('tooltip'),
    panel: document.getElementById('panel'),
    panelClose: document.getElementById('panel-close'),
    home: document.getElementById('home-btn'),
    hint: document.getElementById('hint'),
    lights: document.getElementById('lights-btn'),
  };
  if (!canvas) return;

  if (!webglAvailable()) {
    document.documentElement.classList.add('no-webgl');
    ui.loader?.remove();
    return;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(max-width: 760px)').matches;

  /* ---------- Renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.acid);

  const camera = new THREE.PerspectiveCamera(isMobile ? 42 : 32, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.copy(HOME.position).multiplyScalar(isMobile ? 1.45 : 1);
  const homePosition = camera.position.clone();

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = isMobile ? 34 : 26;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.38;
  // Keep the camera on the open side of the room so the walls never block the view.
  controls.minAzimuthAngle = 0.02;
  controls.maxAzimuthAngle = 1.55;
  controls.update();
  // Dev-only handle for debugging in the browser console; stripped from production builds.
  if (import.meta.env.DEV) (window as unknown as { __v3: unknown }).__v3 = { camera, controls, gsap };

  /* ---------- Lights ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a30, 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(7, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 3;
  scene.add(sun);

  /* ---------- Loading ---------- */
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => {
    const p = loaded / total;
    if (ui.loaderBar) ui.loaderBar.style.transform = `scaleX(${p})`;
    if (ui.loaderPct) ui.loaderPct.textContent = String(Math.round(p * 100)).padStart(3, '0');
  };
  const loader = new THREE.TextureLoader(manager);
  const load = (url: string) => {
    const t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const projectTextures = opts.projectImages.map(load);
  const photoTexture = load(opts.photo);

  let room: ReturnType<typeof buildRoom>;
  const fontsReady = document.fonts?.load ? Promise.all([
    document.fonts.load('150px Anton'),
    document.fonts.load('24px "JetBrains Mono"'),
  ]).catch(() => undefined) : Promise.resolve();

  const texturesReady = new Promise<void>((resolve) => {
    manager.onLoad = () => resolve();
    manager.onError = () => resolve();
  });

  Promise.all([texturesReady, fontsReady]).then(() => {
    room = buildRoom({ photo: photoTexture, firstProject: projectTextures[0] }, opts.data);
    scene.add(room.root);
    setupInteraction(room.hotspots);
    intro();
    render();
  });

  /* ---------- Intro ---------- */
  function intro() {
    const tl = gsap.timeline();
    if (ui.loader) {
      tl.to(ui.loader, {
        clipPath: 'inset(0 0 100% 0)',
        duration: reduced ? 0 : 0.9,
        ease: 'expo.inOut',
        onComplete: () => ui.loader?.remove(),
      });
    }
    if (!reduced) {
      room.root.position.y = -14;
      room.root.rotation.y = -0.6;
      tl.to(room.root.position, { y: 0, duration: 1.6, ease: 'expo.out' }, 0.3)
        .to(room.root.rotation, { y: 0, duration: 1.8, ease: 'expo.out' }, 0.3)
        .from(room.hotspots.map((h) => h.marker.scale), { x: 0, y: 0, z: 0, duration: 0.6, stagger: 0.08, ease: 'back.out(3)' }, 1.3);
    }
    tl.from('.v3-ui > *', { y: 30, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: 'expo.out', clearProps: 'opacity,visibility,transform' }, reduced ? 0 : 0.9);
  }

  /* ---------- Hover + click ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered: Hotspot | null = null;
  let active: SectionKey | null = null;
  let downAt = { x: 0, y: 0 };

  function setupInteraction(hotspots: Hotspot[]) {
    const targets: THREE.Object3D[] = [];
    for (const h of hotspots) targets.push(h.group, h.marker);

    const pick = (e: PointerEvent): Hotspot | null => {
      const r = canvas!.getBoundingClientRect();
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(targets, true)[0];
      if (!hit) return null;
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.key) o = o.parent;
      if (!o) return null;
      return hotspots.find((h) => h.group === o || h.marker === o) ?? null;
    };

    canvas!.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const h = pick(e);
      if (h !== hovered) {
        if (hovered) highlight(hovered, false);
        hovered = h;
        if (h) highlight(h, true);
        canvas!.style.cursor = h ? 'pointer' : 'grab';
      }
      if (ui.tooltip) {
        ui.tooltip.textContent = h ? `${h.label} ↗` : '';
        ui.tooltip.classList.toggle('on', !!h);
        ui.tooltip.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 18}px)`;
      }
    });
    canvas!.addEventListener('pointerleave', () => {
      if (hovered) highlight(hovered, false);
      hovered = null;
      ui.tooltip?.classList.remove('on');
    });
    canvas!.addEventListener('pointerdown', (e) => {
      downAt = { x: e.clientX, y: e.clientY };
    });
    canvas!.addEventListener('pointerup', (e) => {
      // Ignore drags: only a tap or click opens something.
      if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
      const h = pick(e);
      if (!h) return;
      if (h.key === 'lights') toggleLights();
      else open(h.key, h);
    });
    ui.lights?.addEventListener('click', toggleLights);

    document.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.open as SectionKey;
        open(key, hotspots.find((h) => h.key === key));
      });
    });
    ui.panelClose?.addEventListener('click', close);
    ui.home?.addEventListener('click', close);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && active) close();
    });
  }

  function highlight(h: Hotspot, on: boolean) {
    // All of a hotspot's outlines share one material, so this recolours just that object.
    (h.edges[0]?.material as THREE.LineBasicMaterial | undefined)?.color.set(on ? 0x2f5bff : C.ink);
    const baseY = h.group.userData.baseY ?? 0;
    gsap.to(h.group.position, { y: baseY + (on ? 0.12 : 0), duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
  }

  /* ---------- Opening a section ---------- */
  let screenTimer = 0;

  function open(key: SectionKey, h?: Hotspot) {
    active = key;
    document.querySelectorAll<HTMLElement>('[data-section]').forEach((s) => (s.hidden = s.dataset.section !== key));
    document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.classList.toggle('active', b.dataset.open === key));
    ui.panel?.classList.add('open');
    ui.panel?.setAttribute('aria-hidden', 'false');
    ui.hint?.classList.add('hide');
    ui.panel?.querySelector<HTMLElement>('.panel-body')?.scrollTo(0, 0);
    ui.panelClose?.focus({ preventScroll: true });
    if (h) fly(h.focus.position, h.focus.target, isMobile ? 1.35 : 1);
    shiftView(true);
    if (key === 'work') cycleScreen(true);
    if (key === 'awards') flipMedals();
    if (h && room && h.group === room.bike.group) rev();
  }

  /* ---------- Lamp: lights on / off ---------- */
  let lightsOn = true;
  const DAY_BG = new THREE.Color(C.acid);
  const NIGHT_BG = new THREE.Color(0x121318);
  function toggleLights() {
    if (!room) return;
    lightsOn = !lightsOn;
    const d = reduced ? 0 : 0.8;
    const bg = lightsOn ? DAY_BG : NIGHT_BG;
    gsap.to(scene.background as THREE.Color, { r: bg.r, g: bg.g, b: bg.b, duration: d, ease: 'power2.inOut' });
    gsap.to(hemi, { intensity: lightsOn ? 1.6 : 0.12, duration: d });
    gsap.to(sun, { intensity: lightsOn ? 2.4 : 0.15, duration: d });
    // A quick flicker as the lamp switches, then settle.
    const lamp = room.lamp;
    gsap.timeline()
      .to(lamp.light, { intensity: lightsOn ? 2 : 0, duration: reduced ? 0 : 0.06 })
      .to(lamp.light, { intensity: lightsOn ? 0.5 : 3, duration: reduced ? 0 : 0.06 })
      .to(lamp.light, { intensity: lightsOn ? 6 : 0, duration: reduced ? 0 : 0.2 });
    gsap.to(lamp.bulb, { emissiveIntensity: lightsOn ? 1 : 0, duration: d / 2 });
    // In the dark, the headlights come on and the medals catch the light.
    gsap.to(room.bike.headlight, { emissiveIntensity: lightsOn ? 0.2 : 1.6, duration: d });
    room.medals.forEach((m) => gsap.to(m.material, { emissiveIntensity: lightsOn ? 0.08 : 0.55, duration: d }));
    lamp.hotspot.label = lightsOn ? 'Lights off' : 'Lights on';
    if (ui.tooltip?.classList.contains('on') && hovered === lamp.hotspot) ui.tooltip.textContent = `${lamp.hotspot.label} ↗`;
    ui.lights?.setAttribute('aria-pressed', String(!lightsOn));
    ui.lights?.setAttribute('aria-label', lightsOn ? 'Turn the lights off' : 'Turn the lights on');
    document.documentElement.classList.toggle('lights-off', !lightsOn);
  }

  /* ---------- Bike: a short rev when opened ---------- */
  function rev() {
    if (!room || reduced) return;
    const { body, headlight } = room.bike;
    const base = headlight.emissiveIntensity;
    gsap.timeline({ delay: 0.9 })
      .to(headlight, { emissiveIntensity: 2.5, duration: 0.08, yoyo: true, repeat: 3 })
      .set(headlight, { emissiveIntensity: base })
      .fromTo(body.position, { y: 0 }, { y: 0.025, duration: 0.04, yoyo: true, repeat: 15, ease: 'none' }, 0)
      .to(body.rotation, { z: 0.05, duration: 0.35, yoyo: true, repeat: 1, ease: 'power2.out' }, 0.1)
      .set(body.position, { y: 0 });
  }

  /* ---------- Medals: flip when the Awards section opens ---------- */
  function flipMedals() {
    if (!room || reduced) return;
    room.medals.forEach((m, i) => {
      gsap.fromTo(m.disc.rotation, { y: 0 }, { y: Math.PI * 2, duration: 1.4, delay: 0.9 + i * 0.12, ease: 'power3.inOut' });
      gsap.fromTo(m.pivot.rotation, { x: 0.35 }, { x: 0, duration: 2.2, delay: 0.9 + i * 0.12, ease: 'elastic.out(1, 0.3)' });
    });
  }

  function close() {
    active = null;
    ui.panel?.classList.remove('open');
    ui.panel?.setAttribute('aria-hidden', 'true');
    document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.classList.remove('active'));
    fly(homePosition, HOME.target, 1);
    shiftView(false);
  }

  /*
   * The panel covers the right side (desktop) or the bottom (phones). Shifting the camera's view
   * window keeps the focused object centred in the space that's still visible.
   */
  const view = { x: 0, y: 0 };
  function applyView() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (view.x === 0 && view.y === 0) camera.clearViewOffset();
    else camera.setViewOffset(w, h, view.x, view.y, w, h);
  }
  function shiftView(on: boolean) {
    const panel = ui.panel;
    const x = on && !isMobile && panel ? panel.offsetWidth / 2 : 0;
    const y = on && isMobile && panel ? panel.offsetHeight / 2 : 0;
    gsap.to(view, { x, y, duration: reduced ? 0 : 1.2, ease: 'expo.inOut', overwrite: true, onUpdate: applyView });
  }

  function fly(position: THREE.Vector3, target: THREE.Vector3, distanceScale: number) {
    const pos = target.clone().add(position.clone().sub(target).multiplyScalar(distanceScale));
    controls.enabled = false;
    const d = reduced ? 0 : 1.4;
    gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: d, ease: 'expo.inOut', overwrite: true });
    gsap.to(controls.target, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration: d,
      ease: 'expo.inOut',
      overwrite: true,
      onUpdate: () => controls.update(),
      onComplete: () => {
        controls.enabled = true;
      },
    });
  }

  /* ---------- Monitor slideshow of project screenshots ---------- */
  let screenIndex = 0;
  function cycleScreen(restart = false) {
    if (!room) return;
    window.clearInterval(screenTimer);
    if (restart) screenIndex = 0;
    const show = () => {
      const t = projectTextures[screenIndex % projectTextures.length];
      room.screen.map = t;
      room.screen.emissiveMap = t;
      room.screen.needsUpdate = true;
      screenIndex++;
    };
    show();
    screenTimer = window.setInterval(show, 2600);
  }
  setTimeout(() => cycleScreen(), 2500);

  /* ---------- Render loop ---------- */
  const clock = new THREE.Clock();
  let running = true;
  function render() {
    if (!running) return;
    const t = clock.getElapsedTime();
    if (room && !reduced) {
      room.hotspots.forEach((h, i) => {
        h.marker.rotation.y = t * 1.2 + i;
        h.marker.userData.baseY ??= h.marker.position.y;
        h.marker.position.y = h.marker.userData.baseY + Math.sin(t * 2 + i) * 0.12;
        h.marker.visible = !active;
      });
      room.medals.forEach((m, i) => {
        if (!gsap.isTweening(m.pivot.rotation)) m.pivot.rotation.x = Math.sin(t * 1.3 + i) * 0.04;
      });
      room.plant.rotation.z = Math.sin(t * 0.8) * 0.03;
    } else if (room) {
      room.hotspots.forEach((h) => (h.marker.visible = !active));
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(render);
  }

  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running && room) render();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyView();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
