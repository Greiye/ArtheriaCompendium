// The shelf in three dimensions. Every book and object on the shelves is built from
// primitives (boxes, cylinders, spheres, cones, tori and lathed profiles). One shared
// renderer draws each thing once into a still picture for the shelf; when something is
// taken down, a live view shows it turning in the light, to be rotated, zoomed and moved.
//
// Units are CSS pixels at shelf size: a book 13rem tall is 208 units tall.

import * as THREE from './vendor/three-0.160.0.module.js';
import { OrbitControls } from './vendor/three-0.160.0-OrbitControls.js';

const GILT = '#c9a253';
const DISPLAY = '"IM Fell English", "Iowan Old Style", Georgia, serif';

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- materials and textures ----------
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
const gold = () => mat('#c9a253', { metalness: 0.85, roughness: 0.32, emissive: '#2a1d06', emissiveIntensity: 0.4 });
const brass = () => mat('#a8843f', { metalness: 0.8, roughness: 0.4 });
const wood = (c = '#5a3a22') => mat(c, { roughness: 0.85 });
const paperMat = (c = '#e8d6a8') => mat(c, { roughness: 0.95 });

// Textures are drawn at PX canvas pixels per unit: four for the live view, so they
// stay sharp up close, and only as many as a shelf picture needs for the shelf.
let PX = 4;
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(w * PX)); c.height = Math.max(8, Math.round(h * PX));
  const g = c.getContext('2d'); g.scale(PX, PX); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function cloth(g, w, h, color) {
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  const sh = g.createLinearGradient(0, 0, w, 0);
  sh.addColorStop(0, 'rgba(0,0,0,.28)'); sh.addColorStop(0.35, 'rgba(255,255,255,.07)'); sh.addColorStop(1, 'rgba(0,0,0,.22)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.05; g.fillStyle = '#000';
  for (let y = 0; y < h; y += 1.5) g.fillRect(0, y, w, 0.5);
  g.globalAlpha = 1;
}
function diamond(g, x, y, s, color = GILT) {
  g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(0.6, s * 0.04);
  const d = (r) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); };
  d(s / 2); d(s / 4.4);
  g.beginPath(); g.arc(x, y, s * 0.06, 0, Math.PI * 2); g.fill(); g.restore();
}
function mark(g, x, y, s, symbol) {
  if (symbol && symbol.complete && symbol.naturalWidth) {
    const r = symbol.naturalWidth / symbol.naturalHeight;
    const hh = r < 1 ? s : s / r; const ww = hh * r;
    g.drawImage(symbol, x - ww / 2, y - hh / 2, ww, hh);
  } else diamond(g, x, y, s);
}
function wrap(g, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let line = '';
  for (const w of words) { const t = line ? `${line} ${w}` : w; if (line && g.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
function fitLines(g, text, maxW, maxH, size, min = 7) {
  for (let s = size; s >= min; s -= 0.5) {
    g.font = `${s}px ${DISPLAY}`;
    const lines = wrap(g, text, maxW);
    if (lines.length * s * 1.08 <= maxH && lines.every((l) => g.measureText(l).width <= maxW)) return { lines, s };
  }
  g.font = `${min}px ${DISPLAY}`;
  return { lines: wrap(g, text, maxW).slice(0, Math.max(1, Math.floor(maxH / (min * 1.08)))), s: min };
}
const pagesTexture = (w, h, vertical) => canvas(w, h, (g) => {
  g.fillStyle = '#efe3c4'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,95,55,.22)';
  if (vertical) for (let x = 0; x < w; x += 1.2) g.fillRect(x, 0, 0.45, h);
  else for (let y = 0; y < h; y += 1.2) g.fillRect(0, y, w, 0.45);
});

// ---------- the models ----------
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const sphere = (r, m, seg = 32) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m);
const lathe = (pts, m, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);
const at = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// A book standing upright: height H, thickness D, cover width W. The spine faces +z and
// the front cover +x, as a book stands on a shelf.
function book({ H, D, W, color, title = '', subtitle = '', kind = '', symbol = null, coverImage = null }) {
  const g = new THREE.Group();
  const b = Math.max(1.6, Math.min(3, D * 0.09)); // board thickness
  const inset = Math.min(4, W * 0.035);
  const front = coverImage
    ? (() => { const t = new THREE.Texture(coverImage); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; })()
    : canvas(W, H, (c) => {
      cloth(c, W, H, color);
      const m = Math.min(W, H) * 0.07;
      c.strokeStyle = GILT; c.lineWidth = 0.9; c.strokeRect(m, m, W - 2 * m, H - 2 * m);
      c.globalAlpha = 0.5; c.strokeRect(m - 2.2, m - 2.2, W - 2 * m + 4.4, H - 2 * m + 4.4); c.globalAlpha = 1;
      c.fillStyle = GILT; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      if (kind) { c.font = `italic ${Math.max(6, W * 0.06)}px ${DISPLAY}`; c.globalAlpha = 0.85; c.fillText(kind, W / 2, H * 0.22); c.globalAlpha = 1; }
      if (title) {
        const { lines, s } = fitLines(c, title, W - 4 * m, H * 0.34, W * 0.14);
        c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowOffsetY = 0.6;
        lines.forEach((l, i) => c.fillText(l, W / 2, H * 0.3 + s * (i + 0.9) * 1.08));
        c.shadowColor = 'transparent';
        if (subtitle) {
          c.font = `italic ${Math.max(5.5, W * 0.055)}px ${DISPLAY}`;
          wrap(c, subtitle, W - 5 * m).slice(0, 3).forEach((l, i) => c.fillText(l, W / 2, H * 0.3 + s * lines.length * 1.08 + 12 + i * W * 0.065));
        }
      }
      mark(c, W / 2, H * 0.76, Math.min(W * 0.34, H * 0.16), symbol);
    });
  const spine = canvas(D, H, (c) => {
    cloth(c, D, H, color);
    c.fillStyle = GILT;
    c.fillRect(0, 7, D, 0.9); c.fillRect(0, 9.5, D, 0.5); c.fillRect(0, H - 8, D, 0.9); c.fillRect(0, H - 10, D, 0.5);
    const ms = symbol ? Math.min(D * 0.75, 32) : Math.min(D * 0.5, 20);
    mark(c, D / 2, 14 + ms / 2, ms, symbol);
    if (title) {
      const top = 20 + ms; const avail = H - top - 16;
      c.save(); c.translate(D / 2, top); c.rotate(Math.PI / 2);
      let s = Math.min(D * 0.46, 17);
      c.font = `${s}px ${DISPLAY}`;
      let t = title;
      while (c.measureText(t).width > avail && t.length > 3) t = `${t.slice(0, -2).trimEnd()}…`;
      c.fillStyle = GILT; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowOffsetX = 0.5;
      c.fillText(t, 0, 0); c.restore();
    }
  });
  const plain = mat(color, { roughness: 0.82 });
  const frontM = mat('#ffffff', { map: front, roughness: coverImage ? 0.55 : 0.8 });
  const spineM = mat('#ffffff', { map: spine, roughness: 0.8 });
  const backM = mat('#ffffff', { map: canvas(W, H, (c) => cloth(c, W, H, color)), roughness: 0.82 });
  // boards: material order is +x, -x, +y, -y, +z, -z
  g.add(at(box(b, H, W, [frontM, plain, plain, plain, plain, plain]), D / 2 - b / 2, H / 2));
  g.add(at(box(b, H, W, [plain, backM, plain, plain, plain, plain]), -D / 2 + b / 2, H / 2));
  g.add(at(box(D, H, b * 1.2, [plain, plain, plain, plain, spineM, plain]), 0, H / 2, W / 2 - b * 0.6));
  const pd = W - b * 1.2 - inset; const ph = H - inset * 2;
  const edges = mat('#ffffff', { map: pagesTexture(D - 2 * b, ph, true), roughness: 0.95 });
  const tops = mat('#ffffff', { map: pagesTexture(pd, D - 2 * b, false), roughness: 0.95 });
  g.add(at(box(D - 2 * b, ph, pd, [tops, tops, tops, tops, edges, edges]), 0, H / 2, W / 2 - b * 1.2 - pd / 2));
  g.userData.kind = 'book';
  return g;
}

function statue(r, idol) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const [stone, shade] = pick(idol
    ? [['#c8a04a', '#7d5f22'], ['#d8d2c4', '#8f877a'], ['#3e3a44', '#1c1a20']]
    : [['#d8d2c4', '#8f877a'], ['#8a6a3a', '#4e3a1c'], ['#6f8f86', '#38534c'], ['#4a4950', '#222226']]);
  const h = 92 + Math.floor(r() * 30);
  const metal = idol && stone === '#c8a04a';
  const m = mat(stone, metal ? { metalness: 0.85, roughness: 0.3 } : { roughness: 0.7 });
  const dark = mat(shade, { roughness: 0.8 });
  const g = new THREE.Group();
  g.add(at(box(40, 9, 30, dark), 0, 4.5));
  g.add(at(box(34, 9, 25, m), 0, 13.5));
  const bodyH = h - 18 - 28;
  if (idol) {
    g.add(at(lathe([[0, 0], [8, 0], [9, bodyH * 0.35], [6, bodyH * 0.6], [11, bodyH * 0.8], [9, bodyH], [0, bodyH]], m), 0, 18));
    g.add(at(sphere(7, m), 0, 18 + bodyH + 7));
    const crown = cyl(5.5, 8, 7, gold(), 6); g.add(at(crown, 0, 18 + bodyH + 15));
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5, 8), gold()); const a = (i / 5) * Math.PI * 2; g.add(at(c, Math.cos(a) * 6.5, 18 + bodyH + 21, Math.sin(a) * 6.5)); }
  } else {
    g.add(at(lathe([[0, 0], [14, 0], [13, bodyH * 0.45], [10, bodyH * 0.8], [12, bodyH * 0.92], [6, bodyH], [0, bodyH]], m), 0, 18));
    g.add(at(cyl(3.6, 4.2, 6, m), 0, 18 + bodyH + 2));
    const head = sphere(8.5, m); head.scale.set(1, 1.15, 1); g.add(at(head, 0, 18 + bodyH + 12));
  }
  return g;
}

