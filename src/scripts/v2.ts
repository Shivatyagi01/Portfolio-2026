import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

const ease = 'expo.out';
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let lenis: Lenis | null = null;

export function initV2() {
  if (!reduced()) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis?.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    anchorLinks();
  }

  copyEmail();
  faqAccordion();
  if (finePointer()) {
    cursor();
    magnetic();
    scramble();
  }

  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const intro = preloader();
    intro.add(heroIntro(), '-=0.3');
    navHideOnScroll();
    heroScroll();
    about();
    countUps();
    experience();
    stack();
    servicesStack();
    processLine();
    faqIn();
    contact();
    footer();
  });

  // Horizontal work scroll only where there's room for it.
  mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => horizontalWork());
  mm.add('(max-width: 899px) and (prefers-reduced-motion: no-preference)', () => workCardsVertical());

  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/* ---------- SMOOTH ANCHOR LINKS ---------- */
function anchorLinks() {
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector<HTMLElement>(id);
      if (!target) return;
      e.preventDefault();
      lenis?.scrollTo(target, { offset: 0, duration: 1.4 });
    });
  });
}

/* ---------- PRELOADER ---------- */
function preloader() {
  const loader = document.getElementById('loader');
  const count = document.getElementById('count');
  const bar = document.getElementById('loader-bar');
  const tl = gsap.timeline();
  if (!loader || !count || !bar) return tl;

  lenis?.stop();
  window.scrollTo(0, 0);
  loader.style.animation = 'none';
  const obj = { n: 0 };

  tl.to(obj, {
    n: 100,
    duration: 1.6,
    ease: 'power2.inOut',
    onUpdate: () => {
      count.textContent = String(Math.round(obj.n)).padStart(3, '0');
    },
  })
    .to(bar, { scaleX: 1, duration: 1.6, ease: 'power2.inOut' }, 0)
    .to(loader.children, { y: -40, autoAlpha: 0, duration: 0.4, stagger: 0.05, ease: 'power2.in' })
    .to(loader, {
      clipPath: 'inset(0 0 100% 0)',
      duration: 0.9,
      ease: 'expo.inOut',
      onComplete: () => {
        loader.remove();
        lenis?.start();
      },
    });
  return tl;
}

/* ---------- HERO ---------- */
function heroIntro() {
  const split = new SplitText('.hero-name .hn-word', { type: 'chars', mask: 'chars' });
  gsap.set('.hero-name', { autoAlpha: 1 });
  return gsap
    .timeline({ defaults: { ease } })
    .from(split.chars, { yPercent: 110, duration: 1.3, stagger: 0.035 })
    .from('.hn-photo', { width: 0, duration: 1.2, ease: 'expo.inOut' }, 0.2)
    .from('.hero-grid > *', { y: -20, autoAlpha: 0, duration: 0.8, stagger: 0.1 }, 0.4)
    .from('.hero-bottom > *', { y: 40, autoAlpha: 0, duration: 1, stagger: 0.08 }, 0.5)
    .from('.nav > *', { y: -60, autoAlpha: 0, duration: 1, stagger: 0.08 }, 0.4);
}

function heroScroll() {
  const st = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
  gsap.to('.hero-name', { yPercent: 25, scale: 0.92, transformOrigin: 'left top', ease: 'none', scrollTrigger: st });
  gsap.to('.hero-bottom', { autoAlpha: 0, y: -40, ease: 'none', scrollTrigger: { ...st, end: '40% top' } });
}

/* ---------- NAV ---------- */
function navHideOnScroll() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const hide = gsap.to(nav, { yPercent: -160, duration: 0.4, ease: 'power3.inOut', paused: true });
  ScrollTrigger.create({
    start: 200,
    onUpdate: (self) => (self.direction === 1 ? hide.play() : hide.reverse()),
    onLeaveBack: () => hide.reverse(),
  });
}

/* ---------- CURSOR ---------- */
function cursor() {
  const el = document.getElementById('cursor');
  const label = document.getElementById('cursor-label');
  if (!el || !label) return;
  const xTo = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3' });
  const yTo = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3' });
  window.addEventListener('mousemove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
  });

  const grow = (size: number) =>
    gsap.to(el, { width: size, height: size, margin: -size / 2, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });

  document.querySelectorAll<HTMLElement>('[data-cursor]').forEach((t) => {
    t.addEventListener('mouseenter', () => {
      label.textContent = t.dataset.cursor ?? '';
      el.classList.add('has-label');
      grow(96);
    });
    t.addEventListener('mouseleave', () => {
      el.classList.remove('has-label');
      grow(14);
    });
  });
  document.querySelectorAll<HTMLElement>('a:not([data-cursor]), button:not([data-cursor]), summary').forEach((t) => {
    t.addEventListener('mouseenter', () => grow(44));
    t.addEventListener('mouseleave', () => grow(14));
  });
}

