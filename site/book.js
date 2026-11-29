// Long novels read as a printed book: it lies closed on the desk, opens at its cover,
// and is read two pages at a time, turned one leaf at a time, until the back cover.
// The text is set into pages in the browser, so it fits whatever screen it is read on.
// Each chapter (each heading in the novel's Markdown) opens on a fresh double page.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const ORNAMENT = '<svg class="orn" viewBox="0 0 120 12" aria-hidden="true"><path d="M0 6h48M72 6h48" stroke="currentColor" stroke-width=".8"/><path d="M60 1 65 6 60 11 55 6Z" fill="currentColor"/><circle cx="51" cy="6" r="1.4" fill="currentColor"/><circle cx="69" cy="6" r="1.4" fill="currentColor"/></svg>';
const EMBLEM = '<svg class="emblem" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.2"><path d="M20 2 38 20 20 38 2 20Z"/><path d="M20 10 30 20 20 30 10 20Z"/></g><circle cx="20" cy="20" r="2.4" fill="currentColor"/></svg>';

// Split a paragraph's HTML into words and tags, so it can break across pages.
const tokenize = (html) => html.match(/<[^>]+>|[^<\s]+\s*|\s+/g) || [];
const VOID_TAG = /^<(br|img|hr|wbr)\b/i;
function openTags(tokens) {
  const stack = [];
  for (const t of tokens) {
    if (!t.startsWith('<') || VOID_TAG.test(t) || t.endsWith('/>')) continue;
    if (t.startsWith('</')) stack.pop(); else stack.push(t);
  }
  return stack;
}

// Pages that are part of the binding rather than the text
const BINDING = new Set(['void', 'cover', 'endpaper', 'frontispiece', 'back-cover']);