function relic(r) {
  const kind = ['chalice', 'orb', 'dagger', 'crystal'][Math.floor(r() * 4)];
  const g = new THREE.Group();
  if (kind === 'chalice') {
    g.add(lathe([[0, 0], [15, 0], [15, 2], [9, 5], [3, 9], [2.6, 26], [5, 30], [15, 40], [17, 56], [16, 56], [14, 42], [0, 34]], gold()));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; g.add(at(sphere(2.4, mat('#b8312a', { roughness: 0.2, metalness: 0.1, emissive: '#3a0606' }), 16), Math.cos(a) * 15.6, 46, Math.sin(a) * 15.6)); }
  } else if (kind === 'orb') {
    g.add(lathe([[0, 0], [14, 0], [14, 3], [9, 8], [8, 16], [12, 20], [0, 20]], gold()));
    g.add(at(sphere(15, mat('#7fb7ff', { roughness: 0.15, metalness: 0.1, emissive: '#2f62b8', emissiveIntensity: 0.9 })), 0, 34));
  } else if (kind === 'dagger') {
    g.add(at(box(26, 4, 12, wood()), 0, 2));
    g.add(at(cyl(2.2, 2.2, 13, wood('#3b2416')), 0, 10.5));
    g.add(at(sphere(3, mat('#3b6fb8', { roughness: 0.2, emissive: '#0c2244' })), 0, 4.5));
    g.add(at(box(22, 3.5, 5, gold()), 0, 18.5));
    const blade = new THREE.Mesh(new THREE.ConeGeometry(4.5, 40, 4), mat('#c9ced6', { metalness: 0.95, roughness: 0.18 }));
    blade.scale.set(1, 1, 0.28); blade.rotation.y = Math.PI / 4; g.add(at(blade, 0, 40));
  } else {
    g.add(at(cyl(15, 17, 10, wood('#4a3324'), 8), 0, 5));
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(13, 0), mat('#9fd8ff', { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.82, emissive: '#3a6fb0', emissiveIntensity: 0.7 }));
    c.scale.set(0.85, 2.3, 0.85); g.add(at(c, 0, 10 + 13 * 2.3 - 2));
  }
  g.userData.glow = true;
  return g;
}

