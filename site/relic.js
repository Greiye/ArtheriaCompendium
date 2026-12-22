// The document viewer: lore documents that can only be read a certain way. A note in
// the lore repo with a `medium` property and "## Page" sections is shown here, one page
// at a time, read the way its medium allows:
//   stone  carved tablets: a raking light from the pointer, and charcoal rubbing
//   water  water-ink, shown only below the surface; lower the page in
//   mud    the same, in warm blood-red mud, the letters rising pale
//   light  moth-ink on black paper, shown only inside your light
//   sun    sun-ink, shown only where sunlight falls between swaying leaf shadows
//   burn   an old script that burns away into the Common text beneath
//   cloth  a banner hanging from a rod, rippling in the wind; send it a gust
//          (aliases: banner, curtain)
// Not everything in the compendium is a book: an artifact declares how it is read
// with `medium:` in its lore note, and MEDIA below is the registry of presentations.
// To add a new kind of artifact (a statue, a jar, a map on a table...), add one
// MEDIA entry, one HINT line, and its CSS; entries then opt in by naming the medium.
// Everything works in every browser. The text stays real HTML wherever it can (the
// burn's old script is drawn on a canvas over the real Common text; the banner uses
// HTML-in-Canvas where available), and the entry page keeps a plain transcription
// below for search and screen readers.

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
  banner: 'A banner in the wind. Send it a gust.',
  curtain: 'A hanging in the wind. Send it a gust.',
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
  const watch = 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }) : null;
  watch?.observe(stage); onScreen = true;
  // let go of animation loops when the page is left
  const leave = () => { stop?.(); stop = null; watch?.disconnect(); onScreen = true; removeEventListener('hashchange', leave); };
  addEventListener('hashchange', leave);
}

const pageHtml = (p, cls = '') => `<div class="relic-text ${cls}"><h3>${p.title ? p.title.replace(/[<>&]/g, '') : ''}</h3>${p.html}</div>`;
// Animation runs only while the viewer is on screen and the tab is showing: scrolled past
// or in a background tab, nothing is drawn (the clock keeps time, so it picks up smoothly).
let onScreen = true;
const loop = (fn) => { let raf = 0; let on = true; const t0 = performance.now(); const tick = (now) => { if (!on) return; if (onScreen && !document.hidden) fn((now - t0) / 1000); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => { on = false; cancelAnimationFrame(raf); }; };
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
    // keyboard: arrows move the light (or the charcoal), Enter knocks on the stone
    tab.tabIndex = 0; tab.setAttribute('role', 'group'); tab.setAttribute('aria-label', 'The carved tablet. Arrow keys move the light, or the charcoal when rubbing.');
    let kx = 0.15; let ky = 0.15;
    tab.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 0.12 : 0.04; const r = tab.getBoundingClientRect();
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (!rubbing) knock(); return; }
      if (!d) return;
      ev.preventDefault();
      const ox = kx * r.width; const oy = ky * r.height;
      kx = Math.min(1, Math.max(0, kx + d[0])); ky = Math.min(1, Math.max(0, ky + d[1]));
      if (rubbing) { const x = kx * r.width; const y = ky * r.height; const n = Math.ceil(Math.hypot(x - ox, y - oy) / 6); for (let i = 0; i <= n; i++) rub(ox + (x - ox) * i / n, oy + (y - oy) * i / n); scratch(); } else light(kx, ky);
    });
    tab.addEventListener('blur', () => { if (!rubbing) { tab.classList.remove('lit'); rake.style.background = ''; } });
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
    // keyboard: arrows carry the lamp across the page
    pg.tabIndex = 0; pg.setAttribute('role', 'group'); pg.setAttribute('aria-label', 'The black page. Arrow keys move the lamp.');
    let kx = 0.3; let ky = 0.2;
    pg.addEventListener('focus', () => { if (!held) put(kx, ky); });
    pg.addEventListener('blur', () => { if (!held) put(-0.5, -0.5); });
    pg.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 0.12 : 0.04;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
      if (!d || held) return;
      ev.preventDefault(); kx = Math.min(1, Math.max(0, kx + d[0])); ky = Math.min(1, Math.max(0, ky + d[1])); put(kx, ky);
    });
    // for steady reading: a broad light held over the middle of the page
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

  // ---------- cloth: a banner hanging from a rod, rippling in the wind ----------
  cloth(stage, page, tools) { return hangingCloth(stage, page, tools); },
  banner(stage, page, tools) { return hangingCloth(stage, page, tools); },
  curtain(stage, page, tools) { return hangingCloth(stage, page, tools); },
};

