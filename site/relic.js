// The document viewer: lore documents that can only be read a certain way. A note in
// the lore repo with a `medium` property and "## Page" sections is shown here, one page
// at a time, read the way its medium allows:
//   stone  carved tablets: a raking light from the pointer, and charcoal rubbing
//   water  water-ink, shown only below the surface; lower the page in
//   mud    the same, in warm blood-red mud, the letters rising pale
//   light  moth-ink on black paper, shown only inside your light
//   sun    sun-ink, shown only where sunlight falls between swaying leaf shadows
//   burn   an old script that burns away into the Common text beneath
//   cloth  a banner rippling in the wind; send it a gust
// Everything works in every browser. The text stays real HTML wherever it can (the
// burn's old script is drawn on a canvas over the real Common text), and the entry
// page keeps a plain transcription below for search and screen readers.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const HINT = {
  stone: coarse ? 'Drag across the stone to rake light over it, or switch to charcoal and rub.' : 'Move your light across the stone to raise the letters, or take the charcoal and rub.',
  water: 'Written in water-ink: it shows only under water. Lower the page in.',
  mud: 'It shows only sunk in the mire. Lower the bark into the red mud.',
  light: coarse ? 'Moth-ink on black paper: drag your light over the page.' : 'Moth-ink on black paper: hold your light over the page.',
  sun: 'Sun-ink: the words show only where the sunlight falls between the leaves.',
  burn: 'Written in Infernling script. Set it alight to read what lies beneath.',
  cloth: 'A banner in the wind. Send it a gust.',
};

// ---------- sound: a few synthesised noises, following the site's sound switch ----------
let actx = null;
function noiseHit({ dur = 0.2, freq = 600, q = 1, gain = 0.25, type = 'bandpass' } = {}) {
  try { if (localStorage.getItem('artheria-sound') === 'off') return; } catch { /* no storage */ }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  actx = actx || new AC(); if (actx.state === 'suspended') actx.resume();
  const c = actx; const t = c.currentTime + 0.005;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(c.destination); src.start(t); src.stop(t + dur);
}
const knock = () => noiseHit({ dur: 0.12, freq: 220, q: 0.8, gain: 0.5, type: 'lowpass' });
const scratch = () => noiseHit({ dur: 0.09, freq: 2600, q: 0.6, gain: 0.05 });
const splash = () => noiseHit({ dur: 0.5, freq: 900, q: 0.4, gain: 0.18 });
const squelch = () => noiseHit({ dur: 0.45, freq: 260, q: 2.2, gain: 0.35, type: 'lowpass' });
const whoosh = () => noiseHit({ dur: 1.1, freq: 500, q: 0.3, gain: 0.22, type: 'lowpass' });
const crackle = () => noiseHit({ dur: 0.07, freq: 3200, q: 3, gain: 0.07 });

// ---------- the viewer ----------
export function mount(root, doc, name, esc) {
  const pages = doc.pages || [];
  let at = 0; let stop = null;
  root.innerHTML = `
    <div class="relic-bar">
      <p class="relic-hint">${esc(HINT[doc.medium] || '')}</p>
      <div class="relic-tools" id="relicTools"></div>
      ${pages.length > 1 ? `<div class="relic-tabs" role="tablist" aria-label="Pages">${pages.map((p, i) => `<button type="button" role="tab" data-page="${i}" aria-selected="${i === 0}">${esc(p.title || `Page ${i + 1}`)}</button>`).join('')}</div>` : ''}
    </div>
    <div class="relic-stage medium-${esc(doc.medium)}" id="relicStage"></div>`;
  const stage = root.querySelector('#relicStage'); const tools = root.querySelector('#relicTools');
  const show = (i) => {
    at = i; stop?.(); stage.innerHTML = ''; tools.innerHTML = '';
    root.querySelectorAll('[data-page]').forEach((b) => b.setAttribute('aria-selected', String(Number(b.dataset.page) === i)));
    const fn = MEDIA[doc.medium] || MEDIA.light;
    stop = fn(stage, pages[i], tools, doc, esc) || null;
  };
  root.addEventListener('click', (ev) => { const b = ev.target.closest('[data-page]'); if (b && Number(b.dataset.page) !== at) show(Number(b.dataset.page)); });
  show(0);
  // let go of animation loops when the page is left
  const leave = () => { stop?.(); stop = null; removeEventListener('hashchange', leave); };
  addEventListener('hashchange', leave);
}