function rolled(r, map) {
  const g = new THREE.Group();
  const h = map ? 80 : 70 + Math.floor(r() * 26);
  const tex = map ? canvas(70, h, (c) => {
    c.fillStyle = '#d9c79e'; c.fillRect(0, 0, 70, h);
    c.strokeStyle = '#7a9555'; c.lineWidth = 1.6;
    for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(0, 12 + k * 15); c.bezierCurveTo(20, 6 + k * 15, 45, 20 + k * 15, 70, 12 + k * 15); c.stroke(); }
    c.fillStyle = '#b8381f';
    for (let k = 0; k < 5; k++) { const x = 8 + r() * 54; const y = 10 + r() * (h - 20); c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 4, y + 3); c.lineTo(x - 4, y + 3); c.fill(); }
  }) : canvas(70, h, (c) => {
    c.fillStyle = '#e6d3a5'; c.fillRect(0, 0, 70, h);
    c.fillStyle = 'rgba(90,70,40,.18)'; for (let x = 0; x < 70; x += 2.5) c.fillRect(x, 0, 0.6, h);
  });
  const roll = map ? 11 : 10;
  g.add(at(cyl(roll, roll, h - 6, mat('#ffffff', { map: tex, roughness: 0.92 })), 0, h / 2));
  const cap = paperMat(map ? '#c4ae80' : '#cdb685');
  g.add(at(cyl(roll + 2, roll + 2, 3, cap), 0, 1.5));
  g.add(at(cyl(roll + 2, roll + 2, 3, cap), 0, h - 1.5));
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(roll + 0.6, 1.3, 10, 40), mat('#8e2b1f', { roughness: 0.6 }));
  ribbon.rotation.x = Math.PI / 2; g.add(at(ribbon, 0, map ? h - 12 : h / 2));
  const seal = cyl(4.2, 4.2, 1.6, mat('#8e2b1f', { roughness: 0.5 }), 20); seal.rotation.x = Math.PI / 2;
  g.add(at(seal, 0, map ? h - 12 : h / 2, roll + 1.2));
  return g;
}