/* ---------- MAGNETIC ---------- */
function magnetic() {
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const strength = el.classList.contains('talk-btn') ? 0.4 : 0.3;
    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener('mouseleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* ---------- TEXT SCRAMBLE ON HOVER ---------- */
function scramble() {
  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*+=?';
  document.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el) => {
    const original = el.textContent ?? '';
    let frame = 0;
    let raf = 0;
    el.addEventListener('mouseenter', () => {
      cancelAnimationFrame(raf);
      frame = 0;
      const run = () => {
        el.textContent = original
          .split('')
          .map((ch, i) => (ch === ' ' || i < frame / 2 ? ch : glyphs[Math.floor(Math.random() * glyphs.length)]))
          .join('');
        frame++;
        if (frame / 2 <= original.length) raf = requestAnimationFrame(run);
        else el.textContent = original;
      };
      run();
    });
  });
}

/* ---------- ABOUT ---------- */
function about() {
  const split = new SplitText('.about-big', { type: 'words' });
  gsap.fromTo(
    split.words,
    { opacity: 0.12 },
    {
      opacity: 1,
      stagger: 0.05,
      ease: 'none',
      scrollTrigger: { trigger: '.about-big', start: 'top 80%', end: 'bottom 50%', scrub: true },
    }
  );
  gsap.from('.about-photo-inner', {
    clipPath: 'inset(100% 0 0 0)',
    duration: 1.4,
    ease,
    scrollTrigger: { trigger: '.about-bottom', start: 'top 80%' },
  });
  gsap.fromTo(
    '.about-photo img',
    { yPercent: 0 },
    { yPercent: -15, ease: 'none', scrollTrigger: { trigger: '.about-photo', start: 'top bottom', end: 'bottom top', scrub: true } }
  );
  gsap.from('.about-side > *', {
    y: 50,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.about-side', start: 'top 80%' },
  });
}

function countUps() {
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const obj = { n: Number(el.dataset.from ?? 0) };
    const width = el.textContent?.trim().length ?? 2;
    gsap.to(obj, {
      n: end,
      duration: 1.8,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%' },
      onUpdate: () => {
        el.textContent = el.dataset.suffix !== undefined
          ? `${Math.round(obj.n)}${el.dataset.suffix}`
          : String(Math.round(obj.n)).padStart(width, '0');
      },
    });
  });
}

/* ---------- WORK ---------- */
function horizontalWork() {
  const track = document.getElementById('hwork-track');
  const progress = document.getElementById('hwork-progress');
  if (!track) return;
  const distance = () => track.scrollWidth - window.innerWidth;

  const scroll = gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: {
      trigger: '.hwork',
      pin: true,
      scrub: 1,
      start: 'top top',
      end: () => `+=${distance()}`,
      invalidateOnRefresh: true,
      onUpdate: (self) => progress && gsap.set(progress, { scaleX: self.progress }),
    },
  });

  const title = new SplitText('.hwork-intro h2', { type: 'chars', mask: 'chars' });
  gsap.from(title.chars, {
    yPercent: 100,
    duration: 1,
    stagger: 0.03,
    ease,
    scrollTrigger: { trigger: '.hwork', start: 'top 70%' },
  });

  // Each screenshot drifts inside its frame, and each card lifts in as it enters.
  gsap.utils.toArray<HTMLElement>('.card').forEach((card) => {
    gsap.fromTo(
      card.querySelector('img'),
      { xPercent: 0 },
      {
        xPercent: -12,
        ease: 'none',
        scrollTrigger: { trigger: card, containerAnimation: scroll, start: 'left right', end: 'right left', scrub: true },
      }
    );
    gsap.from(card.querySelector('.card-info'), {
      y: 40,
      autoAlpha: 0,
      duration: 0.9,
      ease,
      scrollTrigger: { trigger: card, containerAnimation: scroll, start: 'left 80%' },
    });
  });
}

function workCardsVertical() {
  gsap.utils.toArray<HTMLElement>('.card').forEach((card) => {
    gsap.from(card.querySelector('.card-img'), {
      clipPath: 'inset(0 100% 0 0)',
      duration: 1.2,
      ease,
      scrollTrigger: { trigger: card, start: 'top 85%' },
    });
  });
}

/* ---------- EXPERIENCE ---------- */
function experience() {
  gsap.to('#tl-fill', {
    scaleY: 1,
    ease: 'none',
    scrollTrigger: { trigger: '.timeline', start: 'top 60%', end: 'bottom 60%', scrub: true },
  });
  gsap.utils.toArray<HTMLElement>('.tl-item').forEach((item) => {
    gsap.from(item.children, {
      x: 60,
      autoAlpha: 0,
      duration: 1,
      stagger: 0.08,
      ease,
      scrollTrigger: {
        trigger: item,
        start: 'top 60%',
        onEnter: () => item.classList.add('on'),
        onLeaveBack: () => item.classList.remove('on'),
      },
    });
  });
}