const pageHtml = (p, cls = '') => `<div class="relic-text ${cls}"><h3>${p.title ? p.title.replace(/[<>&]/g, '') : ''}</h3>${p.html}</div>`;
const loop = (fn) => { let raf = 0; let on = true; const t0 = performance.now(); const tick = (now) => { if (!on) return; fn((now - t0) / 1000); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => { on = false; cancelAnimationFrame(raf); }; };
const local = (el, ev) => { const r = el.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, r]; };

const MEDIA = {
  // ---------- stone: carved letters, a raking light, and charcoal ----------
  stone(stage, page, tools) {
    stage.innerHTML = `<div class="tablet"><canvas class="charcoal"></canvas>${pageHtml(page, 'carved')}<div class="carved-lit" aria-hidden="true">${pageHtml(page, 'carved')}</div><div class="rake"></div></div>`;
    tools.innerHTML = '<button type="button" class="relic-btn" aria-pressed="false" id="rub">Charcoal rubbing</button> <button type="button" class="relic-btn" id="wipe">Wipe the stone</button>';
    const tab = stage.querySelector('.tablet'); const text = stage.querySelector('.carved-lit .carved'); const rake = stage.querySelector('.rake');
    const cv = stage.querySelector('.charcoal'); const g = cv.getContext('2d');
    const fit = () => { const r = tab.getBoundingClientRect(); cv.width = r.width; cv.height = r.height; };
    fit();
    let rubbing = false; let down = false; let last = null;
    const light = (fx, fy) => {
      // light from the pointer's side of the tablet: each letter's wall facing it is lit, the far wall shadowed
      const dx = (fx - 0.5) * 2; const dy = (fy - 0.5) * 2; const m = Math.min(1, Math.hypot(dx, dy) + 0.25);
      const sx = (-dx * 1.6 * m).toFixed(2); const sy = (-dy * 1.6 * m).toFixed(2);
      text.style.textShadow = `${sx}px ${sy}px 1px rgba(20,16,12,.85), ${(-sx).toFixed(2)}px ${(-sy).toFixed(2)}px 1px rgba(255,250,235,${(0.35 * m).toFixed(2)})`;
      rake.style.background = `radial-gradient(circle at ${fx * 100}% ${fy * 100}%, rgba(255,236,190,.28), rgba(0,0,0,.35) 70%)`;
      tab.style.setProperty('--lx', `${fx * 100}%`); tab.style.setProperty('--ly', `${fy * 100}%`); tab.classList.add('lit');
    };
    const rub = (x, y) => {
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(28,24,22,${0.05 + Math.random() * 0.08})`;
        g.fillRect(x + (Math.random() - 0.5) * 34, y + (Math.random() - 0.5) * 22, 2 + Math.random() * 6, 1 + Math.random() * 3);
      }
    };
    tab.addEventListener('pointerdown', (ev) => {
      down = true; tab.setPointerCapture(ev.pointerId);
      if (!rubbing) knock();
    });
    tab.addEventListener('pointermove', (ev) => {
      const [fx, fy, r] = local(tab, ev);
      if (rubbing) {
        if (!down && !coarse) return;
        const x = fx * r.width; const y = fy * r.height;
        if (last) { const n = Math.ceil(Math.hypot(x - last[0], y - last[1]) / 6); for (let i = 0; i <= n; i++) rub(last[0] + (x - last[0]) * i / n, last[1] + (y - last[1]) * i / n); }
        last = [x, y]; if (Math.random() < 0.2) scratch();
      } else if (down || !coarse) light(fx, fy);
    });
    const up = () => { down = false; last = null; };
    tab.addEventListener('pointerup', up); tab.addEventListener('pointercancel', up);
    tab.addEventListener('pointerleave', () => { if (!rubbing && !down) { tab.classList.remove('lit'); rake.style.background = ''; } });
    tools.querySelector('#rub').addEventListener('click', (ev) => { rubbing = !rubbing; ev.currentTarget.setAttribute('aria-pressed', String(rubbing)); tab.classList.toggle('rubbing', rubbing); });
    tools.querySelector('#wipe').addEventListener('click', () => g.clearRect(0, 0, cv.width, cv.height));
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  },

  // ---------- water and mud: the ink shows only below the surface ----------
  water(stage, page, tools, doc) { return submerge(stage, page, tools, 'water'); },
  mud(stage, page, tools) { return submerge(stage, page, tools, 'mud'); },

  // ---------- light: only inside the lamp's circle ----------
  light(stage, page, tools) {
    stage.innerHTML = `<div class="blackpage">${pageHtml(page, 'mothink')}<div class="lampglow"></div></div>`;
    tools.innerHTML = '<button type="button" class="relic-btn" id="holdLamp" aria-pressed="false">Hold the lamp still</button>';
    const pg = stage.querySelector('.blackpage');
    let held = false;
    const put = (fx, fy, r) => { pg.style.setProperty('--lx', `${fx * 100}%`); pg.style.setProperty('--ly', `${fy * 100}%`); if (r) pg.style.setProperty('--lr', `${r}px`); };
    put(-0.5, -0.5, coarse ? 120 : 140);
    pg.addEventListener('pointermove', (ev) => { if (held || (coarse && ev.buttons === 0 && ev.pointerType !== 'touch')) return; const [fx, fy] = local(pg, ev); put(fx, fy); });
    pg.addEventListener('pointerdown', (ev) => { if (held) return; const [fx, fy] = local(pg, ev); put(fx, fy); pg.setPointerCapture(ev.pointerId); });
    pg.addEventListener('pointerleave', () => { if (!held) put(-0.5, -0.5); });
    // for keyboards and steady reading: a broad light held over the middle of the page
    tools.querySelector('#holdLamp').addEventListener('click', (ev) => { held = !held; ev.currentTarget.setAttribute('aria-pressed', String(held)); if (held) put(0.5, 0.5, 2000); else put(-0.5, -0.5, coarse ? 120 : 140); });
    // the flame breathes
    if (reduce) return null;
    return loop((t) => pg.style.setProperty('--flick', (1 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 13.1) * 0.02).toFixed(3)));
  },

  // ---------- sun: words only where the light falls between the leaves ----------
  sun(stage, page, tools) {
    const leaves = leafShadows();
    stage.innerHTML = `<div class="sunpage" style="--leaves:url('${leaves.shade}');--sunmask:url('${leaves.mask}')">${pageHtml(page, 'sunink')}<div class="leafshade"></div></div>`;
    tools.innerHTML = '<button type="button" class="relic-btn" id="breeze">A breeze</button>';
    const pg = stage.querySelector('.sunpage'); const shade = pg.querySelector('.leafshade'); const ink = pg.querySelector('.sunink');
    let gust = 0;
    tools.querySelector('#breeze').addEventListener('click', () => { gust = 1; whoosh(); });
    const place = (x, y, rot) => {
      const pos = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      shade.style.backgroundPosition = pos; ink.style.webkitMaskPosition = pos; ink.style.maskPosition = pos;
      shade.style.transform = ''; void rot;
    };
    if (reduce) { place(0, 0, 0); return null; }
    return loop((t) => {
      gust *= 0.985;
      const sway = 1 + gust * 3;
      const x = Math.sin(t * 0.7) * 14 * sway + Math.sin(t * 1.9) * 5 * sway;
      const y = Math.sin(t * 0.5 + 1) * 9 * sway + Math.cos(t * 2.3) * 3 * sway;
      place(x, y, 0);
    });
  },

  // ---------- burn: the old script burns away into Common ----------
  burn(stage, page, tools, doc) {
    stage.innerHTML = `<div class="ashpage">${pageHtml(page, 'beneath')}<canvas class="oldscript" aria-hidden="true"></canvas></div>`;
    tools.innerHTML = `<button type="button" class="relic-btn" id="ignite">Set it alight</button> <button type="button" class="relic-btn" id="unburn">A fresh page</button>`;
    const pg = stage.querySelector('.ashpage'); const cv = pg.querySelector('canvas'); const g = cv.getContext('2d');
    const S = 2; // the burn is worked out at half resolution and scaled up
    let W = 0; let H = 0; let field = null; let script = null; let t = -1; let origin = null; let stopLoop = null;
    const draw = () => {
      const r = pg.getBoundingClientRect(); W = Math.max(40, Math.round(r.width / S)); H = Math.max(40, Math.round(r.height / S));
      cv.width = W; cv.height = H;
      // the page as written: ash-grey paper and the Infernling script, set where the Common lines are
      const s = document.createElement('canvas'); s.width = W; s.height = H; const c = s.getContext('2d');
      c.fillStyle = '#b9b2a4'; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(60,50,40,${Math.random() * 0.06})`; c.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1); }
      c.strokeStyle = '#2a1d14'; c.lineWidth = 1; c.lineCap = 'round';
      const pr = pg.getBoundingClientRect(); let i = 0;
      for (const el of pg.querySelectorAll('.beneath h3, .beneath p')) {
        const range = document.createRange(); range.selectNodeContents(el);
        for (const rect of range.getClientRects()) {
          const x0 = (rect.left - pr.left) / S; const y0 = (rect.top - pr.top) / S; const w = rect.width / S; const h = rect.height / S;
          const cell = Math.max(3.2, h * 0.5);
          for (let x = x0; x < x0 + w - cell * 0.6; x += cell * 1.05) { i++; if (((i * 7919) >>> 3) % 7 === 0) continue; glyph(c, x, y0 + h * 0.2, cell, h * 0.6, Math.imul(i, 2654435761) >>> 0); }
        }
      }
      script = c.getImageData(0, 0, W, H);
      // when each spot catches: distance from the flame, made ragged by noise
      field = new Float32Array(W * H);
      const n = noise2(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) field[y * W + x] = n[y * W + x];
      g.putImageData(script, 0, 0);
    };
    const frame = () => {
      const out = g.createImageData(W, H); const o = out.data; const s = script.data;
      const ox = origin[0] * W; const oy = origin[1] * H; const R = Math.hypot(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; const k = i * 4;
        const when = Math.hypot(x - ox, y - oy) / R + field[i] * 0.22; // 0..~1.2
        const d = t - when;
        if (d > 0.05) { o[k + 3] = 0; continue; } // burned through: the Common text shows
        if (d > 0.0) { // the glowing edge, then char
          const e = d / 0.05; o[k] = 255 - 200 * e; o[k + 1] = 150 - 140 * e; o[k + 2] = 40 - 35 * e; o[k + 3] = 255 * (1 - e * e); continue;
        }
        if (d > -0.035) { const e = 1 + d / 0.035; o[k] = s[k] * (1 - 0.6 * e); o[k + 1] = s[k + 1] * (1 - 0.7 * e); o[k + 2] = s[k + 2] * (1 - 0.8 * e); o[k + 3] = 255; continue; } // scorching ahead of the flame
        o[k] = s[k]; o[k + 1] = s[k + 1]; o[k + 2] = s[k + 2]; o[k + 3] = 255;
      }
      g.putImageData(out, 0, 0);
    };
    const ignite = (fx = 0.5, fy = 1) => {
      if (t >= 0) return;
      origin = [fx, fy]; t = 0; whoosh();
      if (reduce) { t = 2; frame(); pg.classList.add('burned'); return; }
      const t0 = performance.now();
      stopLoop = loop(() => {
        t = (performance.now() - t0) / 6500; frame();
        if (Math.random() < 0.25) crackle();
        if (t > 1.35) { stopLoop(); stopLoop = null; pg.classList.add('burned'); }
      });
    };
    requestAnimationFrame(draw);
    pg.addEventListener('click', (ev) => { const [fx, fy] = local(pg, ev); ignite(fx, fy); });
    tools.querySelector('#ignite').addEventListener('click', () => ignite(0.5, 1));
    tools.querySelector('#unburn').addEventListener('click', () => { stopLoop?.(); stopLoop = null; t = -1; pg.classList.remove('burned'); draw(); });
    return () => stopLoop?.();
  },

  // ---------- cloth: a banner rippling in the wind ----------
  cloth(stage, page, tools) {
    stage.innerHTML = '<div class="pole"></div><div class="banner"></div>';
    tools.innerHTML = '<button type="button" class="relic-btn" id="gust">Send a gust</button>';
    const ban = stage.querySelector('.banner');
    const n = coarse ? 14 : 22;
    const r = () => ban.getBoundingClientRect();
    let W = r().width || 480; let sw = W / n;
    // The strips are chained, each hinged on the edge of the one before (as the book's
    // curling page is), so the cloth stays one surface however it bends.
    const build = () => {
      W = r().width || 480; sw = W / n;
      let inner = '';
      for (let k = n - 1; k >= 0; k--) inner = `<div class="weft" style="left:${k ? sw : 0}px;width:${sw}px"><div class="cut" style="width:${sw + 1}px"><div class="weft-in" style="left:${-k * sw}px;width:${W}px">${pageHtml(page, 'stitched')}</div><i class="fold"></i></div>${inner}</div>`;
      ban.innerHTML = `<div class="weft-size" aria-hidden="true">${pageHtml(page, 'stitched')}</div>${inner}`;
    };
    build();
    const wefts = () => [...ban.querySelectorAll('.weft')];
    let gust = 0; let els = wefts();
    tools.querySelector('#gust').addEventListener('click', () => { gust = 1; whoosh(); });
    ban.addEventListener('pointermove', (ev) => { gust = Math.max(gust, Math.min(0.4, Math.abs(ev.movementX || 0) / 60)); });
    const onResize = () => { build(); els = wefts(); };
    addEventListener('resize', onResize);
    if (reduce) return () => removeEventListener('resize', onResize);
    const stopLoop = loop((t) => {
      gust *= 0.985;
      const amp = 0.05 + 0.16 * gust; const speed = 2.2 + 3.5 * gust; const len = 0.6 - 0.15 * gust;
      // the banner's depth at the start of each strip: a wave running out from the pole,
      // growing toward the free edge; each strip turns to meet the next
      const z = (k) => { const u = k / n; return Math.sin(k * len - t * speed) * amp * W * u * (0.4 + u); };
      let prev = 0;
      els.forEach((el, k) => {
        const abs = Math.atan2(z(k + 1) - z(k), sw) * 180 / Math.PI;
        el.style.transform = `rotateY(${(abs - prev).toFixed(2)}deg)`; prev = abs;
        el.firstChild.lastChild.style.opacity = (Math.min(1, Math.abs(abs) / 45) * (abs > 0 ? 0.9 : 0.35)).toFixed(3);
      });
    });
    return () => { stopLoop(); removeEventListener('resize', onResize); };
  },
};