function paper(r) {
  const w = 42; const h = 84;
  const geo = new THREE.PlaneGeometry(w, h, 12, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); const y = p.getY(i); p.setZ(i, Math.sin((x / w) * Math.PI) * 3 + (y < -h * 0.3 ? ((-h * 0.3 - y) ** 2) * 0.02 : 0)); }
  geo.computeVertexNormals();
  const tex = canvas(w, h, (c) => {
    c.fillStyle = '#ecdcb4'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(91,70,49,.7)'; c.lineWidth = 0.8;
    for (let k = 0; k < 8; k++) { c.beginPath(); c.moveTo(6, 14 + k * 8); c.quadraticCurveTo(14 + r() * 8, 12 + k * 8, 24 + r() * 12, 14 + k * 8); c.stroke(); }
    c.fillStyle = '#8e2b1f'; c.beginPath(); c.arc(w / 2, 6, 2.4, 0, Math.PI * 2); c.fill();
  });
  const sheet = new THREE.Mesh(geo, mat('#ffffff', { map: tex, roughness: 0.95, side: THREE.DoubleSide }));
  const g = new THREE.Group();
  sheet.rotation.x = -0.12; sheet.rotation.z = (r() * 14 - 7) * (Math.PI / 180);
  g.add(at(sheet, 0, h / 2 + 1, 0));
  g.add(at(box(30, 2, 12, wood('#4a3324')), 0, 1, -4));
  return g;
}

