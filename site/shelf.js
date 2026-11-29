// The library shelves: row after row, without end. The story books stand first;
// after them every entry in the lore sits on the shelves as something you could
// pick up — statues of its characters and gods, relics, scraps of paper, rolled
// maps, specimen jars, and more books — with old unlabelled tomes, candles and
// pots between them. When everything has been shelved, it all appears again in
// a new order, so the shelves never run out.

const SHAPE = {
  characters: 'statue', gods: 'idol', artifacts: 'relic', history: 'scroll', concepts: 'paper',
  places: 'map', creatures: 'jar', peoples: 'book', groups: 'book',
};
const SHAPE_LABEL = {
  statue: 'A statue', idol: 'An idol', relic: 'A relic', scroll: 'A scroll', paper: 'A scrap of paper',
  map: 'A rolled map', jar: 'A specimen jar', book: 'A book',
};

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One from each category in turn, so every shelf holds a mix of things.
function interleave(groups) {
  const out = []; const queues = groups.map((g) => g.slice());
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift());
  return out;
}

export async function shelfView(main, h, selectedKey) {
  const { get, sound, esc, CLOTH, hash, KIND, splitLetters, readingTime } = h;
  const [stories, index] = await Promise.all([get('stories.json'), get('index.json')]);
  const lists = await Promise.all(index.categories.map((c) => get(`${c.id}.json`)));
  // rare books (the lore repo's Rare Books/ notes, built into featured.json), shown face out on the top shelf
  const featured = await fetch('featured.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const rare = (featured?.books || []).map((b) => ({
    key: `featured~${b.id}`, shape: 'featured', title: b.title, subtitle: `by ${b.author}${b.credit ? `. ${b.credit}` : ''}`,
    label: 'A rare book of great renown', blurb: b.blurb, details: b.details || [],
    href: b.link, external: true, action: b.linkLabel || 'Find the book', links: b.related || [], cover: b.cover || {}, author: b.author,
    visions: (b.visions || []).filter((v) => v && v.src),
  }));

  // the Tales of Olde, by year, on their own shelf beneath the rare books
  const yearOf = (b) => (b.year == null ? 'undated' : b.year);
  const olde = stories.results.filter((b) => b.tales_of_olde).map((b) => ({
    key: `olde~${b.id}`, shape: 'book', title: b.title, subtitle: b.subtitle || (b.year ? `A tale of ${b.year}` : null),
    label: `Tale of Olde${b.year ? ` from ${b.year}` : ''}, ${readingTime(b.words)}`, blurb: b.blurb, words: b.words,
    href: `#/read/${b.id}`, action: 'Read it here', source: b.url, sourceLabel: 'See it in the lore repo', symbol: b.symbol,
    links: [{ label: b.year ? `More from ${b.year}` : 'All the Tales of Olde', href: `#/tales/${yearOf(b)}` }],
  }));

  // everything that can sit on a shelf (a Tale of Olde stands here too only when shelf.json features it)
  const items = [
    ...stories.results.filter((b) => !b.tales_of_olde || b.featured).map((b) => ({
      key: `story~${b.id}`, shape: 'book', title: b.title, subtitle: b.subtitle,
      label: `${KIND[b.kind]}, ${readingTime(b.words)}`, blurb: b.blurb, words: b.words,
      href: b.article ? `#/a/${b.article}` : `#/read/${b.id}`, action: 'Read it here', symbol: b.symbol,
      source: b.url, sourceLabel: b.kind === 'tale' ? 'See it in ARTHERIA.md' : 'See it in the lore repo',
    })),
    ...interleave(index.categories.map((c, i) => lists[i].results.map((e) => ({
      key: `${c.id}~${e.id}`, shape: SHAPE[c.id] || 'book', title: e.name, subtitle: null,
      label: `${SHAPE_LABEL[SHAPE[c.id] || 'book']} from ${c.name.toLowerCase()}`, blurb: e.summary, words: (e.summary || '').length * 4,
      href: `#/e/${c.id}/${e.id}`, action: 'Open the entry',
    })))),
  ];

  // a rare book's marbled boards, used on the shelf and in the vision behind it
  const coverVars = (b) => {
    const v = b.cover.veins || ['#7d5ab5', '#3f8f86', '#c9a253', '#8e2b1f'];
    return `--base:${b.cover.base || '#2b2440'};--v1:${v[0]};--v2:${v[1]};--v3:${v[2]};--v4:${v[3] || v[0]}`;
  };
  const coverHTML = (b) => (b.cover.image ? `
              <span class="fcover has-image" aria-hidden="true"><img src="${esc(b.cover.image)}" alt="" decoding="async"></span>` : `
              <span class="fcover" aria-hidden="true">
                <span class="flabel">
                  <span class="f-kind">A rare book</span>
                  <span class="f-title">${esc(b.title)}</span>
                  <svg class="f-orn" viewBox="0 0 60 10"><path d="M0 5h24M36 5h24" stroke="currentColor" stroke-width=".8"/><path d="M30 1 34 5 30 9 26 5Z" fill="currentColor"/></svg>
                  <span class="f-author">${esc(b.author)}</span>
                </span>
              </span>`);

  main.innerHTML = `
    <section class="book-detail page" id="detail" aria-live="polite"></section>
    <section class="library" aria-label="The library shelves">
      ${rare.length ? `
      <div class="featured-row">
        <div class="shelf featured" role="group" aria-label="${esc(featured.label)}">
          <div class="vision" id="vision" aria-hidden="true"></div>
          ${rare.map((b) => `
            <button type="button" class="item item-featured" data-key="${esc(b.key)}" aria-pressed="false" aria-label="${esc(b.title)}, by ${esc(b.author)}"
              style="${coverVars(b)}">
              ${coverHTML(b)}
              <span class="stand" aria-hidden="true"></span>
            </button>`).join('')}
        </div>
        <div class="plank featured-plank"><span class="plaque">${esc(featured.label)}</span></div>
      </div>` : ''}
      ${olde.length ? '<div class="olde-rows" id="oldeRows" role="group" aria-label="Tales of Olde"></div>' : ''}
      <div class="rows" id="rows"></div>
      <div class="rows-end" id="rowsEnd" aria-hidden="true"></div>
    </section>`;

  const rowsEl = document.getElementById('rows');
  const library = main.querySelector('.library');
  let selectedEl = null;

  // ---------- the stream of things to shelve ----------
  const fr = rng(77);
  function* stream() {
    for (let cycle = 0; ; cycle++) {
      const order = items.slice();
      if (cycle > 0) { const r = rng(1000 + cycle); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
      for (const it of order) {
        yield it;
        if (fr() < (cycle === 0 && it.key.startsWith('story') ? 0.1 : 0.28)) yield { filler: true, shape: ['tome', 'tome', 'stack', 'candle', 'pot'][Math.floor(fr() * 5)], seed: Math.floor(fr() * 1e6) };
      }
    }
  }
  const feed = stream();
  let pending = null;
  const next = () => { if (pending) { const p = pending; pending = null; return p; } return feed.next().value; };

  // ---------- drawing each thing ----------
  // Every book bears a symbol on its cover and spine: its own, when its note in the lore
  // repo names one (the `symbol` property), else the diamond of Artheria.
  const mark = (it, cls) => (it.symbol
    ? `<img class="${cls} symbol" src="${esc(it.symbol)}" alt="" loading="lazy" draggable="false">`
    : `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 37 20 20 37 3 20Z M20 11 29 20 20 29 11 20Z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="20" cy="20" r="2" fill="currentColor"/></svg>`);
  let serial = 0;
  function render(it) {
    const id = serial++;
    if (it.filler) return fillerHtml(it);
    const [cloth, ink] = CLOTH[hash(it.key) % CLOTH.length];
    const r = rng(hash(it.key));
    const attrs = `type="button" class="item item-${it.shape}" data-key="${esc(it.key)}" data-n="${id}" aria-pressed="false" aria-label="${esc(it.title)}" title="${esc(it.title)}"`;
    if (it.shape === 'book') {
      const depth = Math.round(Math.min(60, Math.max(18, 10 + Math.sqrt(it.words || 400) / 2.2)));
      const height = 13 + (hash(`${it.key}h`) % 5) * 0.55;
      return { width: depth, html: `
        <button ${attrs} style="--cloth:${cloth};--ink:${ink};--D:${depth}px;--H:${height}rem">
          <span class="book-3d" aria-hidden="true">
            <span class="face cover"><span class="frame">
              <span class="cover-kind">${esc(it.label.split(',')[0])}</span>
              <span class="cover-title">${esc(it.title)}</span>
              ${it.subtitle ? `<span class="cover-sub">${esc(it.subtitle)}</span>` : ''}
              ${mark(it, 'cover-mark')}
            </span></span>
            <span class="face spine">${mark(it, 'spine-mark')}<span class="spine-title">${esc(it.title)}</span></span>
            <span class="face pages"></span><span class="face top"></span><span class="face back"></span>
          </span>
        </button>` };
    }
    const [w, svg] = objectSvg(it.shape, r, cloth);
    return { width: w, html: `<button ${attrs} style="--w:${w}px">${svg}<span class="tag" aria-hidden="true">${esc(it.title)}</span></button>` };
  }

  function objectSvg(shape, r, cloth) {
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    switch (shape) {
      case 'statue': case 'idol': {
        const [stone, shade] = pick(shape === 'idol'
          ? [['#c8a04a', '#7d5f22'], ['#d8d2c4', '#8f877a'], ['#3e3a44', '#1c1a20']]
          : [['#d8d2c4', '#8f877a'], ['#8a6a3a', '#4e3a1c'], ['#6f8f86', '#38534c'], ['#4a4950', '#222226']]);
        const h = 92 + Math.floor(r() * 30);
        const body = shape === 'idol'
          ? `<path d="M22 ${h - 18} L14 ${h - 18} L16 ${h - 48} Q8 ${h - 58} 13 ${h - 66} Q22 ${h - 74} 31 ${h - 66} Q36 ${h - 58} 28 ${h - 48} L30 ${h - 18} Z"/><circle cx="22" cy="${h - 78}" r="7"/><path d="M12 ${h - 80} L22 ${h - 94} L32 ${h - 80}" fill="none" stroke="${shade}" stroke-width="2"/>`
          : `<path d="M8 ${h - 18} Q8 ${h - 44} 22 ${h - 50} Q36 ${h - 44} 36 ${h - 18} Z"/><path d="M17 ${h - 52} L27 ${h - 52} L26 ${h - 58} L18 ${h - 58} Z"/><ellipse cx="22" cy="${h - 67}" rx="8.5" ry="10"/>`;
        return [44, `<svg viewBox="0 0 44 ${h}" width="44" height="${h}" aria-hidden="true" class="obj">
          <defs><linearGradient id="g${serial}" x1="0" x2="1"><stop offset="0" stop-color="${stone}"/><stop offset="1" stop-color="${shade}"/></linearGradient></defs>
          <g fill="url(#g${serial})" stroke="#1b120b" stroke-width="1">${body}<rect x="5" y="${h - 18}" width="34" height="9" rx="1"/><rect x="2" y="${h - 9}" width="40" height="9" rx="1"/></g></svg>`];
      }
      case 'relic': {
        const kind = pick(['chalice', 'orb', 'dagger', 'crystal']);
        const art = {
          chalice: '<path d="M10 30 Q10 52 25 56 Q40 52 40 30 Z" fill="url(#gold)"/><path d="M23 56 H27 V72 H23 Z M15 76 Q25 70 35 76 V80 H15 Z" fill="url(#gold)"/><circle cx="25" cy="42" r="3" fill="#b8312a"/>',
          orb: '<circle cx="25" cy="44" r="15" fill="url(#orb)"/><path d="M14 64 Q25 56 36 64 L33 80 H17 Z" fill="url(#gold)"/>',
          dagger: '<path d="M25 18 L29 56 H21 Z" fill="#c9ced6" stroke="#1b120b"/><path d="M15 56 H35 V60 H15 Z M23 60 H27 V72 H23 Z" fill="url(#gold)"/><circle cx="25" cy="74" r="3" fill="#3b6fb8"/><path d="M14 80 H36 V76 H14 Z" fill="#5a3a22"/>',
          crystal: '<path d="M25 16 L36 40 L30 70 H20 L14 40 Z" fill="url(#cry)"/><path d="M25 16 L25 70 M14 40 H36" stroke="#e7f6ff" stroke-width=".8" opacity=".6"/><path d="M12 70 H38 V80 H12 Z" fill="#4a3324"/>',
        }[kind];
        return [50, `<svg viewBox="0 0 50 82" width="50" height="82" aria-hidden="true" class="obj glow">
          <defs><linearGradient id="gold" x1="0" x2="1"><stop offset="0" stop-color="#f0d58a"/><stop offset=".5" stop-color="#c9a253"/><stop offset="1" stop-color="#7d5f22"/></linearGradient>
          <radialGradient id="orb" cx=".35" cy=".35"><stop offset="0" stop-color="#e9f7ff"/><stop offset=".45" stop-color="#7fb7ff"/><stop offset="1" stop-color="#26406e"/></radialGradient>
          <linearGradient id="cry" x1="0" x2="1"><stop offset="0" stop-color="#bff0ff"/><stop offset="1" stop-color="#5a7fc7"/></linearGradient></defs>
          <g stroke="#1b120b" stroke-width=".9">${art}</g></svg>`];
      }
      case 'scroll': {
        const h = 70 + Math.floor(r() * 26);
        return [34, `<svg viewBox="0 0 34 ${h}" width="34" height="${h}" aria-hidden="true" class="obj">
          <rect x="7" y="6" width="20" height="${h - 12}" rx="3" fill="#e6d3a5" stroke="#3d2c1c"/>
          <ellipse cx="17" cy="6" rx="12" ry="4" fill="#cdb685" stroke="#3d2c1c"/><ellipse cx="17" cy="${h - 6}" rx="12" ry="4" fill="#cdb685" stroke="#3d2c1c"/>
          <path d="M7 ${h / 2} H27" stroke="#8e2b1f" stroke-width="3"/><circle cx="17" cy="${h / 2}" r="4" fill="#8e2b1f" stroke="#3d2c1c"/></svg>`];
      }
      case 'paper': {
        const tilt = (r() * 14 - 7).toFixed(1);
        const lines = Array.from({ length: 7 }, (_, k) => `<path d="M10 ${18 + k * 8} q${8 + r() * 6} ${-2 + r() * 2} ${18 + r() * 8} 0" stroke="#5b4631" stroke-width=".9" fill="none" opacity=".7"/>`).join('');
        return [52, `<svg viewBox="0 0 52 90" width="52" height="90" aria-hidden="true" class="obj" style="transform:rotate(${tilt}deg)">
          <path d="M6 8 L44 4 L47 86 L4 88 Z" fill="#ecdcb4" stroke="#6b5233" stroke-width=".9"/>
          <path d="M40 4 L47 12 L44 4 Z M4 70 Q14 78 4 88" fill="#d7c08d"/>${lines}
          <circle cx="25" cy="8" r="2.5" fill="#8e2b1f"/></svg>`];
      }
      case 'map': {
        return [40, `<svg viewBox="0 0 40 96" width="40" height="96" aria-hidden="true" class="obj">
          <rect x="9" y="10" width="22" height="80" rx="3" fill="#d9c79e" stroke="#3d2c1c"/>
          <path d="M9 30 Q20 26 31 32 M9 52 Q20 48 31 56 M9 70 Q20 66 31 74" stroke="#7a9555" stroke-width="2" fill="none"/>
          <path d="M14 40 l4 -4 l4 4 Z M22 62 l4 -4 l4 4 Z" fill="#b8381f"/>
          <ellipse cx="20" cy="10" rx="13" ry="4.5" fill="#c4ae80" stroke="#3d2c1c"/>
          <path d="M9 84 H31" stroke="#3d2c1c" stroke-width="1"/><circle cx="20" cy="84" r="4.5" fill="#8e2b1f" stroke="#3d2c1c"/></svg>`];
      }
      case 'jar': {
        const liquid = pick(['#5f7f3a', '#3a6f6a', '#7a4a6a', '#8a7a2a']);
        const creature = pick([
          '<path d="M18 60 q8 -14 16 -4 q-4 10 -16 4 Z M30 54 l6 -6 M22 64 l-4 6" stroke="#1d140b" stroke-width="1.4" fill="#2a2016"/>',
          '<circle cx="26" cy="58" r="7" fill="#e8d7b8" stroke="#1d140b"/><circle cx="23" cy="57" r="1.6" fill="#1d140b"/><circle cx="29" cy="57" r="1.6" fill="#1d140b"/>',
          '<path d="M16 66 q10 -20 20 0 M20 60 q6 -10 12 0" stroke="#2a2016" stroke-width="2" fill="none"/>',
        ]);
        return [52, `<svg viewBox="0 0 52 88" width="52" height="88" aria-hidden="true" class="obj">
          <rect x="12" y="8" width="28" height="8" rx="2" fill="#5a3a22" stroke="#1b120b"/>
          <path d="M10 18 H42 Q46 18 46 24 V80 Q46 86 40 86 H12 Q6 86 6 80 V24 Q6 18 10 18 Z" fill="rgba(200,225,220,.22)" stroke="#2b3a3a"/>
          <path d="M8 38 H44 V80 Q44 84 40 84 H12 Q8 84 8 80 Z" fill="${liquid}" opacity=".7"/>${creature}
          <path d="M12 24 V76" stroke="#fff" stroke-width="2" opacity=".25"/></svg>`];
      }
      default: return [40, ''];
    }
  }

  function fillerHtml(it) {
    const r = rng(it.seed);
    const [cloth] = CLOTH[Math.floor(r() * CLOTH.length)];
    switch (it.shape) {
      case 'stack': return { width: 96, html: `<span class="filler" aria-hidden="true"><svg viewBox="0 0 96 70" width="96" height="70">
        ${[0, 1, 2, 3].map((k) => `<rect x="${4 + r() * 8}" y="${54 - k * 15}" width="${78 - r() * 14}" height="14" rx="2" fill="${CLOTH[Math.floor(r() * CLOTH.length)][0]}" stroke="#140c07"/><path d="M${10 + r() * 4} ${58 - k * 15} H${60 + r() * 8}" stroke="#c9a253" stroke-width=".8" opacity=".5"/>`).join('')}</svg></span>` };
      case 'candle': return { width: 34, html: `<span class="filler candle" aria-hidden="true"><svg viewBox="0 0 34 80" width="34" height="80">
        <ellipse class="candle-glow" cx="17" cy="20" rx="16" ry="18" fill="url(#candleGlow)"/>
        <path d="M17 10 q5 6 0 12 q-5 -6 0 -12 Z" fill="#ffcf6a"/><rect x="11" y="24" width="12" height="40" rx="2" fill="#efe3c4" stroke="#6b5233"/>
        <path d="M11 30 q3 6 0 10" stroke="#d9c79e" stroke-width="2" fill="none"/><ellipse cx="17" cy="70" rx="15" ry="5" fill="#8d6c33" stroke="#3d2c1c"/><rect x="9" y="64" width="16" height="6" fill="#8d6c33"/>
        <defs><radialGradient id="candleGlow"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs></svg></span>` };
      case 'pot': return { width: 46, html: `<span class="filler" aria-hidden="true"><svg viewBox="0 0 46 60" width="46" height="60">
        <path d="M14 6 H32 L30 14 Q44 22 40 44 Q36 58 23 58 Q10 58 6 44 Q2 22 16 14 Z" fill="#8a5a36" stroke="#2a1a10"/>
        <path d="M8 34 H38" stroke="#c9a253" stroke-width="1.2" opacity=".7"/></svg></span>` };
      default: {
        const d = 14 + Math.floor(r() * 26); const hgt = 11 + r() * 3.5;
        return { width: d, html: `<span class="filler tome" aria-hidden="true" style="--cloth:${cloth};width:${d}px;height:${hgt.toFixed(1)}rem"></span>` };
      }
    }
  }

  // ---------- rows, added as you scroll ----------
  let rowCount = 0;
  function addRow() {
    const room = Math.max(260, rowsEl.clientWidth - 48);
    let used = 0; let html = '';
    for (;;) {
      const it = next();
      const r = render(it);
      if (used && used + r.width + 6 > room * 0.84) { pending = it; serial--; break; }
      html += r.html; used += r.width + 6;
    }
    const row = document.createElement('div');
    row.className = 'shelf-row';
    row.innerHTML = `<div class="shelf" role="group" aria-label="Shelf ${++rowCount}">${html}</div><div class="plank" aria-hidden="true"></div>`;
    rowsEl.append(row);
  }
  // The Tales of Olde fill as many shelves as they need, in order, with a plaque under the last.
  const oldeEl = document.getElementById('oldeRows');
  if (oldeEl) {
    const room = Math.max(260, oldeEl.clientWidth - 48);
    const shelves = [[]]; let used = 0;
    for (const it of olde) {
      const r = render(it);
      if (used && used + r.width + 6 > room * 0.9) { shelves.push([]); used = 0; }
      shelves[shelves.length - 1].push(r.html); used += r.width + 6;
    }
    oldeEl.innerHTML = shelves.map((html, i) => `
      <div class="shelf-row"><div class="shelf olde" role="group" aria-label="Tales of Olde, shelf ${i + 1}">${html.join('')}</div>
      <div class="plank${i === shelves.length - 1 ? ' featured-plank' : ''}"${i === shelves.length - 1 ? '' : ' aria-hidden="true"'}>${i === shelves.length - 1 ? '<a class="plaque" href="#/tales">Tales of Olde</a>' : ''}</div></div>`).join('');
  }
  for (let i = 0; i < 4; i++) addRow();
  const end = document.getElementById('rowsEnd');
  const more = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) for (let i = 0; i < 3; i++) addRow();
  }, { rootMargin: '600px 0px' });
  more.observe(end);
  // stop adding rows once this page is left
  const stop = () => { more.disconnect(); clearTimeout(visionTimer); removeEventListener('hashchange', stopIfLeft); };
  const stopIfLeft = () => { if (!location.hash.startsWith('#/stories')) stop(); };
  addEventListener('hashchange', stopIfLeft);

  // ---------- the vision behind the rare books ----------
  // A featured book's cover rises out of the shelf's shadows over five seconds,
  // then gives way, one by one, to scenes from inside the book, and round again.
  const visionEl = document.getElementById('vision');
  const COVER_MS = 5000; const SCENE_MS = 7000;
  let visionKey = null; let visionTimer = 0;
  function showVision(it) {
    if (!visionEl || it.shape !== 'featured' || it.key === visionKey) return;
    visionKey = it.key; clearTimeout(visionTimer);
    const r = rng(hash(it.key));
    const motes = Array.from({ length: 22 }, () => `<i style="--x:${(r() * 100).toFixed(1)}%;--y:${(r() * 100).toFixed(1)}%;--s:${(2 + r() * 4).toFixed(1)}px;--d:${(7 + r() * 9).toFixed(1)}s;--t:${(-r() * 16).toFixed(1)}s"></i>`).join('');
    visionEl.innerHTML = `
      <div class="v-layer v-cover-layer"><div class="v-book" style="${coverVars(it)}">${coverHTML(it)}</div></div>
      ${it.visions.map((v) => `<figure class="v-layer v-scene"><img src="${esc(v.src)}" alt="" decoding="async" loading="lazy">${v.caption ? `<figcaption>${esc(v.caption)}</figcaption>` : ''}</figure>`).join('')}
      <div class="v-motes">${motes}</div>`;
    const layers = [...visionEl.querySelectorAll('.v-layer')];
    let at = 0;
    const turn = () => {
      layers.forEach((l, i) => {
        if (i === at) { l.classList.remove('off'); void l.offsetWidth; l.classList.add('on'); }
        else if (l.classList.contains('on')) { l.classList.remove('on'); l.classList.add('off'); }
      });
      if (layers.length < 2) return;
      visionTimer = setTimeout(() => { at = (at + 1) % layers.length; turn(); }, at === 0 ? COVER_MS : SCENE_MS);
    };
    requestAnimationFrame(turn);
  }

  // ---------- choosing something ----------
  const byKey = new Map([...rare, ...olde, ...items].map((it) => [it.key, it]));
  function select(el, { focus = false, quiet = false } = {}) {
    const it = byKey.get(el.dataset.key);
    if (!it) return;
    if (selectedEl) selectedEl.setAttribute('aria-pressed', 'false');
    selectedEl = el; el.setAttribute('aria-pressed', 'true');
    if (focus) el.focus({ preventScroll: true });
    if (!quiet) sound.book();
    showVision(it);
    document.getElementById('detail').innerHTML = `
      <div class="detail-head">
        <p class="kind">${esc(it.label)}</p>
        <h2 class="detail-title split">${splitLetters(it.title)}</h2>
        ${it.subtitle ? `<p class="detail-sub">${esc(it.subtitle)}</p>` : ''}
      </div>
      <div class="detail-body">
        ${it.details?.length ? `<p class="detail-facts">${it.details.map(esc).join('. ')}.</p>` : ''}
        ${it.blurb ? `<p class="detail-blurb">${esc(it.blurb.length > 360 ? `${it.blurb.slice(0, it.blurb.lastIndexOf(' ', 360))}…` : it.blurb)}</p>` : ''}
        <p class="detail-actions">
          <a class="read" href="${esc(it.href)}"${it.external ? ' target="_blank" rel="noopener"' : ''}>${esc(it.action)}</a>
          ${(it.links || []).map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}
          ${it.source ? `<a href="${it.source}" target="_blank" rel="noopener">${it.sourceLabel}</a>` : ''}
        </p>
      </div>`;
    history.replaceState(null, '', `#/stories/${it.key}`);
  }
  // Desktop: hovering shows a card beside the item, and clicking opens it.
  // Phones and tablets: tapping selects, and the strip at the top shows it.
  const hoverMode = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px)');
  const tip = document.createElement('div');
  tip.className = 'shelf-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); tip.id = 'shelfTip';
  document.body.append(tip);
  let tipFor = null;
  const clip = (t, n) => (t && t.length > n ? `${t.slice(0, t.lastIndexOf(' ', n))}…` : t || '');
  function showTip(el) {
    const it = byKey.get(el.dataset.key);
    if (!it || !hoverMode.matches) return;
    tipFor = el;
    showVision(it);
    tip.innerHTML = `
      <p class="kind">${esc(it.label)}</p>
      <strong>${esc(it.title)}</strong>
      ${it.subtitle ? `<em>${esc(it.subtitle)}</em>` : ''}
      ${it.details?.length ? `<span class="facts">${it.details.map(esc).join('. ')}.</span>` : ''}
      ${it.blurb ? `<p>${esc(clip(it.blurb, 260))}</p>` : ''}
      <span class="hint">${it.external ? `Click to ${esc(it.action.toLowerCase())}` : it.action === 'Read it here' ? 'Click to read it' : 'Click to open the entry'}</span>`;
    tip.hidden = false;
    el.setAttribute('aria-describedby', 'shelfTip');
    const r = el.getBoundingClientRect(); const tw = tip.offsetWidth; const th = tip.offsetHeight;
    let left = r.right + 14; if (left + tw > innerWidth - 12) left = r.left - tw - 14;
    left = Math.max(12, left);
    const top = Math.max(12, Math.min(innerHeight - th - 12, r.top + r.height / 2 - th / 2));
    tip.style.left = `${left}px`; tip.style.top = `${top}px`;
  }
  function hideTip(el) { if (el && el !== tipFor) return; tip.hidden = true; tipFor?.removeAttribute('aria-describedby'); tipFor = null; }
  library.addEventListener('pointerover', (ev) => { const el = ev.target.closest('.item'); if (el && el !== tipFor) showTip(el); });
  library.addEventListener('pointerout', (ev) => { const el = ev.target.closest('.item'); if (el && !el.contains(ev.relatedTarget)) hideTip(el); });
  library.addEventListener('focusin', (ev) => { const el = ev.target.closest('.item'); if (el) showTip(el); });
  library.addEventListener('focusout', (ev) => { const el = ev.target.closest('.item'); if (el) hideTip(el); });
  addEventListener('scroll', () => hideTip(), { passive: true });
  const stopTip = () => { if (!location.hash.startsWith('#/stories')) { tip.remove(); removeEventListener('hashchange', stopTip); } };
  addEventListener('hashchange', stopTip);

  library.addEventListener('click', (ev) => {
    const el = ev.target.closest('.item');
    if (!el) return;
    if (hoverMode.matches) {
      const it = byKey.get(el.dataset.key); if (!it) return;
      sound.book(); hideTip();
      if (it.external) open(it.href, '_blank', 'noopener'); else location.hash = it.href;
      return;
    }
    if (el !== selectedEl) select(el);
  });
  library.addEventListener('keydown', (ev) => {
    const all = [...library.querySelectorAll('.item')];
    const cur = all.indexOf(document.activeElement);
    if (cur < 0) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
    if (step === undefined) return;
    ev.preventDefault();
    const target = all[Math.max(0, Math.min(all.length - 1, cur + step))];
    if (hoverMode.matches) target.focus(); else select(target, { focus: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  const first = (selectedKey && library.querySelector(`.item[data-key="${CSS.escape(selectedKey)}"]`)) || library.querySelector('.item');
  if (first && !hoverMode.matches) requestAnimationFrame(() => select(first, { quiet: true }));
  if (rare.length) showVision(rare[0]);
  library.dataset.ready = 'true';
}
