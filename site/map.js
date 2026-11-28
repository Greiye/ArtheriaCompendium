// The map of the lore: every entry is a place, and roads join entries that name each other.
// Drawn like a medieval road map on vellum — green roads, red-roofed buildings, ink labels.

const SYMBOL = {
  places: 'castle', peoples: 'hamlet', characters: 'house', groups: 'tower', gods: 'church',
  creatures: 'lair', artifacts: 'shrine', history: 'stone', concepts: 'well',
};

// Each symbol is drawn standing on y = 0, about 24 units wide.
const SYMBOL_DEFS = `
  <symbol id="sym-castle" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-14 0 V-16 H-9 V-20 H-6 V-16 H-3 V-12 H3 V-16 H6 V-20 H9 V-16 H14 V0 Z"/>
    <path class="wall" d="M-14 -16 V-22 H-12 V-20 H-10 V-22 H-8 V-16 M8 -16 V-22 H10 V-20 H12 V-22 H14 V-16"/>
    <path class="roof" d="M-3 -12 L0 -26 L3 -12 Z"/><path class="ink" d="M0 -26 V-30"/>
    <path class="door" d="M-2.6 0 V-5 A2.6 2.6 0 0 1 2.6 -5 V0 Z"/>
    <circle class="door" cx="-9" cy="-9" r="1.4"/><circle class="door" cx="9" cy="-9" r="1.4"/>
  </symbol>
  <symbol id="sym-church" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-12 0 V-9 H5 V0 Z"/><path class="roof" d="M-13 -9 L-9 -15 H6 L8 -9 Z"/>
    <path class="wall" d="M5 0 V-16 H11 V0 Z"/><path class="roof" d="M4 -16 L8 -27 L12 -16 Z"/>
    <path class="ink" d="M8 -27 V-32 M6 -30 H10"/><path class="door" d="M-7 0 V-4 H-4 V0 Z"/>
  </symbol>
  <symbol id="sym-house" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-10 0 V-9 H10 V0 Z"/><path class="roof" d="M-12 -9 L-7 -17 H7 L12 -9 Z"/>
    <path class="door" d="M-2 0 V-5 H2 V0 Z"/><path class="ink" d="M-7 -5 h3 M4 -5 h3"/>
  </symbol>
  <symbol id="sym-hamlet" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-15 0 V-7 H-2 V0 Z"/><path class="roof" d="M-16 -7 L-12 -13 H-5 L-1 -7 Z"/>
    <path class="wall" d="M1 0 V-10 H15 V0 Z"/><path class="roof" d="M0 -10 L4 -17 H12 L16 -10 Z"/>
    <path class="door" d="M-10 0 V-3 H-8 V0 Z M7 0 V-4 H9 V0 Z"/>
  </symbol>
  <symbol id="sym-tower" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-6 0 V-20 H6 V0 Z"/><path class="roof" d="M-8 -20 L0 -31 L8 -20 Z"/>
    <path class="door" d="M-2 0 V-5 A2 2 0 0 1 2 -5 V0 Z"/><path class="ink" d="M-2 -13 V-10 M2 -13 V-10"/>
    <path class="flag" d="M0 -31 V-36 L5 -34.5 L0 -33"/>
  </symbol>
  <symbol id="sym-lair" viewBox="-16 -30 32 32" overflow="visible">
    <path class="hill" d="M-16 0 Q-10 -18 0 -19 Q11 -18 16 0 Z"/>
    <path class="cave" d="M-5 0 Q-5 -9 0 -9 Q5 -9 5 0 Z"/>
    <path class="ink" d="M-11 -7 l2 -2 M9 -9 l2 2 M-3 -15 l2 -1"/>
    <path class="flag" d="M6 -17 V-26 L11 -24 L6 -22"/>
  </symbol>
  <symbol id="sym-shrine" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-9 0 V-10 H9 V0 Z"/><path class="roof" d="M-10 -10 A10 9 0 0 1 10 -10 Z"/>
    <path class="ink" d="M0 -19 V-24"/><circle class="roof" cx="0" cy="-25" r="1.6"/>
    <path class="door" d="M-2.5 0 V-5 A2.5 2.5 0 0 1 2.5 -5 V0 Z"/><path class="ink" d="M-6 0 V-10 M6 0 V-10"/>
  </symbol>
  <symbol id="sym-stone" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-6 0 L-5 -18 Q0 -21 5 -18 L6 0 Z"/><path class="ink" d="M-2 -12 l3 2 M-1 -6 l2 -1"/>
    <path class="ink" d="M9 0 V-26"/><path class="flag" d="M9 -26 L17 -23 L9 -20"/>
  </symbol>
  <symbol id="sym-well" viewBox="-16 -30 32 32" overflow="visible">
    <path class="wall" d="M-8 0 V-6 H8 V0 Z"/><path class="ink" d="M-7 -6 V-15 M7 -6 V-15 M-7 -11 H7"/>
    <path class="roof" d="M-10 -14 L0 -21 L10 -14 Z"/><path class="ink" d="M0 -11 V-7"/>
  </symbol>`;