function jar(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const liquid = pick(['#5f7f3a', '#3a6f6a', '#7a4a6a', '#8a7a2a']);
  const g = new THREE.Group();
  g.add(at(cyl(20, 20, 66, mat('#cfe6e0', { transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })), 0, 34));
  g.add(at(cyl(18.5, 18.5, 44, mat(liquid, { transparent: true, opacity: 0.68, roughness: 0.2, depthWrite: false })), 0, 23));
  g.add(at(cyl(14, 15, 9, wood()), 0, 71.5));
  g.add(at(cyl(16, 16, 2, wood('#3b2416')), 0, 67));
  const dark = mat('#2a2016', { roughness: 0.7 });
  const kind = Math.floor(r() * 3);
  if (kind === 0) {
    const s = sphere(8, mat('#e8d7b8', { roughness: 0.6 })); s.scale.set(1, 1.1, 0.95); g.add(at(s, 0, 30));
    g.add(at(sphere(1.8, dark, 12), -3, 31, 7.2)); g.add(at(sphere(1.8, dark, 12), 3, 31, 7.2));
  } else if (kind === 1) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(8, 2.6, 12, 30, Math.PI * 1.5), dark); t.rotation.z = 0.6; g.add(at(t, 0, 28));
    g.add(at(sphere(3.4, dark, 16), 7, 33));
  } else {
    for (let k = 0; k < 3; k++) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-6 + k * 6, 6, 0), new THREE.Vector3(-8 + k * 7, 20, 4), new THREE.Vector3(-3 + k * 5, 34, -3), new THREE.Vector3(-6 + k * 6, 40, 2)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.6 - k * 0.2, 8), dark));
    }
  }
  return g;
}

// Books lying flat, one on another, spines toward you.
function stack(r, CLOTH) {
  const g = new THREE.Group(); let y = 0;
  for (let k = 0; k < 4; k++) {
    const len = 78 - r() * 14; const t = 13; const d = 52 - r() * 8;
    const flat = book({ H: len, D: t, W: d, color: CLOTH[Math.floor(r() * CLOTH.length)][0] });
    // turned on its side: the book's height runs along x, its thickness up
    flat.rotation.z = Math.PI / 2;
    const slide = new THREE.Group(); slide.add(flat);
    flat.position.set(len / 2 + (r() - 0.5) * 8, t / 2 + y, 0);
    slide.rotation.y = (r() - 0.5) * 0.2;
    g.add(slide); y += t;
  }
  g.userData.kind = 'stack';
  return g;
}

function candle() {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [15, 0], [15, 2], [8, 5], [7, 10], [9, 12], [0, 12]], brass()));
  g.add(at(cyl(6, 6, 40, mat('#efe3c4', { roughness: 0.9 })), 0, 32));
  g.add(at(cyl(0.6, 0.6, 3, mat('#222')), 0, 53));
  const flame = sphere(3, mat('#ffcf6a', { emissive: '#ffb03a', emissiveIntensity: 2.2, roughness: 1 }), 16);
  flame.scale.set(1, 2.1, 1); g.add(at(flame, 0, 59));
  g.userData.flame = true;
  return g;
}

function pot() {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [10, 0], [17, 8], [20, 22], [16, 38], [9, 44], [9, 50], [11, 52], [0, 52]], mat('#8a5a36', { roughness: 0.85 })));
  const band = new THREE.Mesh(new THREE.TorusGeometry(19.6, 0.9, 8, 48), gold()); band.rotation.x = Math.PI / 2; g.add(at(band, 0, 24));
  return g;
}

// Build the model for a shelf item (or filler). `env` carries the loaded pictures.
export function buildModel(it, env) {
  const { CLOTH, hash, symbolImage, coverImage, phone } = env;
  PX = env.px || 4;
  if (it.filler) {
    const r = rng(it.seed);
    if (it.shape === 'stack') return stack(r, CLOTH);
    if (it.shape === 'candle') return candle();
    if (it.shape === 'pot') return pot();
    const d = 14 + Math.floor(r() * 26); const hgt = (11 + r() * 3.5) * 16;
    return book({ H: hgt, D: d, W: hgt * 0.68, color: CLOTH[Math.floor(r() * CLOTH.length)][0] });
  }
  const r = rng(hash(it.key));
  if (it.shape === 'featured') {
    return book({ H: 236, D: 34, W: 160, color: it.cover?.base || '#2b2440', title: it.title, kind: it.external === false ? it.label : 'A rare book', coverImage: coverImage(it.cover?.image) });
  }
  if (it.shape === 'book') {
    const [color] = CLOTH[hash(it.key) % CLOTH.length];
    const depth = Math.round(Math.min(60, Math.max(18, 10 + Math.sqrt(it.words || 400) / 2.2)));
    const H = (phone ? 11 : 13 + (hash(`${it.key}h`) % 5) * 0.55) * 16;
    return book({ H, D: depth, W: Math.round(H * 0.68), color, title: it.title, subtitle: it.subtitle, kind: (it.label || '').split(',')[0], symbol: symbolImage(it.symbol) });
  }
  switch (it.shape) {
    case 'statue': return statue(r, false);
    case 'idol': return statue(r, true);
    case 'relic': return relic(r);
    case 'scroll': return rolled(r, false);
    case 'map': return rolled(r, true);
    case 'paper': return paper(r);
    case 'jar': return jar(r);
    default: return book({ H: 200, D: 30, W: 136, color: CLOTH[0][0], title: it.title });
  }
}

