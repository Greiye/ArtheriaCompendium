// The library shelves. The rare books and the Tales of Olde stand on their own
// shelves; below them, four shelves at a time, every entry in the lore sits as
// something you could pick up — statues of its characters and gods, relics, scraps
// of paper, rolled maps, specimen jars, and more books — with old unlabelled tomes,
// candles and pots between them. Large buttons either side turn to the next four
// shelves or back, round and round.
//
// Everything is modelled in 3D from primitives (shelf3d.js): the shelf shows each
// thing as a still picture, and taking one down opens it in a live view beside its
// card, to turn, zoom and move about. Without WebGL the shelf falls back to drawings.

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
  const three = await import('./shelf3d.js').catch(() => null);
  let studio = null;
  try { studio = three && three.createStudio(); } catch { studio = null; }
  const lists = await Promise.all(index.categories.map((c) => get(`${c.id}.json`)));
  // rare books (the lore repo's Rare Books/ notes, built into featured.json), shown face out on the top shelf
  const featured = await fetch('featured.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const rare = (featured?.books || []).map((b) => ({
    key: `featured~${b.id}`, shape: 'featured', title: b.title, subtitle: b.author ? `by ${b.author}${b.credit ? `. ${b.credit}` : ''}` : null, readLabel: b.entry ? 'Read the document' : null,
    label: b.entry ? (b.kind || 'A document') : 'A rare book of great renown', blurb: b.blurb, details: b.details || [],
    href: b.entry || b.link, external: !b.entry, action: b.entry ? 'Read it here' : (b.linkLabel || 'Find the book'), links: b.related || [], cover: b.cover || {}, author: b.author,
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

  // The pictures and type painted onto the models must be ready before they are drawn.
  const loaded = new Map();
  const loadImage = (src) => new Promise((done) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { loaded.set(src, im); done(); }; im.onerror = () => done(); im.src = src;
  });
  if (studio) {
    const srcs = [...stories.results.map((b) => b.symbol), ...rare.map((b) => b.cover?.image)].filter(Boolean);
    await Promise.all([...new Set(srcs)].map(loadImage).concat(document.fonts ? [document.fonts.load('20px "IM Fell English"').catch(() => {})] : []));
  }
  const phone = matchMedia('(max-width: 900px)').matches;
  const env = { CLOTH, hash, phone, symbolImage: (s) => loaded.get(s) || null, coverImage: (s) => loaded.get(s) || null };
  const picture = (key, it) => {
    const k = `${key}${phone ? '~p' : ''}`;
    try { return { ...studio.picture(k, it, env), key: k }; } catch { return null; }
  };
  // a shelf picture: its PNG fills in as soon as it is ready (studio.hydrate)
  const picImg = (pic, cls = '') => `<img class="r3d${cls}"${pic.url ? ` src="${pic.url}"` : ''} data-pic="${esc(pic.key)}" width="${pic.w}" height="${pic.h}" alt="" draggable="false" decoding="async">`;
  const hydrate = (root) => studio?.hydrate(root);

  main.innerHTML = `
    <section class="library${studio ? ' in-3d' : ''}" aria-label="The library shelves">
      ${rare.length ? `
      <div class="featured-row">
        <div class="shelf featured" role="group" aria-label="${esc(featured.label)}">
          <div class="vision" id="vision" aria-hidden="true"></div>
          ${rare.map((b) => `
            <button type="button" class="item item-featured" data-key="${esc(b.key)}" aria-haspopup="dialog" aria-label="${esc(b.title)}${b.author ? `, by ${esc(b.author)}` : ''}"
              style="${coverVars(b)}">
              ${(() => { const pic = studio && picture(b.key, b); return pic
                ? picImg(pic)
                : `${coverHTML(b)}<span class="stand" aria-hidden="true"></span>`; })()}
            </button>`).join('')}
        </div>
        <button type="button" class="shelf-turn feat-turn prev" id="featPrev" aria-label="Earlier books on this shelf" hidden>‹</button>
        <button type="button" class="shelf-turn feat-turn next" id="featNext" aria-label="More books on this shelf" hidden>›</button>
        <div class="plank featured-plank"><span class="plaque">${esc(featured.label)}</span></div>
      </div>` : ''}
      ${olde.length ? '<div class="olde-rows" id="oldeRows" role="group" aria-label="Tales of Olde"></div>' : ''}
      <div class="rows-wrap" role="group" aria-label="The lore's shelves" aria-roledescription="carousel">
        <button type="button" class="shelf-turn prev" id="shelfPrev" aria-label="The four shelves before these">‹</button>
        <div class="rows" id="rows" aria-live="polite"></div>
        <button type="button" class="shelf-turn next" id="shelfNext" aria-label="The next four shelves">›</button>
      </div>
      <p class="rows-count" id="rowsCount" aria-hidden="true"></p>
    </section>`;

  const rowsEl = document.getElementById('rows');
  hydrate(main.querySelector('.featured-row') || main);
  // the top shelf scrolls sideways when its books don't fit: buttons show only then
  {
    const fs = main.querySelector('.shelf.featured'); const fp = main.querySelector('#featPrev'); const fn = main.querySelector('#featNext');
    if (fs && fp && fn) {
      const paint = () => {
        const over = fs.scrollWidth > fs.clientWidth + 4;
        fp.hidden = !over || fs.scrollLeft < 4; fn.hidden = !over || fs.scrollLeft > fs.scrollWidth - fs.clientWidth - 4;
      };
      const by = (d) => fs.scrollBy({ left: d * fs.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      fp.addEventListener('click', () => by(-1)); fn.addEventListener('click', () => by(1));
      fs.addEventListener('scroll', paint, { passive: true }); addEventListener('resize', paint);
      paint(); setTimeout(paint, 800); // again once the 3D covers have their size
    }
  }
  const library = main.querySelector('.library');

  // ---------- drawing each thing ----------
  // Every book bears a symbol on its cover and spine: its own, when its note in the lore
  // repo names one (the `symbol` property), else the diamond of Artheria.
  const mark = (it, cls) => (it.symbol
    ? `<img class="${cls} symbol" src="${esc(it.symbol)}" alt="" loading="lazy" draggable="false">`
    : `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 37 20 20 37 3 20Z M20 11 29 20 20 29 11 20Z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="20" cy="20" r="2" fill="currentColor"/></svg>`);
  let serial = 0;
  function render(it) {
    const id = serial++;
    if (studio) {
      const pic = it.filler ? picture(`filler~${it.shape}~${it.seed}`, it) : picture(it.key, it);
      if (pic) {
        const img = picImg(pic, pic.glow ? ' glow' : '');
        if (it.filler) return { width: pic.w, html: `<span class="filler f3d${pic.flame ? ' candle' : ''}" aria-hidden="true">${img}</span>` };
        return { width: pic.w, html: `<button type="button" class="item item-3d item-${it.shape}" data-key="${esc(it.key)}" data-n="${id}" aria-haspopup="dialog" aria-label="${esc(it.title)}" title="${esc(it.title)}">${img}</button>` };
      }
    }
    if (it.filler) return fillerHtml(it);
    const [cloth, ink] = CLOTH[hash(it.key) % CLOTH.length];
    const r = rng(hash(it.key));
    const attrs = `type="button" class="item item-${it.shape}" data-key="${esc(it.key)}" data-n="${id}" aria-haspopup="dialog" aria-label="${esc(it.title)}" title="${esc(it.title)}"`;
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

  // ---------- the lore's shelves, four at a time ----------
  // Only one page of shelves is ever in the page: 4 shelves of 10 to 15 things each,
  // as many as the width allows. The buttons turn to the next page or back, wrapping
  // round at either end.
  const ROWS = 4;
  // as many as fit the shelf's inside width (a thing takes about 72px with its share of
  // the oddments between), never fewer than 10 nor more than 15; a phone's narrow shelf
  // scrolls sideways to hold its 10
  const shelfRoom = () => {
    const probe = document.createElement('div'); probe.className = 'shelf'; probe.style.visibility = 'hidden';
    rowsEl.append(probe); const cs = getComputedStyle(probe);
    const room = probe.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); probe.remove();
    return room;
  };
  const perShelf = () => Math.max(10, Math.min(15, Math.floor(shelfRoom() / 72)));
  const FILL = ['tome', 'tome', 'stack', 'candle', 'pot'];
  let per = 0; let pageAt = 0;
  const pageCount = () => Math.max(1, Math.ceil(items.length / (per * ROWS)));
  function showPage(n, { dir = 0 } = {}) {
    per = perShelf();
    const total = pageCount(); pageAt = ((n % total) + total) % total;
    const start = pageAt * per * ROWS;
    const fr = rng(500 + pageAt); // the same page always holds the same oddments
    const shelves = [];
    for (let row = 0; row < ROWS; row++) {
      const slice = items.slice(start + row * per, start + (row + 1) * per);
      if (!slice.length) break;
      const cells = [];
      slice.forEach((it, i) => {
        cells.push(render(it).html);
        if (i < slice.length - 1 && fr() < 0.14) cells.push(render({ filler: true, shape: FILL[Math.floor(fr() * FILL.length)], seed: Math.floor(fr() * 1e6) }).html);
      });
      shelves.push(`<div class="shelf-row"><div class="shelf" role="group" aria-label="Shelf ${pageAt * ROWS + row + 1}">${cells.join('')}</div><div class="plank" aria-hidden="true"></div></div>`);
    }
    rowsEl.innerHTML = shelves.join('');
    hydrate(rowsEl);
    fitShelves();
    rowsEl.dataset.dir = String(dir);
    rowsEl.classList.remove('turning'); void rowsEl.offsetWidth; if (dir) rowsEl.classList.add('turning');
    document.getElementById('rowsCount').textContent = `Shelves ${pageAt * ROWS + 1}–${pageAt * ROWS + shelves.length} · page ${pageAt + 1} of ${total}`;
    studio?.trim?.();
    if (studio) prepare(pageAt + 1);
  }
  // While the browser is idle, draw the next page's things a few at a time, so turning
  // to it is instant (their pictures then wait in the studio's cache).
  let prepJob = 0;
  function prepare(n) {
    const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 120));
    const cancel = window.cancelIdleCallback || clearTimeout;
    cancel(prepJob);
    const total = pageCount(); const pg = ((n % total) + total) % total;
    const todo = items.slice(pg * per * ROWS, (pg + 1) * per * ROWS);
    const step = (deadline) => {
      // never while something is taken down: the live view has the GPU to itself
      if (pop) { prepJob = setTimeout(() => { prepJob = idle(step); }, 1500); return; }
      while (todo.length && deadline.timeRemaining() > 4) { const it = todo.shift(); picture(it.key, it); }
      if (todo.length && location.hash.startsWith('#/stories')) prepJob = idle(step);
    };
    prepJob = idle(step);
  }
  // A crowded shelf shrinks its things to fit (down to 60% of their size); a phone's
  // shelf that still cannot hold them scrolls sideways.
  function fitShelves() {
    for (const shelf of rowsEl.querySelectorAll('.shelf')) {
      const imgs = [...shelf.querySelectorAll('img.r3d')];
      imgs.forEach((im) => { im.style.width = ''; im.style.height = ''; });
      if (shelf.scrollWidth <= shelf.clientWidth + 1) continue;
      const cs = getComputedStyle(shelf); const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const gaps = (shelf.children.length - 1) * (parseFloat(cs.columnGap) || 0);
      const things = imgs.reduce((sum, im) => sum + im.width, 0);
      const k = Math.max(0.6, Math.min(1, (shelf.clientWidth - pad - gaps - 2) / things));
      imgs.forEach((im) => { im.style.width = `${Math.round(im.width * k)}px`; im.style.height = 'auto'; });
      shelf.querySelectorAll('.item-3d').forEach((b) => { b.style.width = 'auto'; });
    }
  }
  const turn = (d) => { sound.book(); showPage(pageAt + d, { dir: d }); };
  document.getElementById('shelfPrev').addEventListener('click', () => turn(-1));
  document.getElementById('shelfNext').addEventListener('click', () => turn(1));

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
    hydrate(oldeEl);
  }
  // open on the page that holds the thing a link points at, else the first
  const linked = selectedKey ? items.findIndex((it) => it.key === selectedKey) : -1;
  per = perShelf();
  showPage(linked >= 0 ? Math.floor(linked / (per * ROWS)) : 0);
  // re-shelve when the width changes enough to hold a different number per shelf
  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (perShelf() !== per) showPage(Math.floor((pageAt * per * ROWS) / (perShelf() * ROWS))); else fitShelves(); }, 200); };
  addEventListener('resize', onResize);
  // let go of everything once this page is left
  const stop = () => { clearTimeout(visionTimer); clearTimeout(resizeTimer); removeEventListener('resize', onResize); removeEventListener('hashchange', stopIfLeft); };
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
      ${it.visions.map((v) => `<figure class="v-layer v-scene"><img src="${esc(v.src)}" alt="${esc(v.alt || '')}" decoding="async" loading="lazy">${v.caption ? `<figcaption>${esc(v.caption)}</figcaption>` : ''}</figure>`).join('')}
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

  // ---------- taking something down ----------
  // Clicking a thing on the shelf takes it down: its model rises out of the shelf into
  // the middle of the room with its card beside it (beneath it on a phone). The model
  // turns by dragging or press and hold, zooms by pinching or scrolling, and moves with
  // two fingers or the right mouse button.
  const byKey = new Map([...rare, ...olde, ...items].map((it) => [it.key, it]));
  const clip = (t, n) => (t && t.length > n ? `${t.slice(0, t.lastIndexOf(' ', n))}…` : t || '');
  const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; d.querySelectorAll('h1,h2,h3,h4,figure,table,hr').forEach((x) => x.remove()); return [...d.querySelectorAll('p,li,blockquote')].map((x) => x.textContent.trim()).filter(Boolean); };
  // More of the thing than the shelf card shows: the opening of a story, or the entry's own words.
  async function preview(it) {
    const [kind, id] = it.key.split('~');
    try {
      if (kind === 'story' || kind === 'olde') {
        const s = stories.results.find((b) => b.id === id);
        if (s && !s.article) return textOf((await get(`stories/${id}.json`)).html);
        if (s?.article) return textOf((await get(`articles/${s.article}.json`)).html);
      } else if (kind !== 'featured') {
        const e = await get(`${kind}/${id}.json`);
        return [...textOf(e.summary_html), ...(e.notes || []).flatMap((n) => textOf(n.html))];
      }
    } catch { /* the card keeps its blurb */ }
    return it.blurb ? [it.blurb] : [];
  }
  const firstWords = (paras, n) => {
    const out = []; let used = 0;
    for (const p of paras) { if (used >= n) break; const t = clip(p, n - used); out.push(t); used += t.length; }
    return out;
  };

  let pop = null;
  function close() {
    if (!pop) return;
    const { el, viewer, from } = pop; pop = null;
    el.classList.remove('open'); el.classList.add('closing');
    document.documentElement.classList.remove('popped');
    removeEventListener('keydown', onKey, true);
    setTimeout(() => { viewer?.destroy(); el.remove(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
    history.replaceState(null, '', '#/stories');
    from?.focus({ preventScroll: true });
  }
  function onKey(ev) {
    if (!pop) return;
    if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
    if (ev.key === 'Tab') { // keep the focus inside the open dialog
      const f = [...pop.el.querySelectorAll('button, a[href], canvas[tabindex]')];
      const i = f.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
    }
  }

  function takeDown(itemEl, { quiet = false } = {}) {
    const it = byKey.get(itemEl.dataset.key);
    if (!it) return;
    if (pop) close();
    hideTip();
    if (!quiet) sound.book();
    showVision(it);
    const isBook = it.shape === 'book' || it.shape === 'featured';
    const read = it.external ? (it.action || 'Find the book') : it.readLabel || (isBook ? 'Read the book' : 'Open the entry');
    const el = document.createElement('div');
    el.className = 'takedown'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tdTitle');
    el.innerHTML = `
      <div class="td-backdrop" data-close></div>
      <div class="td-inner">
        ${studio ? `<div class="td-stage">
          <canvas class="td-canvas" tabindex="0" aria-label="${esc(it.title)} in 3D. Drag to turn it, pinch or scroll to zoom, two fingers or right-drag to move it."></canvas>
          <p class="td-hint">${matchMedia('(pointer: coarse)').matches ? 'Drag to turn · pinch to zoom · two fingers to move' : 'Drag to turn · scroll to zoom · right-drag to move'}</p>
        </div>` : ''}
        <article class="td-card page">
          <button type="button" class="td-close" data-close aria-label="Put it back">×</button>
          <p class="kind">${esc(it.label)}</p>
          <h2 class="td-title" id="tdTitle">${esc(it.title)}</h2>
          ${it.subtitle ? `<p class="detail-sub">${esc(it.subtitle)}</p>` : ''}
          ${it.details?.length ? `<p class="detail-facts">${it.details.map(esc).join('. ')}.</p>` : ''}
          <div class="td-text">${it.blurb ? `<p>${esc(it.blurb)}</p>` : ''}</div>
          <p class="td-actions">
            <a class="read" href="${esc(it.href)}"${it.external ? ' target="_blank" rel="noopener"' : ''}>${esc(read)}</a>
            ${(it.links || []).map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}
            ${it.source ? `<a href="${esc(it.source)}" target="_blank" rel="noopener">${esc(it.sourceLabel)}</a>` : ''}
          </p>
        </article>
      </div>`;
    document.body.append(el);
    document.documentElement.classList.add('popped');
    let viewer = null;
    if (studio) {
      try { viewer = three.createViewer(el.querySelector('.td-canvas'), it, env); } catch { el.querySelector('.td-stage').remove(); }
    }
    pop = { el, viewer, from: itemEl };

    // the model rises from where it stood on the shelf
    const stage = el.querySelector('.td-stage');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (stage && !still) {
      const a = itemEl.getBoundingClientRect(); const b = stage.getBoundingClientRect();
      const sc = Math.max(0.12, Math.min(a.width / b.width, a.height / b.height));
      stage.style.transform = `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${sc})`;
      stage.style.opacity = '0.4';
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('open');
      if (stage) { stage.style.transform = ''; stage.style.opacity = ''; }
    }));
    el.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) close(); });
    el.querySelector('.td-card a.read').addEventListener('click', () => { if (!it.external) { sound.book(); pop?.viewer?.destroy(); pop = null; document.documentElement.classList.remove('popped'); el.remove(); } });
    addEventListener('keydown', onKey, true);
    el.querySelector('.td-close').focus({ preventScroll: true });
    history.replaceState(null, '', `#/stories/${it.key}`);

    // then fills its card with more of the text
    preview(it).then((paras) => {
      if (pop?.el !== el) return;
      // a taste, not the text: the first one or two paragraphs, never more than will sit
      // in the card without scrolling
      const words = firstWords(paras.slice(0, 2), phone ? 380 : 520);
      if (words.length) el.querySelector('.td-text').innerHTML = words.map((t) => `<p>${esc(t)}</p>`).join('');
    });
  }
  const stopPop = () => { if (!location.hash.startsWith('#/stories')) { if (pop) { pop.viewer?.destroy(); pop.el.remove(); pop = null; document.documentElement.classList.remove('popped'); removeEventListener('keydown', onKey, true); } removeEventListener('hashchange', stopPop); } };
  addEventListener('hashchange', stopPop);

  // Desktop: hovering shows a short card beside the thing.
  const hoverMode = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px)');
  const tip = document.createElement('div');
  tip.className = 'shelf-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); tip.id = 'shelfTip';
  document.body.append(tip);
  let tipFor = null;
  function showTip(el) {
    const it = byKey.get(el.dataset.key);
    if (!it || !hoverMode.matches || pop) return;
    tipFor = el;
    showVision(it);
    tip.innerHTML = `
      <p class="kind">${esc(it.label)}</p>
      <strong>${esc(it.title)}</strong>
      ${it.subtitle ? `<em>${esc(it.subtitle)}</em>` : ''}
      ${it.details?.length ? `<span class="facts">${it.details.map(esc).join('. ')}.</span>` : ''}
      ${it.blurb ? `<p>${esc(clip(it.blurb, 260))}</p>` : ''}
      <span class="hint">Click to take it down</span>`;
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
    if (el) takeDown(el);
  });
  library.addEventListener('keydown', (ev) => {
    const all = [...library.querySelectorAll('.item')];
    const cur = all.indexOf(document.activeElement);
    if (cur < 0) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
    if (step === undefined) return;
    ev.preventDefault();
    const target = all[Math.max(0, Math.min(all.length - 1, cur + step))];
    target.focus();
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  // a link to #/stories/<key> opens with that thing taken down
  const chosen = selectedKey && library.querySelector(`.item[data-key="${CSS.escape(selectedKey)}"]`);
  if (chosen) requestAnimationFrame(() => { chosen.scrollIntoView({ block: 'center' }); takeDown(chosen, { quiet: true }); });
  if (rare.length) showVision(rare[0]);
  library.dataset.ready = 'true';
}
