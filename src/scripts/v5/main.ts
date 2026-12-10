import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import Lenis from 'lenis';
import { profile, projects, stats } from '../../data/site';
import { createStage, webglAvailable, type ShapeKey, type Stage } from './stage';
import { createSound } from './sound';

gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const pad = (n: number) => String(n).padStart(2, '0');
const GLYPHS = '01<>/\\{}[]#*+=_';

export function initV5() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const canvas = $<HTMLCanvasElement>('v5-canvas');
  const sound = createSound();
  const hasGL = !!canvas && webglAvailable();
  if (!hasGL) document.documentElement.classList.add('no-webgl');
  if (!touch) document.documentElement.classList.add('has-cursor');

  /* ---------- Smooth scroll ---------- */
  let lenis: Lenis | null = null;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1.15 });
    lenis.on('scroll', ScrollTrigger.update);
  }
  const scrollTo = (y: number, duration = 1.6) => {
    if (lenis) lenis.scrollTo(y, { duration, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else window.scrollTo({ top: y });
  };
  lenis?.stop();
  document.documentElement.style.overflow = 'hidden';

  /* ---------- Stage ---------- */
  let stage: Stage | null = null;
  let assetProgress = hasGL ? 0 : 1;
  if (hasGL && canvas) {
    stage = createStage(canvas, {
      projects: projects.map((p) => ({ name: p.name, img: p.img, url: p.url })),
      photo: '/img/shiva.webp',
      onProgress: (p) => (assetProgress = p),
    });
  }
  let fontsDone = 0;
  document.fonts?.ready.then(() => (fontsDone = 1));
  setTimeout(() => (fontsDone = 1), 2500);

  /* ---------- Sections and the morph ---------- */
  const secs = Array.from(document.querySelectorAll<HTMLElement>('.sec'));
  type Range = { el: HTMLElement; key: ShapeKey; name: string; top: number; h: number; a: number; b: number };
  let ranges: Range[] = [];
  const work = $('work');
  let workTop = 0;
  let workLen = 1;
  function measure() {
    const vh = window.innerHeight;
    ranges = secs.map((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = el.offsetHeight;
      let a = top - vh * 0.15;
      let b = top + h - vh * 0.85;
      if (b < a) a = b = (a + b) / 2;
      return { el, key: el.dataset.shape as ShapeKey, name: el.dataset.name ?? '', top, h, a, b };
    });
    if (work) {
      workTop = work.getBoundingClientRect().top + window.scrollY;
      workLen = Math.max(1, work.offsetHeight - vh);
    }
  }
  measure();

  const secNum = $('sec-num');
  const secName = $('sec-name');
  const rail = $('rail-fill');
  let lastSec = -1;
  function updateMorph() {
    const y = window.scrollY;
    let fromI = 0;
    let toI = 0;
    let t = 0;
    const last = ranges.length - 1;
    if (y >= ranges[last].b) fromI = toI = last;
    else {
      for (let i = 0; i <= last; i++) {
        const r = ranges[i];
        if (y < r.a) {
          // between the previous section's hold and this one's
          if (i === 0) break;
          const p = ranges[i - 1];
          fromI = i - 1;
          toI = i;
          t = (y - p.b) / Math.max(1, r.a - p.b);
          break;
        }
        if (y <= r.b) {
          fromI = toI = i;
          break;
        }
      }
    }
    t = Math.min(1, Math.max(0, t));
    stage?.setMorph(ranges[fromI].key, ranges[toI].key, t);
    stage?.setWork(Math.min(1, Math.max(0, (y - workTop) / workLen)));

    const cur = t > 0.5 ? toI : fromI;
    if (cur !== lastSec) {
      lastSec = cur;
      if (secNum) secNum.textContent = pad(cur);
      if (secName) gsap.to(secName, { duration: 0.6, scrambleText: { text: ranges[cur].name, chars: GLYPHS, speed: 0.8 } });
    }
    const docMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (rail) rail.style.height = `${(y / docMax) * 100}%`;
    sound.scroll(y / docMax);
  }

  /* ---------- Loop ---------- */
  gsap.ticker.lagSmoothing(500, 33);
  gsap.ticker.add((time) => {
    lenis?.raf(time * 1000);
    if (ranges.length) updateMorph();
    stage?.frame();
  });

  /* ---------- Loader ---------- */
  const bootLines: [string, string][] = [
    ['init shivam.os v5', ''],
    ['mount /experience', `${stats[0].value}${stats[0].suffix} yrs`],
    ['compile projects', `${stats[1].value}${stats[1].suffix}`],
    ['sync client-success', `${stats[2].value}${stats[2].suffix} clients`],
    ['resolve tickets', `${stats[3].value}${stats[3].suffix} ✓`],
    ['link seahawk-media.prod', 'ok'],
    ['render portrait.webp', 'ok'],
    ['warm particle core', hasGL ? (window.innerWidth < 760 ? '9k pts' : '22k pts') : 'skipped'],
    ['deploy --prod', '✓ live'],
  ];
  const lineList = $('boot-lines');
  const pctEl = $('boot-pct');
  const barEl = $('boot-bar');
  const loaderEl = $('loader');
  const shown = { p: 0 };
  let linesShown = 0;
  const started = performance.now();
  const MIN_BOOT = reduced ? 400 : 2600;

  function addLine(i: number) {
    if (!lineList) return;
    const [cmd, val] = bootLines[i];
    const li = document.createElement('li');
    li.innerHTML = `<span><span class="ok">❯</span> <span class="cmd"></span></span><span class="dim val"></span>`;
    lineList.appendChild(li);
    const cmdEl = li.querySelector('.cmd') as HTMLElement;
    const valEl = li.querySelector('.val') as HTMLElement;
    if (reduced) {
      cmdEl.textContent = cmd;
      valEl.textContent = val;
    } else {
      gsap.to(cmdEl, { duration: 0.35, scrambleText: { text: cmd, chars: 'lowerCase', speed: 1 } });
      gsap.to(valEl, { duration: 0.3, delay: 0.2, scrambleText: { text: val, chars: GLYPHS } });
    }
  }

  const bootTick = () => {
    const real = Math.min(1, assetProgress * 0.85 + fontsDone * 0.15);
    const timeCap = Math.min(1, (performance.now() - started) / MIN_BOOT);
    const goal = Math.min(real, timeCap);
    shown.p += (goal - shown.p) * 0.12;
    if (goal >= 1 && shown.p > 0.995) shown.p = 1;
    if (pctEl) pctEl.textContent = String(Math.round(shown.p * 100)).padStart(3, '0');
    if (barEl) barEl.style.width = `${shown.p * 100}%`;
    while (linesShown < bootLines.length && shown.p >= linesShown / (bootLines.length - 1) - 0.001) addLine(linesShown++);
    if (shown.p >= 1 && linesShown >= bootLines.length) {
      gsap.ticker.remove(bootTick);
      setTimeout(finishBoot, reduced ? 100 : 450);
    }
  };
  gsap.ticker.add(bootTick);
  // Never get stuck on a slow asset.
  setTimeout(() => {
    assetProgress = 1;
    fontsDone = 1;
  }, 9000);

  function finishBoot() {
    document.documentElement.style.overflow = '';
    window.scrollTo(0, 0);
    measure();
    if (reduced) {
      loaderEl?.classList.add('gone');
      stage?.setIntro(1);
      heroIn();
    } else {
      loaderEl?.classList.add('glitch');
      sound.whoosh();
      setTimeout(() => loaderEl?.classList.add('gone'), 720);
      const intro = { v: 0 };
      gsap.to(intro, { v: 1, duration: 2.6, ease: 'power2.out', delay: 0.2, onUpdate: () => stage?.setIntro(intro.v) });
      setTimeout(heroIn, 350);
    }
    lenis?.start();
    ScrollTrigger.refresh();
  }

  /* ---------- Hero ---------- */
  function heroIn() {
    document.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el, i) => {
      if (reduced) return;
      gsap.fromTo(
        el,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.2, delay: i * 0.25 }
      );
      gsap.to(el, { duration: 1.6, delay: i * 0.25, scrambleText: { text: el.dataset.scramble ?? '', chars: 'upperCase', revealDelay: 0.4, speed: 0.5 } });
    });
    if (!reduced) {
      gsap.from('.hero .kick, .hero-role, .hero-chips .chip, .hero-hint, .nav > *', {
        y: 20,
        autoAlpha: 0,
        duration: 0.9,
        stagger: 0.07,
        delay: 0.5,
        ease: 'expo.out',
        clearProps: 'opacity,visibility,transform',
      });
    }
    cycleRoles();
  }
  function cycleRoles() {
    const el = $('role');
    if (!el) return;
    const roles: string[] = JSON.parse(el.dataset.roles ?? '[]');
    let i = 0;
    setInterval(() => {
      i = (i + 1) % roles.length;
      if (reduced) el.textContent = roles[i];
      else gsap.to(el, { duration: 1, scrambleText: { text: roles[i], chars: GLYPHS, speed: 0.6 } });
    }, 2800);
  }
  const clock = $('clock');
  const tickClock = () => {
    if (clock) clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  };
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------- Reveals, numbers, career ---------- */
  if (!reduced) {
    document.querySelectorAll<HTMLElement>('.sec').forEach((sec) => {
      const items = sec.querySelectorAll('.reveal');
      if (!items.length) return;
      gsap.from(items, {
        y: 50,
        autoAlpha: 0,
        duration: 1.1,
        stagger: 0.1,
        ease: 'expo.out',
        scrollTrigger: { trigger: sec, start: 'top 65%' },
      });
    });
  }
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const o = { n: 0 };
    ScrollTrigger.create({
      trigger: '#numbers',
      start: 'top 40%',
      once: true,
      onEnter: () =>
        gsap.to(o, {
          n: end,
          duration: reduced ? 0 : 1.8,
          ease: 'power3.out',
          onUpdate: () => (el.textContent = String(Math.round(o.n))),
        }),
    });
  });
  const traceFill = $('trace-fill');
  if (traceFill) {
    gsap.to(traceFill, {
      scaleY: 1,
      ease: 'none',
      scrollTrigger: { trigger: '.circuit', start: 'top 70%', end: 'bottom 60%', scrub: reduced ? true : 0.6 },
    });
  }
  document.querySelectorAll<HTMLElement>('.node').forEach((node) =>
    ScrollTrigger.create({ trigger: node, start: 'top 68%', toggleClass: 'lit' })
  );

  /* ---------- Work ---------- */
  const wkName = $('wk-name');
  const wkMeta = $('wk-meta');
  const wkLink = $<HTMLAnchorElement>('wk-link');
  const wkI = $('wk-i');
  const indexBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-proj]'));
  let lastProj = -1;
  function showProject(i: number) {
    if (i === lastProj || i < 0) return;
    lastProj = i;
    const p = projects[i];
    if (wkName) gsap.to(wkName, { duration: reduced ? 0 : 0.7, scrambleText: { text: p.name, chars: 'upperCase', speed: 1 } });
    if (wkMeta) wkMeta.textContent = `${p.type} · ${p.tech}`;
    if (wkLink) wkLink.href = p.url;
    if (wkI) wkI.textContent = pad(i + 1);
    indexBtns.forEach((b, k) => b.classList.toggle('on', k === i));
  }
  showProject(0);
  gsap.ticker.add(() => {
    if (stage && stage.focused >= 0) showProject(stage.focused);
  });
  indexBtns.forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.proj);
      sound.click();
      scrollTo(workTop + (i / (projects.length - 1)) * workLen);
    })
  );

  /* ---------- Toolkit orbit ---------- */
  const chips = Array.from(document.querySelectorAll<HTMLElement>('#orbit-chips li'));
  let stackVisible = false;
  const stackSec = $('toolkit');
  if (stackSec) new IntersectionObserver(([e]) => (stackVisible = e.isIntersecting)).observe(stackSec);
  const mouse = { x: -999, y: -999 };
  const chipOff = chips.map(() => ({ x: 0, y: 0 }));
  gsap.ticker.add((time) => {
    if (!stackVisible) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rx = Math.min(vw * (vw < 760 ? 0.36 : 0.38), 560);
    const ry = Math.min(vh * 0.3, 250);
    chips.forEach((c, i) => {
      const a = (i / chips.length) * Math.PI * 2 + (reduced ? 0 : time * 0.12);
      let x = Math.cos(a) * rx;
      let y = Math.sin(a) * ry;
      const depth = (Math.sin(a) + 1) / 2;
      // scatter from the cursor, then drift back
      const sx = vw / 2 + x;
      const sy = vh / 2 + y;
      const dx = sx - mouse.x;
      const dy = sy - mouse.y;
      const d = Math.hypot(dx, dy);
      const o = chipOff[i];
      const push = d < 140 ? (140 - d) / 140 : 0;
      o.x += ((push ? (dx / d) * push * 90 : 0) - o.x) * 0.12;
      o.y += ((push ? (dy / d) * push * 90 : 0) - o.y) * 0.12;
      x += o.x;
      y += o.y;
      c.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.82 + depth * 0.3).toFixed(3)})`;
      c.style.opacity = String(0.45 + depth * 0.55);
      c.style.zIndex = String(Math.round(depth * 10));
    });
  });

  /* ---------- Cursor, magnetic buttons, charge ---------- */
  const cursor = $('cursor');
  const ring = cursor?.querySelector<HTMLElement>('.c-ring');
  const dot = cursor?.querySelector<HTMLElement>('.c-dot');
  const ringPos = { x: -100, y: -100 };
  const isInteractive = (t: EventTarget | null) =>
    t instanceof Element && !!t.closest('a, button, input, [data-proj], .palette, #orbit-chips li');

  window.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (e.pointerType === 'mouse' || downAt) stage?.pointer(e.clientX, e.clientY, true);
    if (dot) dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    cursor?.classList.toggle('hover', isInteractive(e.target) || (stage?.hovered ?? -1) >= 0);
    if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 12 && e.pointerType !== 'mouse') stopCharge(false);
  });
  document.addEventListener('pointerleave', () => stage?.pointer(-9999, -9999, false));
  gsap.ticker.add(() => {
    ringPos.x += (mouse.x - ringPos.x) * 0.18;
    ringPos.y += (mouse.y - ringPos.y) * 0.18;
    if (ring) ring.style.transform = `translate(${ringPos.x}px, ${ringPos.y}px) translate(-50%, -50%)`;
  });

  let downAt: { x: number; y: number } | null = null;
  window.addEventListener('pointerdown', (e) => {
    if (isInteractive(e.target) || paletteOpen) return;
    if ((stage?.hovered ?? -1) >= 0) return;
    downAt = { x: e.clientX, y: e.clientY };
    stage?.pointer(e.clientX, e.clientY, true);
    stage?.setCharging(true);
    cursor?.classList.add('charging');
  });
  function stopCharge(release = true) {
    if (!downAt) return;
    downAt = null;
    if (release && (stage?.charge ?? 0) > 0.25) sound.whoosh();
    stage?.setCharging(false);
    if (!release) stage?.setCharging(false);
    cursor?.classList.remove('charging');
  }
  window.addEventListener('pointerup', (e) => {
    stopCharge(true);
    if (e.pointerType !== 'mouse') stage?.pointer(-9999, -9999, false);
  });
  window.addEventListener('pointercancel', () => stopCharge(false));

  // Click a screen in the tunnel to open that project.
  window.addEventListener('click', (e) => {
    if (isInteractive(e.target)) return;
    const h = stage?.hovered ?? -1;
    if (h >= 0) {
      sound.click();
      window.open(projects[h].url, '_blank', 'noopener');
    }
  });
  stage?.onHover((i) => {
    if (i >= 0) {
      sound.hover();
      showProject(i);
    }
    cursor?.classList.toggle('hover', i >= 0);
  });

  if (!touch && !reduced) {
    document.querySelectorAll<HTMLElement>('.mag-btn, .nav-btn').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.4, ease: 'power3.out' });
      });
      b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' }));
      b.addEventListener('pointerenter', () => sound.hover());
    });
  }

  /* ---------- Sound ---------- */
  const sndBtn = $('snd-btn');
  const sndLabel = $('snd-label');
  async function toggleSound() {
    const on = await sound.toggle();
    sndBtn?.setAttribute('aria-pressed', String(on));
    if (sndLabel) sndLabel.textContent = on ? 'Sound on' : 'Sound off';
  }
  sndBtn?.addEventListener('click', toggleSound);

  /* ---------- Toast, copy, easter egg ---------- */
  const toastEl = $('toast');
  let toastTimer = 0;
  function toast(msg: string) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
  }
  const copyBtn = $('copy-email');
  const copyLabel = $('copy-label');
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(profile.email);
      toast('Email copied — talk soon ✦');
    } catch {
      toast(profile.email);
    }
    sound.click();
    stage?.burst(0.6);
    if (copyLabel) {
      copyLabel.textContent = 'Copied ✓';
      setTimeout(() => (copyLabel.textContent = profile.email), 1600);
    }
  }
  copyBtn?.addEventListener('click', copyEmail);

  function hire() {
    stage?.burst(1.8);
    sound.whoosh();
    toast('Hire mode unlocked ✦ opening your email…');
    setTimeout(() => (window.location.href = `mailto:${profile.email}?subject=${encodeURIComponent("Let's work together")}`), 1300);
  }

  /* ---------- Command palette ---------- */
  type Cmd = { label: string; hint: string; run: () => void };
  const goSec = (id: string) => () => {
    const r = ranges.find((x) => x.el.id === id);
    if (r) scrollTo(id === 'core' ? 0 : r.a + (r.b - r.a) * 0.02 + 2);
  };
  const cmds: Cmd[] = [
    ...secs.map((s) => ({ label: `Go to ${s.dataset.name}`, hint: 'section', run: goSec(s.id) })),
    ...projects.map((p) => ({ label: `Open ${p.name}`, hint: 'project ↗', run: () => window.open(p.url, '_blank', 'noopener') })),
    { label: 'View resume', hint: 'page', run: () => (window.location.href = '/resume') },
    { label: 'Download resume PDF', hint: 'file', run: () => (window.location.href = profile.resume) },
    { label: 'Copy email', hint: 'action', run: copyEmail },
    { label: 'Toggle sound', hint: 'action', run: toggleSound },
    { label: 'Hire Shivam', hint: 'action ✦', run: hire },
    { label: 'Open the 3D room', hint: 'version', run: () => (window.location.href = '/room') },
    { label: 'Ride the mountain road', hint: 'version', run: () => (window.location.href = '/v4') },
    { label: 'Open the classic site', hint: 'version', run: () => (window.location.href = '/v2') },
  ];
  const palette = $('palette');
  const palInput = $<HTMLInputElement>('pal-input');
  const palList = $('pal-list');
  let paletteOpen = false;
  let filtered = cmds;
  let sel = 0;
  let lastFocus: Element | null = null;
  const match = (q: string, s: string) => {
    let j = 0;
    const t = s.toLowerCase();
    for (const ch of q.toLowerCase()) {
      j = t.indexOf(ch, j);
      if (j < 0) return false;
      j++;
    }
    return true;
  };
  function renderPalette() {
    if (!palList) return;
    const q = palInput?.value.trim() ?? '';
    filtered = q ? cmds.filter((c) => match(q, c.label)) : cmds;
    sel = Math.min(sel, Math.max(0, filtered.length - 1));
    palList.innerHTML = '';
    filtered.forEach((c, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.id = `pal-${i}`;
      li.setAttribute('aria-selected', String(i === sel));
      li.innerHTML = `<b></b><span></span>`;
      (li.querySelector('b') as HTMLElement).textContent = c.label;
      (li.querySelector('span') as HTMLElement).textContent = c.hint;
      li.addEventListener('click', () => runCmd(i));
      li.addEventListener('pointermove', () => {
        if (sel !== i) {
          sel = i;
          renderPalette();
        }
      });
      palList.appendChild(li);
    });
    if (!filtered.length) palList.innerHTML = '<li aria-disabled="true"><b>No match</b><span>try "work"</span></li>';
    palInput?.setAttribute('aria-activedescendant', `pal-${sel}`);
    palList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() {
    if (!palette || paletteOpen) return;
    paletteOpen = true;
    lastFocus = document.activeElement;
    palette.hidden = false;
    if (palInput) palInput.value = '';
    sel = 0;
    renderPalette();
    palInput?.focus();
    lenis?.stop();
    sound.click();
    if (!reduced) gsap.from('.pal-box', { y: -16, autoAlpha: 0, duration: 0.35, ease: 'expo.out' });
  }
  function closePalette() {
    if (!palette || !paletteOpen) return;
    paletteOpen = false;
    palette.hidden = true;
    lenis?.start();
    (lastFocus as HTMLElement | null)?.focus?.();
  }
  function runCmd(i: number) {
    const c = filtered[i];
    if (!c) return;
    closePalette();
    sound.click();
    c.run();
  }
  palInput?.addEventListener('input', () => {
    sel = 0;
    renderPalette();
  });
  palette?.addEventListener('click', (e) => {
    if (e.target === palette) closePalette();
  });
  $('k-btn')?.addEventListener('click', openPalette);
  const kKey = $('k-key');
  if (kKey && /Mac|iPhone|iPad/.test(navigator.platform)) kKey.textContent = '⌘';

  let typed = '';
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      paletteOpen ? closePalette() : openPalette();
      return;
    }
    if (paletteOpen) {
      if (e.key === 'Escape') closePalette();
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        sel = (sel + 1) % Math.max(1, filtered.length);
        renderPalette();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        sel = (sel - 1 + filtered.length) % Math.max(1, filtered.length);
        renderPalette();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        runCmd(sel);
      } else if (e.key === 'Tab') e.preventDefault();
      return;
    }
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    if (e.key === '/') {
      e.preventDefault();
      openPalette();
      return;
    }
    if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey) toggleSound();
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-4);
      if (typed === 'hire') {
        typed = '';
        hire();
      }
    }
  });

  /* ---------- Housekeeping ---------- */
  document.addEventListener('visibilitychange', () => {
    stage?.setRunning(!document.hidden);
    sound.pause(document.hidden);
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      stage?.resize();
      ScrollTrigger.refresh();
      measure();
    }, 150);
  });
  ScrollTrigger.addEventListener('refresh', measure);

  if (import.meta.env.DEV) {
    (window as unknown as { __v5: unknown }).__v5 = { stage, lenis, gsap, measure, get ranges() { return ranges; }, openPalette };
  }
}