function lights(scene) {
  scene.add(new THREE.HemisphereLight('#fff1d6', '#2a1a10', 1.25));
  const key = new THREE.DirectionalLight('#ffe2b0', 2.4); key.position.set(-1.2, 1.6, 2.2); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fb8ff', 0.7); rim.position.set(1.5, 0.8, -2); scene.add(rim);
  const fill = new THREE.DirectionalLight('#ffd9a0', 0.5); fill.position.set(2, -0.4, 1.5); scene.add(fill);
}

function dispose(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); }
  });
}

// ---------- still pictures for the shelf ----------
// One renderer for the whole visit to the site, however often the shelf is opened (a
// browser allows only a handful of WebGL contexts). Each picture is kept as a small PNG
// blob, not a data URL, and only the most recent CACHE of them are kept; older ones are
// let go, and drawn again if they come back.
const CACHE = 220;
let studio = null;
export function createStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(); lights(scene);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  cam.position.set(0, 0, 500); cam.lookAt(0, 0, 0);
  const dpr = Math.min(2, devicePixelRatio || 1);
  const texPx = Math.min(3, dpr * 1.25);
  const cache = new Map(); // key -> { w, h, glow, flame, url, ready }

  // How a thing faces you on the shelf: books spine out, turned a little to show the
  // front board; a rare book face out; everything else a quarter turn, seen from above.
  const pose = (it, model) => {
    const kind = model.userData.kind;
    if (it.shape === 'featured') model.rotation.y = -Math.PI / 2 + 0.32;
    else if (kind === 'book') model.rotation.y = 0.17;
    else if (kind === 'stack') model.rotation.y = 0.15;
    else model.rotation.y = 0.5;
    const tilt = new THREE.Group(); tilt.add(model); tilt.rotation.x = 0.1;
    return tilt;
  };

  studio = {
    // Draws the thing now (its size is known at once); the PNG is ready a moment later.
    picture(key, it, env) {
      const hit = cache.get(key);
      if (hit) { cache.delete(key); cache.set(key, hit); return hit; } // most recently used last
      const model = buildModel(it, { ...env, px: texPx });
      const holder = pose(it, model);
      scene.add(holder); holder.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(holder);
      const pad = 3;
      const w = Math.ceil(bb.max.x - bb.min.x + pad * 2); const h = Math.ceil(bb.max.y - bb.min.y + pad * 2);
      cam.left = bb.min.x - pad; cam.right = bb.min.x - pad + w; cam.bottom = bb.min.y - pad; cam.top = bb.min.y - pad + h;
      cam.updateProjectionMatrix();
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      renderer.render(scene, cam);
      scene.remove(holder); dispose(holder);
      const out = { w, h, glow: !!model.userData.glow, flame: !!model.userData.flame, url: null };
      out.ready = new Promise((done) => renderer.domElement.toBlob((blob) => {
        out.url = blob ? URL.createObjectURL(blob) : ''; done(out.url);
      }, 'image/png'));
      cache.set(key, out);
      return out;
    },
    // Fill in the pictures of everything just put on the page.
    hydrate(root) {
      for (const img of root.querySelectorAll('img[data-pic]:not([src])')) {
        const pic = cache.get(img.dataset.pic);
        if (pic) pic.ready.then((url) => { if (url) img.src = url; });
      }
    },
    // Let go of the oldest pictures beyond the cache's size (those on show stay drawn).
    trim() {
      for (const [key, pic] of cache) {
        if (cache.size <= CACHE) break;
        cache.delete(key);
        pic.ready.then((url) => { if (url) setTimeout(() => URL.revokeObjectURL(url), 5000); });
      }
    },
  };
  return studio;
}

