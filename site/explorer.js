// The sealed entrance and explorer mode: reading the library by the light you carry.

import { sound } from './sound.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- lights ----------

// radius: size of the lit circle (px, scaled down on small screens)
// flicker: how much the flame breathes; speed: how fast
const LIGHTS = {
  night:     { name: 'Night vision', hint: 'Genetic night vision: everything, in green', radius: 0, flicker: 0, speed: 0 },
  candle:    { name: 'Candle', hint: 'A weak, wavering flame', radius: 120, flicker: 0.16, speed: 1.7, tint: 'rgba(255, 150, 60, .55)' },
  torch:     { name: 'Torch', hint: 'A burning torch', radius: 210, flicker: 0.09, speed: 1.2, tint: 'rgba(255, 140, 50, .5)' },
  lantern:   { name: 'Lantern', hint: 'A strong, steady lantern flame', radius: 330, flicker: 0.05, speed: 0.9, tint: 'rgba(255, 200, 110, .45)' },
  magelight: { name: 'Magelight', hint: 'A strong blue arcane flame', radius: 360, flicker: 0.025, speed: 0.4, tint: 'rgba(120, 165, 255, .95)' },
};
const ORDER = ['night', 'candle', 'torch', 'lantern', 'magelight'];

const ICONS = {
  night: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="2" ry="3.6" fill="currentColor"/>',
  candle: '<path d="M12 3c1.6 2 2.4 3.4 2.4 4.7A2.4 2.4 0 0 1 12 10a2.4 2.4 0 0 1-2.4-2.3C9.6 6.4 10.4 5 12 3Z" fill="currentColor"/><rect x="9.5" y="11" width="5" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  torch: '<path d="M12 2c3 2.6 4.4 4.8 4.4 7A4.4 4.4 0 0 1 12 13.4 4.4 4.4 0 0 1 7.6 9C7.6 6.8 9 4.6 12 2Z" fill="currentColor"/><path d="M9.5 13.5h5l-1.6 8.5h-1.8Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  lantern: '<path d="M9 4h6M10 2h4" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="7" y="6" width="10" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 9c1.3 1.5 1.8 2.5 1.8 3.4a1.8 1.8 0 0 1-3.6 0c0-.9.5-1.9 1.8-3.4Z" fill="currentColor"/><path d="M8 21h8" stroke="currentColor" stroke-width="1.5"/>',
  magelight: '<path d="M12 2 14 9l7 3-7 3-2 7-2-7-7-3 7-3Z" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="#fff"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

// A small flame for the pointer itself, in each light's colour.
const cursorFor = (k) => {
  const col = { candle: '#ffb45a', torch: '#ff8c32', lantern: '#ffd27a', magelight: '#8fc3ff' }[k];
  if (!col) return 'crosshair';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24'><path d='M12 2c3 2.6 4.4 4.8 4.4 7A4.4 4.4 0 0 1 12 13.4 4.4 4.4 0 0 1 7.6 9C7.6 6.8 9 4.6 12 2Z' fill='${col}' stroke='%23000' stroke-opacity='.5' stroke-width='.7'/><path d='M12 6c1.2 1.3 1.8 2.3 1.8 3.2a1.8 1.8 0 0 1-3.6 0c0-.9.6-1.9 1.8-3.2Z' fill='%23fff' fill-opacity='.8'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/"/g, "'")}") 14 10, auto`;
};

const state = {
  on: localStorage.getItem('artheria-explorer') === 'on',
  light: localStorage.getItem('artheria-light') || 'torch',
  x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2,
};
if (!LIGHTS[state.light]) state.light = 'torch';

const dark = document.createElement('div');
dark.className = 'explore-dark';
dark.setAttribute('aria-hidden', 'true');
const glow = document.createElement('div');
glow.className = 'explore-glow';
glow.setAttribute('aria-hidden', 'true');

const bar = document.createElement('div');
bar.className = 'lamp-bar';
bar.setAttribute('role', 'toolbar');
bar.setAttribute('aria-label', 'Choose your light');
bar.innerHTML = `${ORDER.map((k, i) => `
  <button type="button" data-light="${k}" aria-pressed="false" title="${LIGHTS[k].hint} (key ${i + 1})">
    ${icon(k)}<span>${LIGHTS[k].name}</span>
  </button>`).join('')}
  <button type="button" class="lamp-leave" data-leave title="Leave explorer mode and light the whole library">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg><span>Light the hall</span>
  </button>`;
document.body.append(dark, glow, bar);

const toggleBtn = document.getElementById('explorerToggle');

function paint() {
  document.body.classList.toggle('exploring', state.on);
  document.body.dataset.light = state.on ? state.light : '';
  bar.hidden = !state.on;
  bar.querySelectorAll('[data-light]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.light === state.light)));
  document.documentElement.style.cursor = state.on ? cursorFor(state.light) : '';
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-pressed', String(state.on));
    toggleBtn.querySelector('span').textContent = state.on ? 'Explorer mode on' : 'Explorer mode';
  }
  const l = LIGHTS[state.light];
  glow.style.setProperty('--tint', l.tint || 'transparent');
}

function setLight(k, { quiet = false } = {}) {
  state.light = k;
  localStorage.setItem('artheria-light', k);
  paint();
  if (!quiet) sound.ignite(k);
}
function setExplorer(on, { quiet = false } = {}) {
  state.on = on;
  localStorage.setItem('artheria-explorer', on ? 'on' : 'off');
  paint();
  if (on && !quiet) sound.ignite(state.light);
}

bar.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.leave !== undefined) setExplorer(false);
  else setLight(b.dataset.light);
});
toggleBtn?.addEventListener('click', () => setExplorer(!state.on));
addEventListener('keydown', (ev) => {
  if (!state.on || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.closest('input, textarea, select')) return;
  const k = ORDER[Number(ev.key) - 1];
  if (k) setLight(k);
});

// The light follows the pointer, a finger, or whatever has keyboard focus.
addEventListener('pointermove', (ev) => { state.tx = ev.clientX; state.ty = ev.clientY; }, { passive: true });
addEventListener('pointerdown', (ev) => { state.tx = ev.clientX; state.ty = ev.clientY; }, { passive: true });
addEventListener('touchmove', (ev) => { const t = ev.touches[0]; if (t) { state.tx = t.clientX; state.ty = t.clientY; } }, { passive: true });
addEventListener('focusin', (ev) => {
  if (!state.on || ev.target === document.body || ev.target.id === 'main') return;
  const r = ev.target.getBoundingClientRect();
  state.tx = r.left + r.width / 2; state.ty = r.top + r.height / 2;
});

// Flicker: a few slow sine waves with random phases plus the odd gust.
const phases = [Math.random() * 9, Math.random() * 9, Math.random() * 9];
let gust = 0;
function frame(now) {
  if (state.on) {
    const l = LIGHTS[state.light];
    const t = now / 1000;
    const ease = reduceMotion.matches ? 1 : 0.22;
    state.x += (state.tx - state.x) * ease;
    state.y += (state.ty - state.y) * ease;
    let r = l.radius;
    if (l.radius) {
      if (!reduceMotion.matches) {
        if (Math.random() < 0.012 * l.speed) gust = 1;
        gust *= 0.9;
        const wave = Math.sin(t * 7.3 * l.speed + phases[0]) * 0.5 + Math.sin(t * 13.1 * l.speed + phases[1]) * 0.3 + Math.sin(t * 2.1 + phases[2]) * 0.2;
        r *= 1 + l.flicker * wave - l.flicker * 1.4 * gust;
      }
      r *= Math.min(1, Math.max(0.6, Math.min(innerWidth, innerHeight) / 900));
    }
    const jx = l.flicker && !reduceMotion.matches ? Math.sin(t * 11 + phases[1]) * l.flicker * 10 : 0;
    const jy = l.flicker && !reduceMotion.matches ? Math.cos(t * 9 + phases[0]) * l.flicker * 8 : 0;
    for (const el of [dark, glow]) {
      el.style.setProperty('--x', `${(state.x + jx).toFixed(1)}px`);
      el.style.setProperty('--y', `${(state.y + jy).toFixed(1)}px`);
      el.style.setProperty('--r', `${r.toFixed(1)}px`);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
paint();

// ---------- the sealed entrance ----------

const seal = document.getElementById('seal');
if (seal) {
  if (sessionStorage.getItem('artheria-entered') === 'yes') {
    seal.remove();
  } else {
    document.body.classList.add('sealed');
    const first = seal.querySelector('button');
    first?.focus();
    seal.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Tab') return; // keep focus inside the dialog
      const btns = [...seal.querySelectorAll('button')];
      const i = btns.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); btns[btns.length - 1].focus(); }
      else if (!ev.shiftKey && i === btns.length - 1) { ev.preventDefault(); btns[0].focus(); }
    });
    seal.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-enter]');
      if (!b) return;
      sessionStorage.setItem('artheria-entered', 'yes');
      sound.seal();
      if (b.dataset.enter === 'explorer') setExplorer(true, { quiet: true });
      else setExplorer(false, { quiet: true });
      seal.classList.add('breaking');
      const finish = () => {
        seal.remove();
        document.body.classList.remove('sealed');
        document.getElementById('main')?.focus({ preventScroll: true });
        if (b.dataset.enter === 'explorer') setTimeout(() => sound.ignite(state.light), 150);
      };
      setTimeout(finish, reduceMotion.matches ? 50 : 1500);
    });
  }
}
