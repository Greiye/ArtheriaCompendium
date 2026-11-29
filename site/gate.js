// The sealed gate: a ruined stone arch with rune-cut doors and a chained padlock.
// Entering unlocks the chain, the doors grind apart, and the view moves into the
// library hall beyond before the compendium fades in.
//
// Everything here is drawn as SVG at load, so it stays sharp at any size.
// To show your own painting of the hall instead, set HALL_IMAGE to its path
// (for example 'img/library-hall.webp') — only use an image you have the rights to.

import { sound } from './sound.js';
import { setExplorer, currentLight } from './explorer.js';

const HALL_IMAGE = null;

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// A seeded random source, so the stonework is the same on every visit.
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let R = rng(1987);
const rnd = (a, b) => a + (b - a) * R();
const P = (arr) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

// The doorway
const CX = 300; const SPRING = 330; const RI = 96; const RO = 152; const SILL = 600;
const X0 = CX - RI; const X1 = CX + RI;
const OPENING = `M${X0} ${SILL} V${SPRING} A${RI} ${RI} 0 0 1 ${X1} ${SPRING} V${SILL} Z`;
const ZOOM_POINT = [CX, 430];

const polar = (r, a) => [CX + r * Math.cos(a), SPRING - r * Math.sin(a)];

// ---------- stonework ----------

function stone(points, extra = '') {
  return `<polygon class="st" points="${P(points)}" ${extra}/>`;
}
function crack(x, y) {
  let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
  for (let i = 0; i < 3; i++) { x += rnd(-7, 7); y += rnd(3, 9); d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; }
  return `<path class="crk" d="${d}"/>`;
}

function archStones() {
  let out = '';
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI - (i * Math.PI) / n; const a1 = Math.PI - ((i + 1) * Math.PI) / n;
    const ro = RO + rnd(-4, 10) + (i === 5 ? 14 : 0);
    const am = (a0 + a1) / 2;
    out += stone([polar(RI + 2, a0 - 0.01), polar(ro, a0 + rnd(-0.02, 0.02)), polar(ro + rnd(-3, 6), am), polar(ro, a1), polar(RI + 2, a1 + 0.01)]);
    if (R() < 0.45) { const [x, y] = polar((RI + ro) / 2, am); out += crack(x, y - 6); }
  }
  // jambs: stacked blocks down each side
  for (const side of [-1, 1]) {
    let y = SPRING - 2;
    while (y < SILL - 4) {
      const h = Math.min(rnd(42, 66), SILL - y);
      const inner = CX + side * (RI + 1);
      const outer = CX + side * (RO + rnd(-8, 10));
      const pts = [[inner, y], [outer, y + rnd(-2, 2)], [outer + side * rnd(-3, 4), y + h], [inner, y + h]];
      out += stone(pts);
      if (R() < 0.3) out += crack((inner + outer) / 2, y + 6);
      y += h;
    }
  }
  // the broken crown and the rubble heaped on it
  const crown = [
    [[205, 190], [238, 160], [262, 172], [250, 205], [214, 212]],
    [[262, 168], [296, 138], [322, 150], [318, 178], [272, 186]],
    [[322, 150], [352, 128], [384, 150], [372, 186], [328, 182]],
    [[378, 172], [410, 160], [432, 192], [404, 214], [380, 200]],
    [[340, 118], [360, 96], [382, 112], [370, 134], [348, 134]],
    [[232, 152], [246, 134], [262, 146], [254, 162]],
  ];
  crown.forEach((pts) => { out += stone(pts.map(([x, y]) => [x + rnd(-2, 2), y + rnd(-2, 2)])); });
  // outer buttresses
  out += stone([[118, 380], [150, 372], [156, 600], [110, 604], [104, 470]]);
  out += stone([[450, 360], [486, 376], [494, 500], [488, 604], [446, 600]]);
  out += stone([[128, 300], [150, 290], [158, 372], [120, 380]]);
  out += stone([[444, 280], [470, 268], [486, 376], [450, 362]]);
  return out;
}