// ---------- hanging cloth: a banner on a rod with rings ----------
// The banner's face is real HTML. Where Chrome's HTML-in-Canvas API exists
// (stable in Chrome 157), the face lives inside the canvas as a drawable
// element and is uploaded to a WebGL texture on the paint event, so the
// words stay selectable, findable and readable by screen readers while the
// cloth shader waves them. Everywhere else the same face is drawn once to
// an offscreen 2D canvas and used as the texture instead: same hanging
// cloth, same folds and sheen, only the live DOM text is missing (the
// transcription below the stage still carries the words). With no WebGL at
// all, a still cloth with painted folds stands in.
function hangingCloth(stage, page, tools) {
  tools.innerHTML = '<button type="button" class="relic-btn" id="gust">Send a gust</button>';
  const rings = Array.from({ length: 9 }, (_, i) => `<i class="ring" style="left:${4 + i * 11.5}%"></i>`).join('');
  stage.innerHTML = `
    <div class="hanging">
      <div class="rod" aria-hidden="true"><i class="finial finial-l"></i>${rings}<i class="finial finial-r"></i></div>
      <canvas class="cloth-gl" content="drawable"><div class="cloth-face" drawable>${pageHtml(page, 'stitched')}</div></canvas>
    </div>`;
  const wrap = stage.querySelector('.hanging');
  const canvas = stage.querySelector('.cloth-gl');
  const face = stage.querySelector('.cloth-face');
  let gust = 0;
  tools.querySelector('#gust').addEventListener('click', () => { gust = 1; whoosh(); });
  wrap.addEventListener('pointermove', (ev) => { gust = Math.max(gust, Math.min(0.45, Math.abs(ev.movementX || 0) / 55)); });

  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) { // no WebGL: a still hanging, folds painted in CSS
    canvas.replaceWith(Object.assign(document.createElement('div'), { className: 'cloth-static', innerHTML: pageHtml(page, 'stitched') }));
    return null;
  }
  const liveHtml = typeof gl.texElementSubImage2D === 'function' && typeof canvas.captureElementImage === 'function';

  // --- the face texture: live HTML where possible, drawn cloth otherwise ---
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let texW = 0; let texH = 0; let aspect = 0.95;
  const drawn = clothFaceCanvas(page); // also sizes the stage before any paint
  aspect = drawn.height / drawn.width;
  const uploadDrawn = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawn);
    texW = drawn.width; texH = drawn.height;
  };
  uploadDrawn(); // a face from the first frame, even before the live one paints
  if (liveHtml) {
    canvas.onpaint = () => {
      try {
        const img = canvas.captureElementImage(face);
        const w = Math.ceil(img.width); const h = Math.ceil(img.height);
        if (!w || !h) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        if (w !== texW || h !== texH) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texW = w; texH = h; }
        gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, face, { width: w, height: h });
        aspect = Math.min(1.45, Math.max(0.55, h / w)); fit();
        // tell the browser where the words landed, so selection and
        // screen-reader bounds follow the cloth (approximately: a wave
        // is not an affine transform, so this is the cloth's rectangle)
        canvas.updateElementGeometry?.(face, { canvasTransform: new DOMMatrix().translate(0, canvas.offsetTop) });
      } catch { /* keep the drawn face */ }
    };
    canvas.requestPaint?.();
  }

  // --- cloth shader: pinned at the rings, freer toward the hem ---
  const vs = `#version 300 es
    in vec2 a_uv; uniform float u_time; uniform float u_gust;
    out vec2 v_uv; out vec3 v_pos;
    float depth(vec2 uv, float t, float g) {
      float hang = uv.y; // 0 at the rod, 1 at the hem
      float folds = sin(uv.x * 26.0 + sin(uv.x * 7.0) * 1.6) * 0.014 * (0.35 + hang);
      float wave = sin(uv.x * 8.0 - t * 2.1 + hang * 2.4) * 0.040 * hang
                 + sin(uv.x * 15.0 + t * 3.0 + hang * 5.0) * 0.018 * hang;
      float billow = sin(uv.x * 5.0 - t * 6.5) * 0.10 * g * hang * hang
                   + sin(hang * 3.14159) * 0.06 * g;
      return folds + wave + billow;
    }
    void main() {
      vec2 uv = a_uv; float t = u_time; float g = u_gust;
      float z = depth(uv, t, g);
      float sway = sin(t * 0.9 + uv.y * 3.0) * 0.008 * uv.y + g * 0.03 * uv.y;
      vec2 p = vec2(mix(-0.95, 0.95, uv.x) + sway,
                    mix(0.97, -0.93, uv.y) + g * 0.07 * uv.y * uv.y + abs(z) * 0.18);
      v_uv = uv; v_pos = vec3(p, z);
      gl_Position = vec4(p, -z * 0.4, 1.0);
    }`;
  const fs = `#version 300 es
    precision highp float;
    in vec2 v_uv; in vec3 v_pos; uniform sampler2D u_face; uniform float u_time;
    out vec4 outColor;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      // the jagged edge: the hem is cut deliberately ragged
      float notch = 0.010 + 0.022 * abs(fract(v_uv.x * 13.0) - 0.5) * 2.0;
      if (v_uv.y > 1.0 - notch) discard;
      if (v_uv.x < 0.002 * hash(vec2(floor(v_uv.y * 90.0), 3.0))) discard;
      vec4 face = texture(u_face, v_uv);
      vec3 n = normalize(cross(dFdx(v_pos), dFdy(v_pos)));
      if (n.z < 0.0) n = -n;
      vec3 light = normalize(vec3(-0.45, 0.55, 0.85));
      float diff = 0.55 + 0.55 * max(dot(n, light), 0.0);
      vec3 view = vec3(0.0, 0.0, 1.0);
      float sheen = pow(max(dot(reflect(-light, n), view), 0.0), 42.0) * 0.35;
      float ao = 0.82 + 0.18 * n.z;                       // fold valleys darken
      float wool = 0.96 + 0.07 * hash(floor(v_uv * vec2(760.0, 620.0)));
      vec3 col = face.rgb * diff * ao * wool + sheen * vec3(1.0, 0.85, 0.7);
      outColor = vec4(col, face.a);
    }`;
  const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { // shader failed: still cloth
    canvas.replaceWith(Object.assign(document.createElement('div'), { className: 'cloth-static', innerHTML: pageHtml(page, 'stitched') }));
    return null;
  }
  gl.useProgram(prog);
  const NX = coarse ? 56 : 110; const NY = coarse ? 48 : 64;
  const verts = []; const idx = [];
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) verts.push(x / NX, y / NY);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const a = y * (NX + 1) + x; const b = a + 1; const c = a + NX + 1; const d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a_uv');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uGust = gl.getUniformLocation(prog, 'u_gust');
  gl.uniform1i(gl.getUniformLocation(prog, 'u_face'), 0);
  gl.clearColor(0, 0, 0, 0);

  function fit() {
    const w = wrap.clientWidth || 560;
    const h = Math.round(w * aspect);
    canvas.style.height = `${h}px`;
    const dpr = Math.min(coarse ? 1.5 : 2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    face.style.width = `${w}px`; // the live face is laid out at stage width
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (liveHtml) canvas.requestPaint?.();
  }
  fit();
  addEventListener('resize', fit);
  const draw = (t) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(uTime, t); gl.uniform1f(uGust, gust);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
  };
  if (reduce) { draw(1.7); return () => removeEventListener('resize', fit); }
  const stopLoop = loop((t) => { gust *= 0.986; draw(t); });
  return () => { stopLoop(); removeEventListener('resize', fit); canvas.onpaint = null; };
}

