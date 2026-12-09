import * as THREE from 'three';
import { gsap } from 'gsap';
import { C } from '../three/kit';
import { buildBike } from '../three/bike';
import { buildWorld, type CheckpointDef } from './world';
import { createRideSound } from './sound';

/*
 * /v4: ride the bike around a looping mountain road. Each summit is a checkpoint for one
 * portfolio section. Next / Prev (buttons, arrow keys, scroll or swipe) ride to the next
 * summit; after the last one the road loops back to the first.
 */

interface Options {
  checkpoints: CheckpointDef[];
}

const UP = new THREE.Vector3(0, 1, 0);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function initRide({ checkpoints: defs }: Options) {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const $ = (id: string) => document.getElementById(id);
  const ui = {
    loader: $('loader'),
    loaderBar: $('loader-bar'),
    loaderPct: $('loader-pct'),
    start: $('start'),
    startBtn: $('start-btn'),
    panel: $('panel'),
    panelClose: $('panel-close'),
    speed: $('speed'),
    where: $('where'),
    nextLabel: $('next-label'),
    auto: $('auto-btn'),
    sound: $('sound-btn'),
    startSound: $('start-sound-btn'),
  };
  if (!canvas) return;

  if (!webglAvailable()) {
    document.documentElement.classList.add('no-webgl');
    ui.loader?.remove();
    return;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(max-width: 760px)').matches;
  const N = defs.length;

  /* ---------- Renderer, scene, camera, lights ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.acid);
  scene.fog = new THREE.Fog(C.acid, 170, 560);

  const camera = new THREE.PerspectiveCamera(isMobile ? 62 : 48, window.innerWidth / window.innerHeight, 0.5, 900);
  camera.position.set(0, 260, 320);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5a30, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  /* ---------- World + bike (built once fonts are ready, for the banner text) ---------- */
  let world: ReturnType<typeof buildWorld>;
  const bike = buildBike();
  const holder = new THREE.Group();
  holder.add(bike.group);
  scene.add(holder);

  const fontsReady = document.fonts?.load
    ? Promise.all([document.fonts.load('130px Anton'), document.fonts.load('30px "JetBrains Mono"')]).catch(() => undefined)
    : Promise.resolve();

  // A short fake progress while fonts load and the terrain is generated.
  const progress = { v: 0 };
  const progressTween = gsap.to(progress, {
    v: 0.85,
    duration: 1.2,
    ease: 'power1.out',
    onUpdate: () => setLoader(progress.v),
  });
  function setLoader(p: number) {
    if (ui.loaderBar) ui.loaderBar.style.transform = `scaleX(${p})`;
    if (ui.loaderPct) ui.loaderPct.textContent = String(Math.round(p * 100)).padStart(3, '0');
  }

  fontsReady.then(() => {
    // Let the loader paint before the (synchronous) terrain build.
    requestAnimationFrame(() => {
      world = buildWorld(defs);
      scene.add(world.root);
      progressTween.kill();
      setLoader(1);
      place(true);
      intro();
      render();
    });
  });

  /* ---------- Riding state ---------- */
  // ride.p is the position in checkpoint units: 0 = first summit, 1 = second… It grows past N
  // as the bike loops, and the curve parameter is mod(p, N) / N.
  const ride = { p: -0.5 };
  let dir = 1;
  let current = -1; // checkpoint the bike is parked at, or -1 while riding
  // Where the bike is heading. Scrolling nudges this; the bike eases towards it every frame.
  let target = ride.p;
  let started = false;
  let speed = 0; // world units per second
  let hero = 0; // 0 = chase camera, 1 = side view at a checkpoint
  const heroTween = { v: 0 };
  const lastPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();

  const tmpQ = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  const f = new THREE.Vector3();
  const s = new THREE.Vector3();
  const u = new THREE.Vector3();
  const p = new THREE.Vector3();

  function frameAt(pp: number, out: { p: THREE.Vector3; f: THREE.Vector3; s: THREE.Vector3; u: THREE.Vector3 }, sign = 1) {
    const t = mod(pp, N) / N;
    world.curve.getPoint(t, out.p);
    world.curve.getTangent(t, out.f).multiplyScalar(sign);
    out.s.crossVectors(out.f, UP).normalize();
    out.u.crossVectors(out.s, out.f).normalize();
  }

  /** Put the bike on the road at ride.p. `snap` skips smoothing (first frame). */
  function place(snap = false, dt = 0, realDt = dt) {
    frameAt(ride.p, { p, f, s, u }, dir);
    holder.position.copy(p).addScaledVector(UP, 0.06);
    basis.makeBasis(f, u, s);
    tmpQ.setFromRotationMatrix(basis);
    // Slerp so a change of direction becomes a smooth U-turn.
    if (snap) holder.quaternion.copy(tmpQ);
    else holder.quaternion.slerp(tmpQ, 1 - Math.exp(-dt * 7));

    // Speed, wheel spin and lean into bends.
    if (!snap && dt > 0) {
      const d = holder.position.distanceTo(lastPos);
      // Real elapsed time here, so a slow frame doesn't read as a burst of speed.
      speed = THREE.MathUtils.lerp(speed, d / Math.max(realDt, 1e-3), 1 - Math.exp(-dt * 6));
      for (const w of bike.wheels) w.rotation.z -= (d / 0.52) * 1;
      const t = mod(ride.p, N) / N;
      const t2 = mod(ride.p + 0.02 * dir, N) / N;
      const a = world.curve.getTangent(t).setY(0).normalize();
      const b = world.curve.getTangent(t2).setY(0).normalize();
      const turn = a.cross(b).y; // >0 turning left
      const lean = THREE.MathUtils.clamp(-turn * speed * 0.35 * dir, -0.45, 0.45);
      bike.group.rotation.x = THREE.MathUtils.lerp(bike.group.rotation.x, lean, 1 - Math.exp(-dt * 5));
    }
    lastPos.copy(holder.position);

    sun.position.copy(p).add(new THREE.Vector3(35, 60, 25));
    sun.target.position.copy(p);
  }

  /* ---------- Going somewhere ---------- */
  // Top speed in checkpoints per second, and how quickly the bike closes the gap to its target.
  const MAX_SPEED = 0.42;
  const EASE = 1.8;

  /*
   * Scrolling moves the bike only as far as you scroll, but every checkpoint is a stop:
   * the bike can't scroll past one. Once parked, leftover trackpad momentum is ignored for a
   * moment, then you scroll a little more (HOLD) in either direction to ride on.
   */
  const HOLD = 0.3; // extra scrolling needed to leave a checkpoint, in checkpoint units
  const MOMENTUM_LOCK = 900; // ms after arriving when scroll input is ignored
  let waiting = false;
  let holdAcc = 0;
  let lockUntil = 0;
  let holdReset = 0;

  /** Move the target by an amount (scrolling / dragging). */
  function nudge(amount: number) {
    if (!world || amount === 0) return;
    begin();
    window.clearTimeout(autoTimer);

    if (waiting) {
      if (performance.now() < lockUntil) return;
      if (Math.sign(amount) !== Math.sign(holdAcc)) holdAcc = 0;
      holdAcc += amount;
      setHold(Math.min(1, Math.abs(holdAcc) / HOLD));
      window.clearTimeout(holdReset);
      holdReset = window.setTimeout(() => {
        holdAcc = 0;
        setHold(0);
      }, 1200);
      if (Math.abs(holdAcc) < HOLD) return;
      // Ride on, starting just off the checkpoint in the scrolled direction.
      waiting = false;
      holdAcc = 0;
      setHold(0);
      target = Math.round(ride.p) + Math.sign(amount) * 0.06;
      return;
    }

    // Never scroll past the next checkpoint in the direction of travel.
    const next = amount > 0 ? Math.floor(ride.p + 1e-4) + 1 : Math.ceil(ride.p - 1e-4) - 1;
    target = amount > 0 ? Math.min(target + amount, next) : Math.max(target + amount, next);
  }

  /** Fill the "scroll to ride on" meter while you're leaving a checkpoint. */
  function setHold(v: number) {
    document.documentElement.style.setProperty('--hold', String(v));
  }

  /** Ride to the next (1) or previous (-1) checkpoint. */
  function go(step: number) {
    if (!world) return;
    const onCheckpoint = Math.abs(target - Math.round(target)) < 0.01;
    const to = onCheckpoint ? Math.round(target) + step : step > 0 ? Math.ceil(target) : Math.floor(target);
    rideTo(to);
  }

  /** Ride to checkpoint k by the shorter way round the loop. */
  function goToIndex(k: number) {
    if (!world) return;
    const here = Math.round(target * 1000) / 1000;
    const ahead = mod(k - here, N);
    const behind = mod(here - k, N);
    if (ahead === 0) {
      rideTo(here);
      return;
    }
    rideTo(ahead <= behind ? here + ahead : here - behind);
  }

  let autoTimer = 0;
  function rideTo(to: number) {
    begin();
    window.clearTimeout(autoTimer);
    waiting = false;
    setHold(0);
    target = to;
  }

  /** Called every frame: ease the bike towards the target, then park at a checkpoint or leave one. */
  let heading = -1;
  function step(dt: number) {
    const diff = target - ride.p;
    let v = reduced ? diff : diff * (1 - Math.exp(-dt * EASE));
    if (!reduced) v = THREE.MathUtils.clamp(v, -MAX_SPEED * dt, MAX_SPEED * dt);
    ride.p += v;
    if (Math.abs(target - ride.p) < 0.0005) ride.p = target;
    if (dt > 0 && Math.abs(v) / dt > 0.02) dir = Math.sign(v);

    const nearest = Math.round(ride.p);
    const off = Math.abs(ride.p - nearest);
    if (current < 0 && started && off < 0.004 && Math.abs(target - ride.p) < 0.004) arrive(mod(nearest, N));
    else if (current >= 0 && off > 0.03) depart();

    if (current < 0 && started) {
      const h = mod(dir > 0 ? Math.ceil(ride.p - 0.001) : Math.floor(ride.p + 0.001), N);
      if (h !== heading) {
        heading = h;
        setWhere(null, h);
      }
    }
  }

  function depart() {
    current = -1;
    waiting = false;
    heading = -1;
    closePanel();
    gsap.to(heroTween, { v: 0, duration: reduced ? 0 : 1, ease: 'power2.inOut', overwrite: true });
  }

  function arrive(k: number) {
    current = k;
    waiting = true;
    holdAcc = 0;
    setHold(0);
    lockUntil = performance.now() + MOMENTUM_LOCK;
    target = ride.p = Math.round(ride.p);
    const cp = world.checkpoints[k];
    openSection(cp.key);
    setWhere(k, null);
    gsap.to(heroTween, { v: 1, duration: reduced ? 0 : 1.8, ease: 'power2.inOut', overwrite: true });
    sound.chime();
    if (!reduced) {
      gsap.fromTo(cp.marker.scale, { x: 1.8, y: 1.8, z: 1.8 }, { x: 1, y: 1, z: 1, duration: 1, ease: 'elastic.out(1, 0.4)' });
    }
    if (autoRide) autoTimer = window.setTimeout(() => go(1), 7000);
  }

  /* ---------- Panel and HUD ---------- */
  function openSection(key: string) {
    document.querySelectorAll<HTMLElement>('[data-section]').forEach((el) => (el.hidden = el.dataset.section !== key));
    ui.panel?.querySelector<HTMLElement>('.panel-body')?.scrollTo(0, 0);
    ui.panel?.classList.add('open');
    ui.panel?.setAttribute('aria-hidden', 'false');
    shiftView(true);
  }
  function closePanel() {
    ui.panel?.classList.remove('open');
    ui.panel?.setAttribute('aria-hidden', 'true');
    shiftView(false);
  }

  function setWhere(at: number | null, heading: number | null) {
    document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => {
      const i = Number(b.dataset.go);
      b.classList.toggle('active', i === at);
      b.classList.toggle('heading', i === heading);
      b.setAttribute('aria-current', i === at ? 'step' : 'false');
    });
    if (ui.where) {
      ui.where.textContent =
        at !== null
          ? `Checkpoint ${String(at + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')} · ${defs[at].label} · scroll on to ride`
          : `Riding to ${defs[heading ?? 0].label}… · scroll to keep going`;
    }
    const next = at !== null ? (at + 1) % N : null;
    const label = next === null ? 'Next' : next === 0 ? `Loop back to ${defs[0].label} ↺` : `Next: ${defs[next].label}`;
    document.querySelectorAll<HTMLElement>('[data-next-label]').forEach((el) => (el.textContent = label));
  }

  // Desktop: the panel covers the right side, so shift the view to keep the bike centred
  // in what's left. Phones: the panel is a bottom sheet, so shift upwards.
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
    gsap.to(view, { x, y, duration: reduced ? 0 : 1, ease: 'expo.inOut', overwrite: true, onUpdate: applyView });
  }

  /* ---------- Intro: overview of the whole loop, then down to the bike ---------- */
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
    camera.position.set(0, 125, 140);
    camLook.set(0, 0, 0);
    tl.from('.v4-ui > *', { y: 30, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: 'expo.out', clearProps: 'opacity,visibility,transform' }, reduced ? 0 : 0.6);
  }

  /** Leave the start screen (any first ride does this). */
  function begin() {
    if (started) return;
    started = true;
    ui.start?.classList.add('gone');
  }
  function start() {
    if (started) return;
    goToIndex(0);
  }

  /* ---------- Sound ---------- */
  // Off until asked for. The choice is remembered, but browsers only let audio start after a
  // click or key press, so a remembered "on" waits for the first one.
  const sound = createRideSound();
  const SOUND_KEY = 'ride-sound';
  function showSound(on: boolean) {
    ui.sound?.setAttribute('aria-pressed', String(on));
    const icon = ui.sound?.querySelector('.sound-icon');
    const label = ui.sound?.querySelector('.sound-label');
    if (icon) icon.textContent = on ? '🔊' : '🔇';
    if (label) label.textContent = on ? 'Sound on' : 'Sound off';
  }
  async function setSound(on: boolean) {
    const ok = await sound.setEnabled(on);
    showSound(ok);
    try {
      localStorage.setItem(SOUND_KEY, ok ? '1' : '0');
    } catch {}
    return ok;
  }
  let wantSound = false;
  try {
    wantSound = localStorage.getItem(SOUND_KEY) === '1';
  } catch {}
  showSound(false);
  if (wantSound) {
    const unlock = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('#sound-btn, #start-sound-btn')) return;
      setSound(true);
      ['pointerdown', 'keydown'].forEach((t) => window.removeEventListener(t, unlock));
    };
    ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, unlock));
  }
  ui.sound?.addEventListener('click', () => setSound(!sound.enabled));
  ui.startSound?.addEventListener('click', async () => {
    if (await setSound(true)) sound.rev();
    window.setTimeout(start, reduced ? 0 : 600);
  });

  /* ---------- Input ---------- */
  ui.startBtn?.addEventListener('click', start);
  document.querySelectorAll<HTMLElement>('[data-step]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!started) return start();
      go(Number(b.dataset.step));
    })
  );
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) =>
    b.addEventListener('click', () => goToIndex(Number(b.dataset.go)))
  );
  ui.panelClose?.addEventListener('click', closePanel);

  let autoRide = false;
  ui.auto?.addEventListener('click', () => {
    autoRide = !autoRide;
    ui.auto?.setAttribute('aria-pressed', String(autoRide));
    if (autoRide) {
      if (!started) start();
      else if (current >= 0) go(1);
    } else window.clearTimeout(autoTimer);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      started ? go(1) : start();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (started) go(-1);
    } else if (e.key === 'Enter' && !started) start();
    else if (e.key === 'Escape') closePanel();
    else if (e.key === 'm' || e.key === 'M') setSound(!sound.enabled);
  });

  // Scroll over the scene (not over the panel, which scrolls its own content) moves the bike
  // by the amount scrolled. When you stop, it settles onto a checkpoint only if one is very close.
  const SCROLL_PER_CHECKPOINT = 1600; // pixels of scrolling to ride from one hill to the next
  let settleTimer = 0;
  let lastSign = 1;
  /** After scrolling stops, finish onto a checkpoint if it's just ahead in the direction you scrolled. */
  function settleSoon(sign: number) {
    if (sign) lastSign = sign;
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      const ahead = lastSign > 0 ? Math.ceil(target - 1e-6) : Math.floor(target + 1e-6);
      if (Math.abs(ahead - target) < 0.18) target = ahead;
    }, 450);
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      nudge(px / SCROLL_PER_CHECKPOINT);
      settleSoon(Math.sign(px));
    },
    { passive: false }
  );

  // Dragging on the scene works the same way: up or left rides forward.
  let touchLast: { x: number; y: number } | null = null;
  canvas.addEventListener('touchstart', (e) => (touchLast = { x: e.touches[0].clientX, y: e.touches[0].clientY }), { passive: true });
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (!touchLast) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      const dx = x - touchLast.x;
      const dy = y - touchLast.y;
      touchLast = { x, y };
      const amount = (Math.abs(dy) >= Math.abs(dx) ? -dy : -dx) / (SCROLL_PER_CHECKPOINT * 0.45);
      nudge(amount);
      settleSoon(Math.sign(amount));
    },
    { passive: true }
  );
  canvas.addEventListener('touchend', () => (touchLast = null));

  /* ---------- Render loop ---------- */
  const clock = new THREE.Clock();
  let running = true;
  const camTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const behind = { p: new THREE.Vector3(), f: new THREE.Vector3(), s: new THREE.Vector3(), u: new THREE.Vector3() };

  function render() {
    if (!running) return;
    const realDt = clock.getDelta();
    const dt = Math.min(realDt, 0.1);
    const time = clock.elapsedTime;
    if (world) step(dt);
    place(false, dt, realDt);
    hero = heroTween.v;

    if (!started) {
      // Slow orbit over the whole loop until the rider presses Start.
      const a = time * 0.05;
      camTarget.set(Math.sin(a) * 150, 125, Math.cos(a) * 140);
      lookTarget.set(0, 0, 0);
    } else {
      // Chase: a point on the road behind the bike, so the camera never sinks into a hill.
      const back = (12 / world.length) * N;
      frameAt(ride.p - back * dir, behind);
      const chase = behind.p.clone().addScaledVector(UP, 5.5);
      // Side view when parked: out to the right and ahead, clear of the arch posts.
      const side = p.clone().addScaledVector(s, 10).addScaledVector(UP, 4.5).addScaledVector(f, 8);
      camTarget.copy(chase).lerp(side, hero);
      lookTarget.copy(p).addScaledVector(UP, 1.3).addScaledVector(f, 5 * (1 - hero));
    }
    const k = 1 - Math.exp(-dt * (started ? 2.2 : 1.2));
    camera.position.lerp(camTarget, k);
    camLook.lerp(lookTarget, k);
    // Never dip into the terrain.
    if (world) {
      const ground = world.heightAt(camera.position.x, camera.position.z) + 2;
      if (camera.position.y < ground) camera.position.y = ground;
    }
    camera.lookAt(camLook);

    if (world && !reduced) {
      world.checkpoints.forEach((cp, i) => {
        cp.marker.rotation.y = time * 1.2 + i;
        cp.marker.position.y = cp.marker.userData.baseY + Math.sin(time * 2 + i) * 0.4;
      });
      world.clouds.rotation.y = time * 0.004;
    }
    const kmh = Math.min(299, Math.round(speed * 4));
    sound.update(kmh, realDt);
    if (ui.speed) ui.speed.textContent = String(kmh).padStart(3, '0');

    renderer.render(scene, camera);
    requestAnimationFrame(render);
  }

  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    sound.pause(document.hidden);
    if (running && world) {
      clock.getDelta();
      render();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyView();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  if (import.meta.env.DEV) (window as unknown as { __v4: unknown }).__v4 = { camera, ride, gsap, go, goToIndex, start, nudge, get target() { return target; } };
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