function steps() {
  const rows = [[600, 618, 168, 432], [618, 640, 150, 450], [640, 664, 128, 472]];
  return rows.map(([y0, y1, x0, x1]) => {
    let out = ''; let x = x0;
    while (x < x1 - 4) {
      const w = Math.min(rnd(38, 70), x1 - x);
      out += stone([[x, y0], [x + w, y0 + rnd(-1, 1)], [x + w, y1], [x, y1]], 'class="st step"');
      x += w;
    }
    return out;
  }).join('');
}

function moss() {
  const tufts = [[150, 600], [176, 598], [440, 598], [470, 640], [120, 662], [486, 662], [214, 212], [380, 200], [300, 140]];
  return tufts.map(([x, y]) => {
    let d = '';
    for (let k = 0; k < 6; k++) { const bx = x + rnd(-9, 9); d += `M${bx.toFixed(1)} ${y} q${rnd(-4, 4).toFixed(1)} ${(-rnd(5, 12)).toFixed(1)} ${rnd(-3, 5).toFixed(1)} ${(-rnd(8, 16)).toFixed(1)} `; }
    return `<path class="moss" d="${d}"/>`;
  }).join('');
}

function shards() {
  // loose stones drifting on the old magic, trailing light
  const list = [[92, 360, 14], [70, 410, 9], [104, 446, 11], [516, 330, 8]];
  return list.map(([x, y, s], i) => `
    <g class="shard" style="--d:${(i * 0.7).toFixed(1)}s">
      <path class="wisp" d="M${x + s} ${y} q${30 + s} ${-10} ${60 + s * 2} ${8}"/>
      ${stone([[x - s, y], [x - s * 0.2, y - s], [x + s, y - s * 0.3], [x + s * 0.6, y + s * 0.8], [x - s * 0.5, y + s * 0.7]])}
    </g>`).join('');
}

// ---------- the doors and their runes ----------

function runePath(x, y, len, dir) {
  // a branching crack of light
  let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
  let a = dir;
  const branches = [];
  for (let i = 0; i < len; i++) {
    a += rnd(-0.7, 0.7);
    const l = rnd(9, 20);
    x += Math.cos(a) * l; y += Math.sin(a) * l;
    d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    if (R() < 0.3 && len > 2) branches.push([x, y, Math.max(2, len - i - 2), a + rnd(-1.2, 1.2)]);
  }
  return d + branches.map((b) => ` ${runePath(...b)}`).join('');
}
const GLYPHS = [
  'M0 -9 V9 M0 -9 L7 -4 L0 1 L7 9',          // ᚱ
  'M-4 -9 V9 M4 -9 V9 M-4 -2 L4 3',          // ᚺ
  'M0 -9 V9 M0 -2 L7 -9 M0 -2 L-7 -9',       // ᛉ
  'M-5 -9 L5 9 M5 -9 L-5 9 M-7 0 H7',        // ✶
  'M0 -9 V9 M0 -9 L6 -4 M0 -3 L6 2',         // ᚠ
  'M-6 -6 L0 -10 L6 -6 V6 L0 10 L-6 6 Z',    // a ward
];