export async function bookView(main, h, id, startPage) {
  const { get, sound, esc, KIND, readingTime } = h;
  const b = await get(`stories/${id}.json`);
  // the book's own symbol (its note's `symbol` property in the lore repo), else Artheria's diamond
  const symbol = b.symbol ? `<img class="emblem symbol" src="${esc(b.symbol)}" alt="">` : EMBLEM;

  // Pictures must be loaded before the type is set, or each measures as zero height and
  // its page overflows. Load them all first (cached afterwards), and never lazily.
  const pictures = [...new Set([...b.html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).concat(b.symbol || [], b.frontispiece || []))];
  await Promise.all(pictures.map((s) => new Promise((done) => {
    const im = new Image(); im.onload = im.onerror = done; im.src = s;
  })));

  // Pictures must be loaded before the type is set, or each measures as zero height and
  // its page overflows. Load them all first (cached afterwards), and never lazily.
  const pictures = [...new Set([...b.html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]))];
  await Promise.all(pictures.map((s) => new Promise((done) => {
    const im = new Image(); im.onload = im.onerror = done; im.src = s;
  })));

  // ---------- chapters ----------
  const src = document.createElement('div');
  src.innerHTML = b.html;
  src.querySelectorAll('img').forEach((im) => { im.loading = 'eager'; });
  const front = []; const chapters = []; let cur = null; let n = 0;
  for (const node of [...src.children]) {
    if (/^H[12]$/.test(node.tagName)) { cur = { title: node.textContent.trim(), blocks: [] }; chapters.push(cur); continue; }
    node.dataset.b = String(n++);
    (cur ? cur.blocks : front).push(node);
  }
  if (!chapters.length) chapters.push({ title: b.title, blocks: front.splice(0) });

  main.innerHTML = `
    <article class="reader-book">
      <nav class="tome-bar" aria-label="Book">
        <a href="#/stories/${b.tales_of_olde ? 'olde' : 'story'}~${esc(b.id)}">Back to the bookshelf</a>
        <label class="tome-chapters">Chapter <select id="tomeChapter">${chapters.map((c, i) => `<option value="${i}">${esc(c.title)}</option>`).join('')}</select></label>
        <span class="tome-folio" id="tomeFolio" aria-live="polite"></span>
      </nav>
      <div class="tome" id="tome" title="Turn pages with the arrow keys, by clicking a page, or by swiping">
        <div class="spread" id="spread"></div>
        <button type="button" class="turn prev" id="turnPrev" aria-label="Turn back a page">‹</button>
        <button type="button" class="turn next" id="turnNext" aria-label="Turn to the next page">›</button>
      </div>
      <div class="tome-measure" id="tomeMeasure" aria-hidden="true"></div>
    </article>`;

  const tome = document.getElementById('tome');
  const spread = document.getElementById('spread');
  const measure = document.getElementById('tomeMeasure');
  const folio = document.getElementById('tomeFolio');
  const chapterSel = document.getElementById('tomeChapter');

  let pages = []; let two = true; let pos = 0; let busy = false; let contentsAt = 0;

  // ---------- sizing: the book fills the reading area ----------
  function size() {
    const width = tome.clientWidth;
    two = width >= 760;
    const top = tome.getBoundingClientRect().top + scrollY;
    const ph = Math.floor(Math.max(380, innerHeight - top - 34));
    const pw = Math.floor(two ? (width - 44) / 2 : Math.min(width - 26, 680));
    const fs = Math.max(15, Math.min(22, Math.min(pw / 32, ph / 30)));
    const pad = Math.round(Math.min(pw * 0.09, ph * 0.075, 90));
    for (const el of [tome, measure]) {
      el.style.setProperty('--pw', `${pw}px`); el.style.setProperty('--ph', `${ph}px`);
      el.style.setProperty('--fs', `${fs.toFixed(1)}px`); el.style.setProperty('--pad', `${pad}px`);
    }
    tome.classList.toggle('single', !two);
  }

  // ---------- setting the type ----------
  function paginate() {
    pages = [];
    measure.innerHTML = '<div class="sheet"><div class="sheet-head"></div><div class="sheet-body"></div><div class="sheet-foot"></div></div>';
    const body = measure.querySelector('.sheet-body');
    const fits = () => body.scrollHeight <= body.clientHeight + 1;
    let chapterTitle = '';
    // A picture that does not fit in the space left waits for the top of the next page,
    // and the text after it fills the gap instead (as a printed book sets its plates).
    let waiting = null;
    const flush = (cls = '') => {
      pages.push({ html: body.innerHTML, chapter: chapterTitle, cls }); body.innerHTML = '';
      if (waiting) { const w = waiting; waiting = null; place(w); }
    };
    const binding = (cls, html = '') => pages.push({ cls, html, chapter: '' });

    // the front of the book: cover, endpaper, title, contents
    if (two) binding('void');
    binding('cover', `
      <div class="cover-art">
        <span class="cover-kind">${esc(KIND[b.kind] || 'A novel')}</span>
        <h1>${esc(b.title)}</h1>
        ${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}
        ${symbol}
        <span class="cover-foot">Artheria</span>
      </div>`);
    // the page facing the title: the book's frontispiece (its note's `frontispiece`
    // property in the lore repo), else a marbled endpaper
    if (b.frontispiece) binding('frontispiece', `<figure class="frontis"><img src="${esc(b.frontispiece)}" alt=""></figure>`);
    else binding('endpaper');
    pages.push({ cls: 'title-page', chapter: '', html: `
      <div class="tp">
        <p class="tp-kind">${esc(KIND[b.kind] || 'A novel')}</p>
        <h1>${esc(b.title)}</h1>
        ${b.subtitle ? `<p class="tp-sub">${esc(b.subtitle)}</p>` : ''}
        ${ORNAMENT}
        ${front.map((f) => f.outerHTML).join('')}
        <p class="tp-time">${esc(readingTime(b.words))}</p>
      </div>` });
    contentsAt = pages.length;
    pages.push({ cls: 'contents-page', chapter: '', html: '' });

    const place = (node) => {
      body.append(node);
      if (fits()) return;
      node.remove();
      if (node.tagName === 'FIGURE' && body.childElementCount && !waiting) { waiting = node; return; }
      if (node.tagName === 'P' || node.tagName === 'BLOCKQUOTE') {
        const tokens = tokenize(node.innerHTML);
        const part = node.cloneNode(false);
        body.append(part);
        let lo = 0; let hi = tokens.length - 1;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; part.innerHTML = tokens.slice(0, mid).join(''); if (fits()) lo = mid; else hi = mid - 1; }
        const words = tokens.slice(0, lo).filter((t) => !t.startsWith('<') && t.trim()).length;
        if (words >= 4) {
          part.innerHTML = tokens.slice(0, lo).join('');
          flush();
          const rest = node.cloneNode(false); rest.classList.add('cont');
          rest.innerHTML = openTags(tokens.slice(0, lo)).join('') + tokens.slice(lo).join('');
          place(rest);
          return;
        }
        part.remove();
      }
      if (!body.childElementCount) { body.append(node); flush(); return; } // taller than a page: let it clip
      flush();
      place(node);
    };

    chapters.forEach((ch, i) => {
      if (body.childElementCount) flush();
      if (two && pages.length % 2 === 1) pages.push({ html: `<div class="flourish">${ORNAMENT}</div>`, chapter: chapterTitle, cls: 'blank' });
      chapterTitle = ch.title;
      ch.start = pages.length;
      body.innerHTML = `<header class="chapter-open"><p class="chapter-kicker">${chapters.length < 2 ? 'Here the tale begins' : /^(chapter|prologue|epilogue|interlude|part|book|act)\b/i.test(ch.title) ? '' : `Chapter ${i + 1}`}</p><h2>${esc(ch.title)}</h2>${ORNAMENT}</header>`;
      let first = true;
      for (const blk of ch.blocks) {
        const node = blk.cloneNode(true);
        if (first && node.tagName === 'P') { node.classList.add('opening'); first = false; }
        place(node);
      }
      if (body.childElementCount || waiting) flush();
      if (body.childElementCount) flush();
    });

    // the back of the book: endpaper on the right, then the closed back cover
    if (two && pages.length % 2 === 0) pages.push({ html: '', chapter: chapterTitle, cls: 'blank' });
    binding('endpaper');
    binding('back-cover', `<div class="cover-art back">${symbol}<span class="cover-foot">Artheria</span></div>`);
    if (two) binding('void');

    const first = pages.findIndex((p) => !BINDING.has(p.cls));
    pages.forEach((p, i) => { p.folio = BINDING.has(p.cls) || p.cls === 'blank' ? '' : String(i - first + 1); });
    pages[contentsAt].html = `<div class="toc"><h2>Contents</h2><ol>${chapters.map((c) => `
      <li><button type="button" data-goto="${c.start}"><span>${esc(c.title)}</span><span class="dots"></span><span>${pages[c.start].folio}</span></button></li>`).join('')}</ol></div>`;
    pages.forEach((p) => { const m = /data-b="(\d+)"/.exec(p.html); p.anchor = m ? Number(m[1]) : null; });
    measure.innerHTML = '';
  }

  // ---------- drawing ----------
  const sheet = (i, side) => {
    const p = pages[i];
    if (!p || p.cls === 'void') return `<div class="sheet ${side} void"></div>`;
    if (BINDING.has(p.cls)) return `<div class="sheet ${side} ${p.cls}" data-i="${i}">${p.html}</div>`;
    const plain = p.cls === 'blank' || p.cls === 'title-page' || p.cls === 'contents-page';
    const head = plain ? '' : side === 'left' ? esc(b.title) : esc(p.chapter);
    return `<div class="sheet ${side} ${p.cls || ''}" data-i="${i}"><div class="sheet-head">${head}</div><div class="sheet-body">${p.html}</div><div class="sheet-foot">${p.folio}</div></div>`;
  };
  const spreadStart = (i) => (two ? i - (i % 2) : i);
  // a closed book sits in the middle of the desk, not on one half of it
  const closedState = (start) => {
    if (!two) return pages[start]?.cls === 'cover' ? 'closed-front' : pages[start]?.cls === 'back-cover' ? 'closed-back' : '';
    if (pages[start]?.cls === 'void') return 'closed-front';
    if (pages[start + 1]?.cls === 'void') return 'closed-back';
    return '';
  };
  const setClosed = (start) => {
    spread.classList.remove('closed-front', 'closed-back');
    const c = closedState(start); if (c) spread.classList.add(c);
  };

  function draw() {
    setClosed(pos);
    spread.innerHTML = two ? sheet(pos, 'left') + sheet(pos + 1, 'right') : sheet(pos, 'single');
    const shown = (two ? [pos, pos + 1] : [pos]).map((i) => pages[i]?.folio).filter(Boolean);
    const total = pages.filter((p) => p.folio).length;
    const state = closedState(pos);
    folio.textContent = state === 'closed-front' ? 'The cover' : state === 'closed-back' ? 'The back cover'
      : shown.length ? `${shown.length > 1 ? 'Pages' : 'Page'} ${shown.join('–')} of ${total}` : 'Front matter';
    const ch = chapters.reduce((k, c, i) => (c.start <= pos + (two ? 1 : 0) ? i : k), 0);
    chapterSel.value = String(ch);
    document.getElementById('turnPrev').disabled = pos === 0;
    document.getElementById('turnNext').disabled = pos + (two ? 2 : 1) >= pages.length;
    history.replaceState(null, '', `#/read/${b.id}/${pos + 1}`);
  }

  function flip(dir) {
    if (busy) return;
    const step = two ? 2 : 1;
    const target = pos + dir * step;
    if (target < 0 || target >= pages.length) return;
    sound.page();
    if (reduce.matches) { pos = target; draw(); return; }
    busy = true;
    setClosed(target);
    if (two) {
      spread.innerHTML = dir > 0
        ? sheet(pos, 'left') + sheet(target + 1, 'right') + `<div class="flipper fwd"><div class="face front">${sheet(pos + 1, 'right')}</div><div class="face back">${sheet(target, 'left')}</div></div>`
        : sheet(target, 'left') + sheet(pos + 1, 'right') + `<div class="flipper bwd"><div class="face front">${sheet(pos, 'left')}</div><div class="face back">${sheet(target + 1, 'right')}</div></div>`;
    } else {
      spread.innerHTML = dir > 0
        ? sheet(target, 'single') + `<div class="flipper fwd"><div class="face front">${sheet(pos, 'single')}</div><div class="face back"><div class="sheet single verso"></div></div></div>`
        : sheet(pos, 'single') + `<div class="flipper unflip"><div class="face front">${sheet(target, 'single')}</div><div class="face back"><div class="sheet single verso"></div></div></div>`;
    }
    const done = () => { if (!busy) return; busy = false; pos = target; draw(); };
    spread.querySelector('.flipper').addEventListener('animationend', done, { once: true });
    setTimeout(done, 1100);
  }

  function goTo(i, { quiet = false } = {}) {
    const t = Math.max(0, Math.min(pages.length - 1, spreadStart(i)));
    if (t === pos) return;
    if (!quiet) sound.page();
    pos = t; draw();
  }

  // ---------- controls ----------
  document.getElementById('turnPrev').addEventListener('click', () => flip(-1));
  document.getElementById('turnNext').addEventListener('click', () => flip(1));
  chapterSel.addEventListener('change', () => goTo(chapters[Number(chapterSel.value)].start));
  spread.addEventListener('click', (ev) => {
    const go = ev.target.closest('[data-goto]');
    if (go) { goTo(Number(go.dataset.goto)); return; }
    if (ev.target.closest('a, button, select')) return;
    const state = closedState(pos);
    if (state) { flip(state === 'closed-front' ? 1 : -1); return; }
    const r = spread.getBoundingClientRect();
    flip(ev.clientX - r.left > r.width / 2 ? 1 : -1);
  });
  let sx = null;
  spread.addEventListener('pointerdown', (ev) => { sx = ev.clientX; });
  spread.addEventListener('pointerup', (ev) => { if (sx !== null && Math.abs(ev.clientX - sx) > 50) { ev.preventDefault(); flip(ev.clientX < sx ? 1 : -1); } sx = null; });
  const onKey = (ev) => {
    if (ev.target.closest('input, select, textarea')) return;
    if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); flip(1); }
    else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); flip(-1); }
    else if (ev.key === 'Home') goTo(0);
    else if (ev.key === 'End') goTo(pages.length - 1);
  };
  addEventListener('keydown', onKey);

  // re-set the type when the reading area changes size, keeping your place
  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const anchor = pages[pos]?.anchor ?? pages[pos + 1]?.anchor;
      const cls = pages[pos]?.cls; const nextCls = pages[pos + 1]?.cls;
      size(); paginate();
      let at;
      if (anchor != null) at = Math.max(0, pages.findIndex((p) => p.anchor != null && p.anchor >= anchor));
      else at = Math.max(0, pages.findIndex((p) => p.cls === nextCls || p.cls === cls));
      pos = spreadStart(at); draw();
    }, 250);
  };
  addEventListener('resize', onResize);
  const leave = () => {
    if (location.hash.startsWith(`#/read/${b.id}`)) return;
    removeEventListener('keydown', onKey); removeEventListener('resize', onResize); removeEventListener('hashchange', leave);
  };
  addEventListener('hashchange', leave);

  await document.fonts?.ready;
  size(); paginate();
  pos = spreadStart(Math.max(0, Math.min(pages.length - 1, (Number(startPage) || 1) - 1)));
  draw();
}