// ---------- the live view in the pop-out ----------
export function createViewer(canvasEl, it, env) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene(); lights(scene);
  const model = buildModel(it, { ...env, px: env.phone ? 3 : 4 });
  const holder = new THREE.Group(); holder.add(model); scene.add(holder);
  // turn it so it first faces you the way it reads best: books by the front cover
  if (model.userData.kind === 'book' && !(it.filler && it.shape === 'stack')) model.rotation.y = -Math.PI / 2 + 0.45;
  else model.rotation.y = 0.4;
  holder.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(holder);
  const center = bb.getCenter(new THREE.Vector3());
  holder.position.sub(center);
  const radius = bb.getSize(new THREE.Vector3()).length() / 2;

  // The camera never comes close enough to cut the model off: `fit` is the distance at
  // which its whole bounding sphere shows across the narrower of the two directions.
  const FOV = 32;
  const cam = new THREE.PerspectiveCamera(FOV, 1, 1, radius * 40);
  let fit = 0;
  const fitFor = (aspect) => {
    const v = THREE.MathUtils.degToRad(FOV) / 2;
    const h = Math.atan(Math.tan(v) * aspect);
    return (radius / Math.sin(Math.min(v, h))) * 1.08;
  };
  fit = fitFor(1);
  cam.position.set(0, radius * 0.18, fit).setLength(fit);

  if (model.userData.flame || model.userData.glow) {
    const glow = new THREE.PointLight(model.userData.flame ? '#ffb347' : '#8fc4ff', 1.6, radius * 6, 1.2);
    glow.position.set(0, radius * 0.6, radius * 0.6); scene.add(glow);
  }

  // Drag (or press and hold) to turn it, pinch or scroll to zoom, two fingers (or the
  // right mouse button) to move it about.
  const controls = new OrbitControls(cam, canvasEl);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.9; controls.zoomSpeed = 0.9; controls.panSpeed = 0.9;
  controls.minDistance = fit; controls.maxDistance = fit * 2.6;
  controls.screenSpacePanning = true;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // It turns slowly on its own the whole time it is out, pausing while a hand holds it
  // and turning again a moment after it is let go.
  controls.autoRotate = !still; controls.autoRotateSpeed = 1.6;
  let spinTimer = 0;
  controls.addEventListener('start', () => { clearTimeout(spinTimer); controls.autoRotate = false; });
  controls.addEventListener('end', () => { clearTimeout(spinTimer); if (!still) spinTimer = setTimeout(() => { controls.autoRotate = true; wake(); }, 1500); });
  // Moving it about never takes it out of view: the centre stays near the model, and the
  // nearest the camera may come grows with how far it has been moved.
  const keepInView = () => {
    const t = controls.target;
    if (t.length() > radius * 0.45) t.setLength(radius * 0.45);
    controls.minDistance = fit * (1 + t.length() / radius);
    const off = cam.position.clone().sub(t);
    if (off.length() < controls.minDistance) cam.position.copy(t).add(off.setLength(controls.minDistance));
  };

  // Drawn only while something moves: while it spins on its own, while a hand turns it,
  // and while it glides to rest. Otherwise the loop sleeps, and so does the GPU.
  let raf = 0; let alive = true; let visible = true;
  const size = () => {
    const w = canvasEl.clientWidth; const h = canvasEl.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    fit = fitFor(cam.aspect); controls.maxDistance = fit * 2.6; keepInView(); wake();
  };
  const tick = () => {
    raf = 0;
    if (!alive || !visible) return;
    const moved = controls.update();
    keepInView();
    renderer.render(scene, cam);
    // controls.update() fires 'change', which may already have asked for the next frame:
    // only ever one frame in waiting, or the loops would multiply every frame
    if ((moved || controls.autoRotate) && !raf) raf = requestAnimationFrame(tick);
  };
  function wake() { if (alive && !raf) raf = requestAnimationFrame(tick); }
  controls.addEventListener('change', wake);
  const onVis = () => { visible = !document.hidden; if (visible) wake(); };
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(size); ro.observe(canvasEl); size(); wake();
  return {
    destroy() {
      alive = false; clearTimeout(spinTimer); cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      document.removeEventListener('visibilitychange', onVis);
      dispose(scene); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