function door(side) {
  const x0 = side < 0 ? X0 : CX; const x1 = side < 0 ? CX : X1;
  const w = x1 - x0;
  let slabs = '';
  // the door is built from fitted stone panels
  const rows = [SPRING - RI - 8, 300, 368, 440, 515, SILL];
  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r]; const y1 = rows[r + 1];
    const split = x0 + w * rnd(0.35, 0.65);
    slabs += `<path class="panel" d="M${x0 + 1} ${y0 + 1} H${split.toFixed(1)} L${(split + rnd(-6, 6)).toFixed(1)} ${y1 - 1} H${x0 + 1} Z M${split.toFixed(1)} ${y0 + 1} H${x1 - 1} V${y1 - 1} H${(split + rnd(-6, 6)).toFixed(1)} Z"/>`;
  }
  let runes = '';
  const seam = CX + side * 3;
  for (let k = 0; k < 5; k++) runes += `<path d="${runePath(seam, 250 + k * 72 + rnd(-10, 10), 5 + Math.floor(rnd(0, 3)), side < 0 ? Math.PI + rnd(-0.5, 0.5) : rnd(-0.5, 0.5))}"/>`;
  runes += `<path d="${runePath(x0 + w / 2, SPRING - 40, 7, Math.PI / 2)}"/>`;
  const glyphs = [0, 1, 2].map((k) => {
    const gx = x0 + w * (side < 0 ? 0.35 : 0.65) + rnd(-8, 8); const gy = 300 + k * 110 + rnd(-10, 10);
    return `<path transform="translate(${gx.toFixed(1)} ${gy.toFixed(1)})" d="${GLYPHS[Math.floor(rnd(0, GLYPHS.length))]}"/>`;
  }).join('');
  return `
    <g class="door door-${side < 0 ? 'left' : 'right'}">
      <rect x="${x0}" y="${SPRING - RI - 10}" width="${w}" height="${SILL - SPRING + RI + 10}" fill="url(#slab)"/>
      ${slabs}
      <g class="runes" filter="url(#runeGlow)">${runes}${glyphs}</g>
      <path class="seam" d="M${seam} ${SPRING - RI} V${SILL}"/>
    </g>`;
}

// ---------- the chain and padlock ----------