// Styles from the page don't reach inside <use> copies, so the inks are written onto the shapes.
const INKS = {
  wall: 'fill="#f1ead3" stroke="#3d2c1c" stroke-width="1.1" stroke-linejoin="round"',
  roof: 'fill="#c43f27" stroke="#3d2c1c" stroke-width="1" stroke-linejoin="round"',
  door: 'fill="#3d2c1c"',
  ink: 'fill="none" stroke="#3d2c1c" stroke-width="1.1" stroke-linecap="round"',
  flag: 'fill="#c43f27" stroke="#3d2c1c" stroke-width=".9"',
  hill: 'fill="#b9b48a" stroke="#3d2c1c" stroke-width="1.1"',
  cave: 'fill="#3d2c1c"',
};
const INKED_DEFS = SYMBOL_DEFS.replace(/class="(\w+)"/g, (m, c) => INKS[c] || m);

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const href = (id) => `#/e/${id}`;

export async function mapView(main, get) {
  const g = await get('graph.json');
  const catName = Object.fromEntries(g.categories.map((c) => [c.id, c.name]));

  // roads, gently bowed like hand-drawn tracks
  const roads = g.links.map((l, i) => {
    const a = g.nodes[l.s]; const b = g.nodes[l.t];
    const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
    const dx = b.x - a.x; const dy = b.y - a.y; const bend = ((i * 7919) % 2 ? 1 : -1) * 0.12;
    const d = `M${a.x} ${a.y} Q${(mx - dy * bend).toFixed(1)} ${(my + dx * bend).toFixed(1)} ${b.x} ${b.y}`;
    return `<path class="road w${l.w}" data-s="${l.s}" data-t="${l.t}" d="${d}"/>`;
  }).join('');

  // the realm's name, boxed in red ink in the corner as on old road maps
  const regions = `<g class="region" transform="translate(110 46)">
      <rect x="-70" y="-19" width="140" height="32" rx="2"/><rect class="inner" x="-66" y="-15" width="132" height="24"/>
      <text y="4" style="font-size:20px">Artheria</text></g>`;

  const sites = g.nodes.map((n, i) => {
    const s = 0.85 + (Math.min(n.degree, 30) / 30) * 0.95 * (n.kind === 'continent' ? 1.2 : 1);
    const big = n.degree >= 12;
    return `<a class="site${big ? ' big' : ''}" data-i="${i}" data-cat="${n.category}" href="${href(n.id)}" aria-label="${esc(n.name)}, ${esc(catName[n.category])}">
      <use href="#sym-${SYMBOL[n.category]}" x="${(n.x - 16 * s).toFixed(1)}" y="${(n.y - 26 * s).toFixed(1)}" width="${32 * s}" height="${32 * s}"/>
      <text x="${n.x}" y="${(n.y + 6 + 11 * s).toFixed(1)}" style="font-size:${(10.5 + Math.min(n.degree, 30) * 0.12).toFixed(1)}px">${esc(n.name)}</text>
    </a>`;
  }).join('');

  main.innerHTML = `
    <article class="map-page">
      <header class="map-head page">
        <h1>The map of the lore</h1>
        <p class="kind">Every entry is a place on this map. Roads join entries that name each other, and the busiest crossroads are written in red. Drag to travel, scroll or pinch to look closer, and choose a place to visit it.</p>
      </header>
      <div class="map-frame" id="mapFrame">
        <svg class="map-svg" id="mapSvg" role="group" aria-label="Map of the lore, ${g.nodes.length} places and ${g.links.length} roads">
          <defs>${INKED_DEFS}</defs>
          <g id="vp">
            <g class="roads">${roads}</g>
            <g class="regions">${regions}</g>
            <g class="sites">${sites}</g>
          </g>
        </svg>
        <div class="map-tools">
          <form class="map-find" id="mapFind" role="search">
            <label for="mapQ" class="visually-hidden">Find a place on the map</label>
            <input id="mapQ" list="mapNames" placeholder="Find a place" autocomplete="off">
            <datalist id="mapNames">${g.nodes.map((n) => `<option value="${esc(n.name)}">`).join('')}</datalist>
          </form>
          <div class="map-zoom">
            <button type="button" data-zoom="in" aria-label="Look closer">+</button>
            <button type="button" data-zoom="out" aria-label="Look further out">−</button>
            <button type="button" data-zoom="fit">Whole map</button>
          </div>
        </div>
        <fieldset class="map-key">
          <legend><button type="button" class="key-toggle" aria-expanded="false">Key</button></legend>
          ${g.categories.map((c) => `
            <label><input type="checkbox" checked data-cat="${c.id}">
              <svg viewBox="-16 -34 32 36" aria-hidden="true"><use href="#sym-${SYMBOL[c.id]}" x="-16" y="-30" width="32" height="32"/></svg>${esc(c.name)}</label>`).join('')}
        </fieldset>
        <div class="map-tip" id="mapTip" hidden></div>
      </div>
    </article>`;

  const frame = document.getElementById('mapFrame');
  const svg = document.getElementById('mapSvg');
  const vp = document.getElementById('vp');
  const tip = document.getElementById('mapTip');
  const view = { k: 1, x: 0, y: 0 };
  const apply = () => vp.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
  const clampK = (k) => Math.max(0.25, Math.min(4, k));
  const fit = () => {
    const r = svg.getBoundingClientRect();
    view.k = clampK(Math.min(r.width / g.width, r.height / g.height) * 0.96);
    view.x = (r.width - g.width * view.k) / 2; view.y = (r.height - g.height * view.k) / 2;
    apply();
  };
  const zoomAt = (px, py, factor) => {
    const k = clampK(view.k * factor); const f = k / view.k;
    view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.k = k; apply();
  };
  fit();
  addEventListener('resize', fit, { once: true });

  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    zoomAt(ev.clientX - r.left, ev.clientY - r.top, Math.exp(-ev.deltaY * 0.0015));
  }, { passive: false });

  // drag to pan, two fingers to pinch
  const pts = new Map(); let moved = 0; let pinch = null;
  svg.addEventListener('pointerdown', (ev) => {
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); moved = 0;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
  });
  svg.addEventListener('pointermove', (ev) => {
    const p = pts.get(ev.pointerId); if (!p) return;
    const dx = ev.clientX - p.x; const dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = svg.getBoundingClientRect();
      zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d / pinch.d); pinch.d = d; moved += 10;
      return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) { svg.setPointerCapture(ev.pointerId); svg.classList.add('panning'); view.x += dx; view.y += dy; apply(); }
  });
  const end = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) svg.classList.remove('panning'); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.addEventListener('click', (ev) => { if (moved > 4) { ev.preventDefault(); ev.stopPropagation(); } }, true);

  // light up a place and the roads leading from it
  const siteEls = [...svg.querySelectorAll('.site')];
  const roadEls = [...svg.querySelectorAll('.road')];
  const neighbours = g.nodes.map(() => new Set());
  g.links.forEach((l) => { neighbours[l.s].add(l.t); neighbours[l.t].add(l.s); });
  const focus = (i, ev) => {
    frame.classList.toggle('focusing', i !== null);
    siteEls.forEach((el, k) => el.classList.toggle('lit', i !== null && (k === i || neighbours[i].has(k))));
    roadEls.forEach((el) => el.classList.toggle('lit', i !== null && (Number(el.dataset.s) === i || Number(el.dataset.t) === i)));
    if (i === null) { tip.hidden = true; return; }
    const n = g.nodes[i];
    tip.innerHTML = `<strong>${esc(n.name)}</strong><span>${esc(catName[n.category])}, ${n.degree} ${n.degree === 1 ? 'road' : 'roads'}</span>${n.summary ? `<p>${esc(n.summary)}${n.summary.length >= 180 ? '…' : ''}</p>` : ''}`;
    tip.hidden = false;
    const fr = frame.getBoundingClientRect();
    const anchor = ev && ev.clientX !== undefined ? { x: ev.clientX, y: ev.clientY } : (() => { const r = siteEls[i].getBoundingClientRect(); return { x: r.right, y: r.top }; })();
    const left = Math.min(anchor.x - fr.left + 16, fr.width - 300); const top = Math.min(anchor.y - fr.top + 16, fr.height - 140);
    tip.style.left = `${Math.max(8, left)}px`; tip.style.top = `${Math.max(8, top)}px`;
  };
  siteEls.forEach((el, i) => {
    el.addEventListener('pointerenter', (ev) => { if (!pts.size) focus(i, ev); });
    el.addEventListener('pointerleave', () => focus(null));
    el.addEventListener('focus', () => focus(i));
    el.addEventListener('blur', () => focus(null));
  });

  // the key doubles as a filter
  frame.querySelectorAll('.map-key input').forEach((box) => box.addEventListener('change', () => {
    const hidden = new Set([...frame.querySelectorAll('.map-key input')].filter((b) => !b.checked).map((b) => b.dataset.cat));
    siteEls.forEach((el) => el.classList.toggle('hidden', hidden.has(el.dataset.cat)));
    roadEls.forEach((el) => el.classList.toggle('hidden', hidden.has(g.nodes[el.dataset.s].category) || hidden.has(g.nodes[el.dataset.t].category)));
  }));

  const keyBtn = frame.querySelector('.key-toggle');
  keyBtn.addEventListener('click', () => {
    const open = frame.querySelector('.map-key').classList.toggle('open');
    keyBtn.setAttribute('aria-expanded', String(open));
  });

  frame.querySelector('.map-zoom').addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const r = svg.getBoundingClientRect();
    if (b.dataset.zoom === 'fit') fit(); else zoomAt(r.width / 2, r.height / 2, b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4);
  });

  document.getElementById('mapFind').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = document.getElementById('mapQ').value.trim().toLowerCase(); if (!q) return;
    const i = g.nodes.findIndex((n) => n.name.toLowerCase() === q);
    const j = i >= 0 ? i : g.nodes.findIndex((n) => n.name.toLowerCase().includes(q));
    if (j < 0) { document.getElementById('mapQ').setCustomValidity('No place by that name on this map'); document.getElementById('mapQ').reportValidity(); return; }
    document.getElementById('mapQ').setCustomValidity('');
    const n = g.nodes[j]; const r = svg.getBoundingClientRect();
    view.k = 2; view.x = r.width / 2 - n.x * view.k; view.y = r.height / 2 - n.y * view.k; apply();
    siteEls[j].classList.add('found'); setTimeout(() => siteEls[j].classList.remove('found'), 2400);
    siteEls[j].focus({ preventScroll: true });
  });
  document.getElementById('mapQ').addEventListener('input', (ev) => ev.target.setCustomValidity(''));
}