// The page lies in a vessel; the ink can be read only below the surface.
function submerge(stage, page, tools, kind) {
  const water = kind === 'water';
  stage.innerHTML = `
    <div class="vessel ${kind}">
      <div class="dip">
        <div class="dry-page ${water ? 'vellum' : 'bark'}"></div>
        <div class="wet-ink ${water ? 'waterink' : 'mudink'}">${pageHtml(page)}</div>
        <div class="liquid"><i class="surface"></i></div>
      </div>
    </div>
    <svg width="0" height="0" class="relic-defs" aria-hidden="true"><filter id="ripple-${kind}"><feTurbulence type="fractalNoise" baseFrequency="${water ? '0.012 0.03' : '0.006 0.012'}" numOctaves="2" seed="4">${reduce ? '' : `<animate attributeName="seed" values="1;2;3;4;5;6;7;8" dur="${water ? 1.6 : 4}s" repeatCount="indefinite"/>`}</feTurbulence><feDisplacementMap in="SourceGraphic" scale="${water ? 5 : 3}"/></filter></svg>`;
  tools.innerHTML = `<label class="relic-depth">${water ? 'Lower it into the water' : 'Sink it in the mire'} <input type="range" min="0" max="100" value="0" id="depth"></label>`;
  const v = stage.querySelector('.vessel'); const range = tools.querySelector('#depth');
  let level = 0; let lastSound = 0;
  const set = (pct) => {
    level = Math.min(100, Math.max(0, pct));
    v.style.setProperty('--level', `${level}%`); range.value = String(Math.round(level));
    const now = performance.now(); if (now - lastSound > 450 && level > 2) { (water ? splash : squelch)(); lastSound = now; }
  };
  range.addEventListener('input', () => set(Number(range.value)));
  // or press the page down into it, and lift it out again
  let drag = null;
  v.addEventListener('pointerdown', (ev) => { drag = { y: ev.clientY, l: level }; v.setPointerCapture(ev.pointerId); });
  v.addEventListener('pointermove', (ev) => { if (!drag) return; const h = v.getBoundingClientRect().height; set(drag.l + ((ev.clientY - drag.y) / h) * 100); });
  const up = () => { drag = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  set(0);
  return null;
}

// An angular glyph of the Infernling script, made from a seed: two to four strokes.
function glyph(c, x, y, w, h, seed) {
  let s = seed || 1; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const pts = [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [0.5, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]];
  c.beginPath();
  const strokes = 2 + Math.floor(r() * 3);
  for (let k = 0; k < strokes; k++) {
    const a = pts[Math.floor(r() * 9)]; const b = pts[Math.floor(r() * 9)];
    c.moveTo(x + a[0] * w * 0.8, y + a[1] * h); c.lineTo(x + b[0] * w * 0.8, y + b[1] * h);
  }
  c.moveTo(x + w * 0.4, y); c.lineTo(x + w * 0.4, y + h); // every glyph has its spine
  c.stroke();
}

// Smooth noise in 0..1 for the burn's ragged edge.
function noise2(W, H) {
  const out = new Float32Array(W * H);
  for (const [scale, amp] of [[0.035, 0.6], [0.09, 0.3], [0.22, 0.1]]) {
    const gw = Math.ceil(W * scale) + 2; const gh = Math.ceil(H * scale) + 2;
    const grid = Array.from({ length: gw * gh }, Math.random);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gx = x * scale; const gy = y * scale; const ix = Math.floor(gx); const iy = Math.floor(gy);
      const fx = gx - ix; const fy = gy - iy; const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
      const a = grid[iy * gw + ix]; const b = grid[iy * gw + ix + 1]; const c = grid[(iy + 1) * gw + ix]; const d = grid[(iy + 1) * gw + ix + 1];
      out[y * W + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
  }
  return out;
}

// Leaf and branch shadows, as two matching images: the shade itself, and a mask that is
// clear where the sun falls (so the sun-ink shows) and empty in the shade.
function leafShadows() {
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 520; const H = 620; let shapes = '';
  // two branches
  for (const [x1, y1, x2, y2, w] of [[0, 150, W, 150, 16], [80, H, 470, 330, 11], [80, 0, 80, -40, 11]]) shapes += `<path d='M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 60} ${x2} ${y2}' stroke='black' stroke-width='${w}' fill='none'/>`;
  for (let i = 0; i < 170; i++) {
    const x = r() * W; const y = r() * H; const rx = 10 + r() * 22; const ry = rx * (0.35 + r() * 0.3);
    const rot = (r() * 180).toFixed(0);
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      const cx = (x + dx).toFixed(0); const cy = (y + dy).toFixed(0);
      if (cx < -40 || cx > W + 40 || cy < -40 || cy > H + 40) continue;
      shapes += `<ellipse cx='${cx}' cy='${cy}' rx='${rx.toFixed(0)}' ry='${ry.toFixed(0)}' transform='rotate(${rot} ${cx} ${cy})'/>`;
    }
  }
  const blur = "<filter id='b'><feGaussianBlur stdDeviation='4'/></filter>";
  const shade = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}'><defs>${blur}</defs><g filter='url(#b)' fill='rgba(20,40,10,.62)' stroke='rgba(20,40,10,.62)'>${shapes}</g></svg>`;
  const mask = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}'><defs>${blur}<mask id='m' x='0' y='0' width='${W}' height='${H}' maskUnits='userSpaceOnUse'><rect width='${W}' height='${H}' fill='white'/><g filter='url(#b)' fill='black' stroke='black'>${shapes}</g></mask></defs><rect width='${W}' height='${H}' fill='black' mask='url(#m)'/></svg>`;
  const uri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
  return { shade: uri(shade), mask: uri(mask) };
}
