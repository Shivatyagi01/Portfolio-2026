import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

const ease = 'expo.out';

export function initAnimations() {
  const mm = gsap.matchMedia();

  // Everything that moves only runs when the visitor hasn't asked for reduced motion.
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    heroIntro();
    aboutText();
    countUps();
    workRows();
    experience();
    services();
    processSteps();
    faq();
    contact();
    footer();
  });

  mm.add('(prefers-reduced-motion: reduce)', () => {
    gsap.set('.hero-name', { autoAlpha: 1 });
  });

  workPreview();
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/* ---------- HERO ---------- */
function heroIntro() {
  const name = new SplitText('.hero-name .word', { type: 'chars', mask: 'chars' });
  const tl = gsap.timeline({ defaults: { ease } });

  gsap.set('.hero-name', { autoAlpha: 1 });
  tl.from(name.chars, { yPercent: 110, rotate: 8, duration: 1.2, stagger: 0.04 })
    .from('.hero-meta > span', { y: -20, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.2)
    .from('.sticker', { scale: 0, rotate: -40, duration: 1, ease: 'back.out(2)' }, 0.7)
    .from('.hero-lede', { y: 30, autoAlpha: 0, duration: 1 }, 0.8)
    .from('.hero-ctas .btn', { y: 30, autoAlpha: 0, duration: 0.9, stagger: 0.1 }, 0.9)
    .from('.nav > *', { y: -30, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.3);

  // Name drifts apart and the sticker spins as you scroll past the hero.
  gsap.to('.hero-name .line:first-child .word', {
    xPercent: -6,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.hero-name .row2 .word', {
    xPercent: 6,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.sticker', {
    rotate: 25,
    y: 60,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
}

/* ---------- ABOUT: words light up as you read ---------- */
function aboutText() {
  const split = new SplitText('.about-big', { type: 'words', wordsClass: 'w' });
  gsap.set('.about-big', { autoAlpha: 1 });
  gsap.fromTo(
    split.words,
    { opacity: 0.12 },
    {
      opacity: 1,
      stagger: 0.05,
      ease: 'none',
      scrollTrigger: { trigger: '.about-big', start: 'top 80%', end: 'bottom 45%', scrub: true },
    }
  );

  gsap.from('.about-photo', {
    clipPath: 'inset(100% 0 0 0)',
    duration: 1.4,
    ease,
    scrollTrigger: { trigger: '.about-grid', start: 'top 80%' },
  });
  gsap.from('.about-photo img', {
    scale: 1.3,
    duration: 1.8,
    ease,
    scrollTrigger: { trigger: '.about-grid', start: 'top 80%' },
  });
  gsap.from('.stat', {
    y: 60,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.1,
    ease,
    scrollTrigger: { trigger: '.stats', start: 'top 80%' },
  });
}

/* ---------- STATS: numbers count up ---------- */
function countUps() {
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const from = Number(el.dataset.from ?? 0);
    const width = el.textContent?.trim().length ?? 2;
    const obj = { n: from };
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
function workRows() {
  const title = new SplitText('.work .section-head h2', { type: 'chars', mask: 'chars' });
  gsap.from(title.chars, {
    yPercent: 100,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.03,
    ease,
    scrollTrigger: { trigger: '.work .section-head', start: 'top 75%' },
  });

  gsap.utils.toArray<HTMLElement>('.work-row').forEach((row) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 90%' }, defaults: { ease } });
    tl.from(row.querySelector('.work-name'), { xPercent: -15, autoAlpha: 0, duration: 1.1 })
      .from(row.querySelectorAll('.work-num, .work-meta, .work-arrow'), { autoAlpha: 0, y: 20, duration: 0.8, stagger: 0.06 }, 0.15)
      .from(row.querySelector('.work-thumb'), { clipPath: 'inset(0 100% 0 0)', duration: 1.2 }, 0.1);
  });
}

function workPreview() {
  const preview = document.getElementById('preview');
  const img = preview?.querySelector('img');
  if (!preview || !img || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  gsap.set(preview, { xPercent: -50, yPercent: -50, scale: 0.5, rotate: -8, autoAlpha: 0 });
  const xTo = gsap.quickTo(preview, 'x', { duration: 0.5, ease: 'power3' });
  const yTo = gsap.quickTo(preview, 'y', { duration: 0.5, ease: 'power3' });
  let lastX = 0;

  window.addEventListener('mousemove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
    // Tilt toward the direction the cursor moves.
    const tilt = gsap.utils.clamp(-14, 14, (e.clientX - lastX) * 0.6);
    lastX = e.clientX;
    gsap.to(preview, { rotate: -4 + tilt, duration: 0.6, ease: 'power3', overwrite: 'auto' });
  });

  document.querySelectorAll<HTMLAnchorElement>('.work-row').forEach((row) => {
    row.addEventListener('mouseenter', () => {
      img.src = row.dataset.img ?? '';
      gsap.to(preview, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(1.8)', overwrite: 'auto' });
    });
    row.addEventListener('mouseleave', () => {
      gsap.to(preview, { autoAlpha: 0, scale: 0.5, duration: 0.3, ease: 'power2.in', overwrite: 'auto' });
    });
  });
}

/* ---------- EXPERIENCE + STACK ---------- */
function experience() {
  gsap.from('.exp-list li', {
    x: -60,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.exp-list', start: 'top 80%' },
  });
  gsap.from('.stack li', {
    scale: 0,
    rotate: () => gsap.utils.random(-25, 25),
    duration: 0.8,
    stagger: { each: 0.05, from: 'random' },
    ease: 'back.out(2.2)',
    scrollTrigger: { trigger: '.stack', start: 'top 85%' },
  });
}

/* ---------- SERVICES ---------- */
function services() {
  const title = new SplitText('.services .section-head h2', { type: 'chars', mask: 'chars' });
  gsap.from(title.chars, {
    yPercent: 100,
    autoAlpha: 0,
    duration: 1,
    stagger: 0.04,
    ease,
    scrollTrigger: { trigger: '.services', start: 'top 70%' },
  });
  gsap.from('.service', {
    yPercent: 30,
    autoAlpha: 0,
    duration: 1.1,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.services-grid', start: 'top 85%' },
  });
}

/* ---------- PROCESS: cards fall into a staircase ---------- */
function processSteps() {
  gsap.from('.process-intro', {
    y: 40,
    autoAlpha: 0,
    duration: 1,
    ease,
    scrollTrigger: { trigger: '.process-intro', start: 'top 85%' },
  });
  gsap.from('.step', {
    y: -120,
    rotate: (i) => (i % 2 ? 10 : -10),
    autoAlpha: 0,
    duration: 1.1,
    stagger: 0.15,
    ease: 'bounce.out',
    scrollTrigger: { trigger: '.steps', start: 'top 80%' },
  });
}

/* ---------- FAQ: smooth open and close ---------- */
function faq() {
  gsap.from('.faq-head h2', {
    yPercent: 40,
    autoAlpha: 0,
    duration: 1.1,
    ease,
    scrollTrigger: { trigger: '.faq', start: 'top 75%' },
  });
  gsap.from('.faq-item', {
    y: 40,
    autoAlpha: 0,
    duration: 0.9,
    stagger: 0.08,
    ease,
    scrollTrigger: { trigger: '.faq-list', start: 'top 85%' },
  });

  document.querySelectorAll<HTMLDetailsElement>('.faq-item').forEach((item) => {
    const summary = item.querySelector('summary');
    const answer = item.querySelector('p');
    if (!summary || !answer) return;
    summary.addEventListener('click', (e) => {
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
            gsap.set(answer, { clearProps: 'height,paddingBottom,opacity,visibility' });
          },
        });
      } else {
        item.open = true;
        gsap.from(answer, { height: 0, paddingBottom: 0, autoAlpha: 0, duration: 0.5, ease: 'power3.out', clearProps: 'all' });
      }
    });
  });
}

/* ---------- CONTACT ---------- */
function contact() {
  const words = gsap.utils.toArray<HTMLElement>('.contact-big span');
  gsap.from(words, {
    yPercent: 60,
    skewY: 8,
    autoAlpha: 0,
    duration: 1.2,
    stagger: 0.12,
    ease,
    scrollTrigger: { trigger: '.contact', start: 'top 70%' },
  });
  gsap.from('.contact-big', {
    scale: 0.85,
    transformOrigin: 'left bottom',
    ease: 'none',
    scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'top 30%', scrub: true },
  });
  gsap.from('.contact-grid > div', {
    y: 40,
    autoAlpha: 0,
    duration: 0.9,
    stagger: 0.08,
    ease,
    scrollTrigger: { trigger: '.contact-grid', start: 'top 92%' },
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