function chain(from, to, cls) {
  const [x0, y0] = from; const [x1, y1] = to;
  const len = Math.hypot(x1 - x0, y1 - y0); const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  const n = Math.floor(len / 9.5);
  let links = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 10;
    links += i % 2
      ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6.4" ry="1.6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="link-edge"/>`
      : `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6.4" ry="3.6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="link"/>`;
  }
  return `<g class="chain ${cls}">${links}</g>`;
}

function padlock() {
  const [x, y] = [CX, 476];
  return `
    <g class="padlock">
      <path class="shackle" d="M${x - 13} ${y} V${y - 17} A13 13 0 0 1 ${x + 13} ${y - 17} V${y}"/>
      <g class="lock-body">
        <rect x="${x - 24}" y="${y - 4}" width="48" height="44" rx="7" fill="url(#iron)" stroke="#16181c" stroke-width="2.2"/>
        <path d="M${x - 24} ${y + 6} H${x + 24} M${x - 24} ${y + 30} H${x + 24}" stroke="#16181c" stroke-width="1.4" opacity=".6"/>
        <circle cx="${x - 17}" cy="${y + 2}" r="1.8" fill="#9aa1ab"/><circle cx="${x + 17}" cy="${y + 2}" r="1.8" fill="#9aa1ab"/>
        <circle cx="${x - 17}" cy="${y + 34}" r="1.8" fill="#9aa1ab"/><circle cx="${x + 17}" cy="${y + 34}" r="1.8" fill="#9aa1ab"/>
        <circle cx="${x}" cy="${y + 18}" r="9" fill="none" class="lock-rune" filter="url(#runeGlow)"/>
        <circle cx="${x}" cy="${y + 15}" r="3.2" fill="#0b0c0f"/><path d="M${x - 2} ${y + 16} L${x - 3} ${y + 25} H${x + 3} L${x + 2} ${y + 16} Z" fill="#0b0c0f"/>
      </g>
    </g>`;
}

// ---------- the hall beyond ----------

function bookPattern(id, seed) {
  const r = rng(seed);
  const cols = ['#5e2a1d', '#3d2617', '#6d4a28', '#2b2c3c', '#4a1f22', '#355045', '#7a5a32', '#2e2018'];
  let x = 0; let spines = '';
  while (x < 40) {
    const w = 2 + r() * 3.5; const h = 12 + r() * 7;
    spines += `<rect x="${x.toFixed(2)}" y="${(22 - h).toFixed(2)}" width="${(w - 0.4).toFixed(2)}" height="${h.toFixed(2)}" fill="${cols[Math.floor(r() * cols.length)]}"/>`;
    if (r() < 0.4) spines += `<rect x="${x.toFixed(2)}" y="${(22 - h + 2).toFixed(2)}" width="${(w - 0.4).toFixed(2)}" height=".7" fill="#c9a253" opacity=".55"/>`;
    x += w;
  }
  return `<pattern id="${id}" width="40" height="24" patternUnits="userSpaceOnUse">
    <rect width="40" height="24" fill="#120c08"/>${spines}<rect y="22" width="40" height="2" fill="#2a1a10"/></pattern>`;
}

function lantern(x, y, s, k) {
  return `
    <g class="lantern" style="--d:${(k * 0.37).toFixed(2)}s">
      <circle cx="${x}" cy="${y + 4 * s}" r="${52 * s}" fill="url(#lampGlow)" class="lamp-glow"/>
      <path d="M${x} ${y - 30 * s} V${y - 12 * s}" stroke="#1b130c" stroke-width="${1.2 * s}"/>
      <path d="M${x - 7 * s} ${y - 12 * s} H${x + 7 * s} L${x + 9 * s} ${y + 10 * s} L${x} ${y + 18 * s} L${x - 9 * s} ${y + 10 * s} Z" fill="#ffd58a" stroke="#2a1a0e" stroke-width="${1.4 * s}"/>
      <path d="M${x - 3 * s} ${y - 12 * s} V${y + 12 * s} M${x + 3 * s} ${y - 12 * s} V${y + 12 * s}" stroke="#7a4a1c" stroke-width="${0.8 * s}"/>
    </g>`;
}

function hall() {
  if (HALL_IMAGE) {
    return `<image href="${HALL_IMAGE}" x="${X0}" y="${SPRING - RI}" width="${RI * 2}" height="${SILL - SPRING + RI}" preserveAspectRatio="xMidYMid slice"/>`;
  }
  const top = SPRING - RI; const VP = [CX, 432];
  const farL = 270; const farR = 330; const farTop = 348; const farBot = 522;
  let planks = '';
  for (let i = 0; i <= 10; i++) {
    const x = X0 + (i * (X1 - X0)) / 10; const t = (SILL - farBot) / (SILL - VP[1]);
    planks += `<path d="M${x.toFixed(1)} ${SILL} L${(x + (VP[0] - x) * t).toFixed(1)} ${farBot}"/>`;
  }
  return `
    <rect x="${X0}" y="${top}" width="${RI * 2}" height="${SILL - top}" fill="url(#hallAir)"/>
    <path d="M286 ${farTop - 4} V318 A14 14 0 0 1 314 318 V${farTop - 4} Z" fill="#33405a" opacity=".85"/>
    <path d="M300 304 V${farTop - 4} M286 326 H314" stroke="#141a26" stroke-width="1.4"/>
    <rect x="${farL}" y="${farTop}" width="${farR - farL}" height="${farBot - farTop}" fill="url(#booksFar)"/>
    <rect x="${farL}" y="${farTop}" width="${farR - farL}" height="${farBot - farTop}" fill="#0a0e18" opacity=".45"/>
    <polygon points="${P([[X0, top - 6], [farL, farTop], [farL, farBot], [X0, SILL]])}" fill="url(#booksL)"/>
    <polygon points="${P([[X0, top - 6], [farL, farTop], [farL, farBot], [X0, SILL]])}" fill="url(#shadeL)"/>
    <polygon points="${P([[X1, top - 6], [farR, farTop], [farR, farBot], [X1, SILL]])}" fill="url(#booksR)"/>
    <polygon points="${P([[X1, top - 6], [farR, farTop], [farR, farBot], [X1, SILL]])}" fill="url(#shadeR)"/>
    <polygon points="${P([[212, 300], [298, 380], [298, 392], [212, 316]])}" fill="#0a0d14"/>
    <path d="M222 318 l6 -3 M236 331 l6 -3 M250 344 l6 -3 M264 357 l6 -3 M278 370 l6 -3" stroke="#2a3346" stroke-width="1.2"/>
    <polygon points="${P([[X0, SILL], [X1, SILL], [farR, farBot], [farL, farBot]])}" fill="url(#floor)"/>
    <g stroke="#0c0f15" stroke-width=".9" opacity=".8">${planks}</g>
    <ellipse cx="342" cy="566" rx="34" ry="9" fill="#2c3448" opacity=".55"/>
    <rect x="${X0}" y="${top - 6}" width="9" height="${SILL - top + 6}" fill="#160e08"/>
    <rect x="${X1 - 9}" y="${top - 6}" width="9" height="${SILL - top + 6}" fill="#160e08"/>
    ${lantern(240, 330, 1, 0)}${lantern(358, 352, 1.08, 1)}${lantern(300, 404, 0.55, 2)}
    <rect x="${X0}" y="${top}" width="${RI * 2}" height="${SILL - top}" fill="url(#hallVignette)"/>`;
}

// ---------- assemble ----------

// The DM's tomes reuse this door, so it is drawn from the same seed every time.
export function gateSvg() {
  R = rng(1987);
  return `
  <svg class="gate-svg" viewBox="40 60 520 640" role="img" aria-label="A ruined stone archway. Its doors are cut with glowing runes and held shut by a chained padlock.">
    <defs>
      <clipPath id="opening"><path d="${OPENING}"/></clipPath>
      <linearGradient id="stoneFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8adb5"/><stop offset="1" stop-color="#6b7079"/></linearGradient>
      <linearGradient id="slab" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f3d50"/><stop offset="1" stop-color="#172030"/></linearGradient>
      <linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c727c"/><stop offset="1" stop-color="#2d3138"/></linearGradient>
      <linearGradient id="hallAir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2537"/><stop offset=".6" stop-color="#121826"/><stop offset="1" stop-color="#0b0e15"/></linearGradient>
      <linearGradient id="floor" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3a3c48"/><stop offset="1" stop-color="#1a1c25"/></linearGradient>
      <linearGradient id="shadeL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#05070c" stop-opacity=".25"/><stop offset="1" stop-color="#05070c" stop-opacity=".8"/></linearGradient>
      <linearGradient id="shadeR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#05070c" stop-opacity=".2"/><stop offset="1" stop-color="#05070c" stop-opacity=".8"/></linearGradient>
      <radialGradient id="lampGlow"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".75"/><stop offset=".35" stop-color="#ff9e3d" stop-opacity=".25"/><stop offset="1" stop-color="#ff9e3d" stop-opacity="0"/></radialGradient>
      <radialGradient id="hallVignette" cx=".5" cy=".55" r=".75"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
      <radialGradient id="doorLight" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#7fe8ff" stop-opacity=".5"/><stop offset="1" stop-color="#7fe8ff" stop-opacity="0"/></radialGradient>
      ${bookPattern('booksL', 11).replace('patternUnits', 'patternTransform="skewY(42) scale(.9)" patternUnits')}
      ${bookPattern('booksR', 23).replace('patternUnits', 'patternTransform="skewY(-42) scale(.9)" patternUnits')}
      ${bookPattern('booksFar', 37).replace('patternUnits', 'patternTransform="scale(.62)" patternUnits')}
      <filter id="runeGlow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="b1"/>
        <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="b2"/>
        <feMerge><feMergeNode in="b2"/><feMergeNode in="b1"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>

    <ellipse cx="300" cy="676" rx="290" ry="34" class="ground"/>
    <g class="shards">${shards()}</g>

    <g clip-path="url(#opening)">
      <g class="hall">${hall()}</g>
      ${door(-1)}${door(1)}
      <rect class="door-light" x="${X0}" y="${SPRING - RI}" width="${RI * 2}" height="${SILL - SPRING + RI}" fill="url(#doorLight)"/>
    </g>
    <path class="recess" d="${OPENING}"/>
    <path class="recess-glow" d="${OPENING}" filter="url(#runeGlow)"/>

    <g class="stones">${archStones()}${steps()}</g>
    ${moss()}

    ${chain([X0 + 6, 392], [CX, 470], 'chain-a')}${chain([X1 - 6, 392], [CX, 470], 'chain-b')}
    ${chain([X0 + 6, 556], [CX, 486], 'chain-c')}${chain([X1 - 6, 556], [CX, 486], 'chain-d')}
    ${padlock()}
  </svg>`;
}

// ---------- the scene ----------

const gate = document.getElementById('seal');
if (gate) {
  if (sessionStorage.getItem('artheria-entered') === 'yes') {
    gate.remove();
  } else {
    document.body.classList.add('sealed');
    document.getElementById('gateStage').innerHTML = gateSvg();
    const stopHum = sound.hum();
    const buttons = [...gate.querySelectorAll('button[data-enter]')];
    buttons[0]?.focus();

    gate.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Tab') return; // keep focus inside the dialog
      const i = buttons.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); buttons[buttons.length - 1].focus(); }
      else if (!ev.shiftKey && i === buttons.length - 1) { ev.preventDefault(); buttons[0].focus(); }
    });

    const black = document.createElement('div');
    black.className = 'gate-black';
    document.body.append(black);

    const at = (ms, fn) => setTimeout(fn, reduce.matches ? 0 : ms);

    gate.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-enter]');
      if (!b || gate.classList.contains('opening')) return;
      const explorer = b.dataset.enter === 'explorer';
      sessionStorage.setItem('artheria-entered', 'yes');
      gate.classList.add('opening');
      buttons.forEach((x) => { x.disabled = true; });

      if (reduce.matches) {
        stopHum(0.3);
        sound.unlock();
        setExplorer(explorer, { quiet: true });
        black.classList.add('on');
        toShelves();
        setTimeout(() => finish(explorer), 400);
        return;
      }

      // 1. the key turns and the shackle springs
      sound.unlock();
      gate.classList.add('unlocked');
      // 2. the lock and chains fall
      at(450, () => { gate.classList.add('dropped'); sound.lockDrop(0.45); });
      // 3. the doors grind apart
      at(1500, () => { gate.classList.add('parting'); sound.grind(2.6); stopHum(2.2); });
      // 4. into the hall
      at(4300, () => {
        const svg = gate.querySelector('svg');
        const stage = document.getElementById('gateStage');
        const box = svg.getBoundingClientRect(); const sb = stage.getBoundingClientRect();
        const vb = svg.viewBox.baseVal;
        const scale = Math.min(box.width / vb.width, box.height / vb.height);
        const ox = box.left - sb.left + (box.width - vb.width * scale) / 2 + (ZOOM_POINT[0] - vb.x) * scale;
        const oy = box.top - sb.top + (box.height - vb.height * scale) / 2 + (ZOOM_POINT[1] - vb.y) * scale;
        stage.style.transformOrigin = `${ox}px ${oy}px`;
        gate.classList.add('entering');
        sound.whoosh(2);
      });
      // 5. darkness, then the library
      at(5500, () => black.classList.add('on'));
      at(5600, toShelves);
      at(6500, () => { setExplorer(explorer, { quiet: true }); finish(explorer); });
    });

    function toShelves() {
      if (!location.hash || location.hash === '#' || location.hash === '#/') location.hash = '#/stories';
    }

    function finish(explorer) {
      gate.remove();
      document.body.classList.remove('sealed');
      document.getElementById('main')?.focus({ preventScroll: true });
      requestAnimationFrame(() => black.classList.remove('on'));
      setTimeout(() => black.remove(), 1400);
      if (explorer) setTimeout(() => sound.ignite(currentLight()), 500);
    }
  }
}