// The banner's face drawn on a 2D canvas: the texture for browsers without
// HTML-in-Canvas, and the first frame before the live face paints. Same
// cloth, same gilt hem, same words — only the DOM liveness is missing.
function clothFaceCanvas(page) {
  const W = 1024; const pad = 92;
  const tmp = document.createElement('div'); tmp.innerHTML = page.html || '';
  const paras = [...tmp.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean);
  if (!paras.length && tmp.textContent.trim()) paras.push(tmp.textContent.trim());
  const title = (page.title || '').replace(/[<>&]/g, '');
  const font = '"IM Fell English", "Iowan Old Style", Georgia, serif';
  const meas = document.createElement('canvas').getContext('2d');
  const wrap = (text, size) => {
    meas.font = `${size}px ${font}`;
    const lines = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (meas.measureText(next).width > W - pad * 2 && line) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  const titleLines = title ? wrap(title, 54) : [];
  const body = paras.map((p) => wrap(p, 40));
  const H = Math.round(pad * 1.5 + titleLines.length * 66 + body.reduce((n, l) => n + l.length * 60 + 26, 0) + pad * 0.9);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#8e1f1f'); bg.addColorStop(0.55, '#741616'); bg.addColorStop(1, '#5e1212');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(x, 0, 1, H); }
  c.strokeStyle = 'rgba(201,162,83,.75)'; c.lineWidth = 3; c.strokeRect(26, 26, W - 52, H - 52);
  c.strokeStyle = 'rgba(201,162,83,.4)'; c.lineWidth = 1; c.strokeRect(36, 36, W - 72, H - 72);
  c.fillStyle = '#f3e2b0'; c.textBaseline = 'top';
  let y = pad * 0.95;
  c.font = `54px ${font}`; c.textAlign = 'center';
  for (const line of titleLines) { c.fillText(line, W / 2, y); y += 66; }
  if (titleLines.length) y += 18;
  c.font = `40px ${font}`; c.textAlign = 'left';
  for (const lines of body) { for (const line of lines) { c.fillText(line, pad, y); y += 60; } y += 26; }
  return cv;
}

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
