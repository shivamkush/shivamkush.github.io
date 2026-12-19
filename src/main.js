import { paintCards, punchName } from './art.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ramp = (a, b, v) => clamp01((v - a) / (b - a));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const hero = $('.hero');
const heroCopy = $('.hero-copy');
const beats = $$('.beat');
const ending = $('.ending');
const nav = $('.nav');
const lit = $('.lit');

paintCards();
punchName($('.punch'), 'SHIVAM KUSHWAHA');

// --- Statement: words light up as they are read -----------------------------
lit.innerHTML = lit.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
const words = $$('.w', lit);

// --- Scroll-driven page state -------------------------------------------------
// Each beat owns a slice of the walk through the hall: [in, hold, hold, out].
const SLICES = [[0.17, 0.24, 0.36, 0.42], [0.46, 0.53, 0.65, 0.71], [0.75, 0.82, 0.95, 1.01]];
let hall = null;
let lastY = scrollY;

function readScroll() {
  const vh = innerHeight;
  const heroProgress = clamp01(scrollY / (hero.offsetHeight - vh));
  const endingBox = ending.getBoundingClientRect();
  const heroOn = scrollY < hero.offsetHeight;
  const endingOn = endingBox.top < vh;

  const copy = 1 - ramp(0.03, 0.13, heroProgress);
  heroCopy.style.opacity = copy;
  heroCopy.style.transform = reducedMotion ? '' : `translateY(${(1 - copy) * -40}px)`;
  heroCopy.style.visibility = copy > 0.01 ? 'visible' : 'hidden';
  beats[0].parentElement.style.setProperty('--shade', ramp(0.12, 0.24, heroProgress));
  beats.forEach((el, i) => {
    const [a, b, c, d] = SLICES[i];
    const o = ramp(a, b, heroProgress) * (1 - ramp(c, d, heroProgress));
    el.style.opacity = o;
    el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    if (!reducedMotion) el.style.transform = `translateY(${(1 - ramp(a, b, heroProgress)) * 34 - ramp(c, d, heroProgress) * 34}px)`;
  });

  const box = lit.getBoundingClientRect();
  if (box.top < vh && box.bottom > 0) {
    const head = ramp(vh * 0.82, vh * 0.42 - box.height, box.top) * (words.length + 6);
    words.forEach((w, i) => w.style.setProperty('--on', reducedMotion ? 1 : clamp01((head - i) / 6).toFixed(2)));
  }

  if (Math.abs(scrollY - lastY) > 6) {
    nav.classList.toggle('away', scrollY > lastY && scrollY > vh * 0.5);
    lastY = scrollY;
  }
  nav.classList.toggle('over', scrollY > hero.offsetHeight - 80 && endingBox.top > 80);
  if (hall) {
    hall.state.progress = heroProgress;
    hall.state.mode = endingOn && !heroOn ? 'ending' : 'hero';
    hall.visible = heroOn || endingOn;
  }
}
addEventListener('scroll', readScroll, { passive: true });

// --- The hall -------------------------------------------------------------------
async function startHall() {
  const canvas = $('#hall');
  try {
    const { createHall } = await import('./hall.js');
    hall = createHall(canvas, { reducedMotion });
  } catch (err) {
    console.warn('3D hall unavailable, showing the still background instead.', err);
    return;
  }
  let dpr = Math.min(devicePixelRatio || 1, 1.75);
  const fit = () => hall.resize(canvas.clientWidth, canvas.clientHeight, dpr);
  fit();
  addEventListener('resize', () => { fit(); readScroll(); });
  if (matchMedia('(pointer: fine)').matches && !reducedMotion) {
    addEventListener('pointermove', (e) => {
      hall.state.mx = (e.clientX / innerWidth) * 2 - 1;
      hall.state.my = 1 - (e.clientY / innerHeight) * 2;
    }, { passive: true });
  }
  hall.advance(14); // start with the line already full of work
  readScroll();
  if (import.meta.env.DEV) window.hall = hall;

  let last = performance.now(), slow = 0, count = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!hall.visible || document.hidden) return;
    hall.frame(reducedMotion ? 0 : dt);
    // Lower the resolution on devices that can't keep up.
    count++; if (dt > 0.026) slow++;
    if (count === 90) {
      if (slow > 45 && dpr > 0.8) { dpr = Math.max(0.75, dpr * 0.78); fit(); }
      count = slow = 0;
    }
  };
  requestAnimationFrame(loop);
}

// --- Ending: the visitor is the human in the loop ----------------------------------
const copy = {
  waiting: ['One item is waiting for a person', "I'm open to conversations about agentic automation. This is the part a bot shouldn't decide.", 'Waiting for your decision'],
  approved: ['Approved. Let\u2019s talk', 'Email is the fastest way to reach me. LinkedIn and WhatsApp work too.', 'Approved by you'],
  returned: ['Sent back, kindly', 'No hard feelings. The item goes back in the queue and waits until you change your mind.', 'Back in the queue'],
};
function decide(kind) {
  const [title, text, status] = copy[kind];
  $('#end-title').textContent = title;
  $('#end-text').textContent = text;
  $('#end-status').textContent = status;
  $('#approve').disabled = false;
  if (hall) hall.state.doorTarget = kind === 'approved' ? 1 : 0;
}
$('#approve').addEventListener('click', () => decide('approved'));
$('#reject').addEventListener('click', () => decide('returned'));

// --- Interactive demos load when they are close to the screen -----------------------
function whenNear(el, load) {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
  }, { rootMargin: '900px' });
  io.observe(el);
}
whenNear($('#sim'), async () => (await import('./onboarding.js')).startSimulation($('#sim'), { reducedMotion }));
whenNear($('#chat'), async () => (await import('./agent.js')).startAgent($('#chat'), { reducedMotion }));

readScroll();
startHall();