function stack() {
  gsap.from('.stack li', {
    yPercent: 120,
    rotate: () => gsap.utils.random(-20, 20),
    autoAlpha: 0,
    duration: 0.9,
    stagger: { each: 0.05, from: 'random' },
    ease: 'back.out(1.8)',
    scrollTrigger: { trigger: '.stack', start: 'top 85%' },
  });
}

/* ---------- SERVICES: earlier cards shrink back as new ones stack on top ---------- */
function servicesStack() {
  const title = new SplitText('.services-head h2', { type: 'chars', mask: 'chars' });
  gsap.from(title.chars, {
    yPercent: 100,
    duration: 1,
    stagger: 0.04,
    ease,
    scrollTrigger: { trigger: '.services', start: 'top 70%' },
  });

  const cards = gsap.utils.toArray<HTMLElement>('.svc');
  cards.forEach((card, i) => {
    const next = cards[i + 1];
    if (!next) return;
    gsap.to(card, {
      scale: 0.9 + i * 0.02,
      filter: window.innerWidth > 760 ? 'brightness(0.8)' : 'none',
      ease: 'none',
      scrollTrigger: { trigger: next, start: 'top 55%', end: 'top 120px', scrub: true },
    });
  });
}

/* ---------- PROCESS ---------- */
function processLine() {
  gsap.from('.process-intro', {
    y: 40,
    autoAlpha: 0,
    duration: 1,
    ease,
    scrollTrigger: { trigger: '.process-intro', start: 'top 85%' },
  });
  gsap.to('#process-fill', {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { trigger: '.steps', start: 'top 80%', end: 'top 30%', scrub: 0.6 },
  });
  // Light each step's marker as the line reaches it.
  gsap.utils.toArray<HTMLElement>('.step').forEach((step, i, all) => {
    ScrollTrigger.create({
      trigger: '.steps',
      start: () => `top ${80 - (50 * (i + 0.5)) / all.length}%`,
      onEnter: () => step.classList.add('on'),
      onLeaveBack: () => step.classList.remove('on'),
    });
  });
  gsap.from('.step', {
    y: 60,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.steps', start: 'top 85%' },
  });
}

/* ---------- FAQ ---------- */
function faqIn() {
  gsap.from('.faq-item', {
    y: 40,
    autoAlpha: 0,
    duration: 0.9,
    stagger: 0.08,
    ease,
    scrollTrigger: { trigger: '.faq-list', start: 'top 85%' },
  });
}

function faqAccordion() {
  document.querySelectorAll<HTMLDetailsElement>('.faq-item').forEach((item) => {
    const summary = item.querySelector('summary');
    const answer = item.querySelector('p');
    if (!summary || !answer) return;
    summary.addEventListener('click', (e) => {
      if (reduced()) return;
      e.preventDefault();
      if (item.open) {
        gsap.to(answer, {
          height: 0,
          paddingBottom: 0,
          autoAlpha: 0,
          duration: 0.4,
          ease: 'power3.inOut',
          onComplete: () => {
            item.open = false;
            gsap.set(answer, { clearProps: 'all' });
            ScrollTrigger.refresh();
          },
        });
      } else {
        item.open = true;
        gsap.from(answer, {
          height: 0,
          paddingBottom: 0,
          autoAlpha: 0,
          duration: 0.5,
          ease: 'power3.out',
          clearProps: 'all',
          onComplete: () => ScrollTrigger.refresh(),
        });
      }
    });
  });
}

/* ---------- CONTACT ---------- */
function contact() {
  gsap.from('.cb-line > span', {
    yPercent: 110,
    duration: 1.2,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.contact', start: 'top 70%' },
  });
  gsap.from('.talk-btn', {
    scale: 0,
    rotate: -90,
    duration: 1.2,
    ease: 'back.out(1.6)',
    scrollTrigger: { trigger: '.contact-row', start: 'top 85%' },
  });
  gsap.from('.contact-details > *', {
    y: 40,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.1,
    ease,
    scrollTrigger: { trigger: '.contact-row', start: 'top 85%' },
  });
}

function copyEmail() {
  const btn = document.getElementById('email-copy');
  const text = document.getElementById('email-text');
  if (!btn || !text) return;
  const email = text.textContent ?? '';
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email);
      text.textContent = 'Copied ✓';
    } catch {
      window.location.href = `mailto:${email}`;
      return;
    }
    setTimeout(() => (text.textContent = email), 1600);
  });
}

/* ---------- FOOTER ---------- */
function footer() {
  const split = new SplitText('.footer-name', { type: 'chars', mask: 'chars' });
  gsap.from(split.chars, {
    yPercent: 100,
    duration: 1,
    stagger: { each: 0.035, from: 'center' },
    ease,
    scrollTrigger: { trigger: '.footer', start: 'top 95%' },
  });
}
