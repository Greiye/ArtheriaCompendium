// Long novels read as a printed book: it lies closed on the desk, opens at its cover,
// and is read two pages at a time, turned one leaf at a time, until the back cover.
// The text is set into pages in the browser, so it fits whatever screen it is read on.
// Each chapter (each heading in the novel's Markdown) opens on a fresh double page.

import { makeLeaf, animate } from './leaf.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// The reader's paper: its stock (applied at once) and two effects heavy enough that
// switching them reloads the book (crumpled, folded). Kept per browser.
const PAPERS = { cream: 'Cream', white: 'White wove', kraft: 'Kraft', parchment: 'Parchment' };
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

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
        <details class="tome-paper" id="tomePaper">
          <summary>Paper</summary>
          <div class="tome-paper-menu">
            <fieldset><legend>Stock</legend>
              ${Object.entries(PAPERS).map(([k, label]) => `<label><input type="radio" name="paperStock" value="${k}"${pref('artheria-paper', 'cream') === k ? ' checked' : ''}> ${label}</label>`).join('')}
            </fieldset>
            <fieldset><legend>Wear <small>(reloads the book)</small></legend>
              <label><input type="checkbox" id="paperCrumpled"${pref('artheria-crumpled', 'off') === 'on' ? ' checked' : ''}> Crumpled</label>
              <label><input type="checkbox" id="paperFolded"${pref('artheria-folded', 'off') === 'on' ? ' checked' : ''}> Folded</label>
            </fieldset>
          </div>
        </details>
        <span class="tome-folio" id="tomeFolio" aria-live="polite"></span>
      </nav>
      <div class="tome" id="tome" title="Turn pages with the arrow keys, by clicking a page, or by swiping">
        <div class="spread" id="spread"></div>
        <button type="button" class="turn prev" id="turnPrev" aria-label="Turn back a page">‹</button>
        <button type="button" class="turn next" id="turnNext" aria-label="Turn to the next page">›</button>
      </div>
      <div class="tome-measure" id="tomeMeasure" aria-hidden="true"></div>
      <svg class="paper-defs" aria-hidden="true" width="0" height="0"><filter id="crumpleWarp"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter></svg>
    </article>`;

  const tome = document.getElementById('tome');
  tome.dataset.paper = pref('artheria-paper', 'cream');
  tome.classList.toggle('crumpled', pref('artheria-crumpled', 'off') === 'on');
  tome.classList.toggle('folded', pref('artheria-folded', 'off') === 'on');
  const wear = tome.classList.contains('crumpled') || tome.classList.contains('folded');
  const spread = document.getElementById('spread');
  const measure = document.getElementById('tomeMeasure');
  const folio = document.getElementById('tomeFolio');
  const chapterSel = document.getElementById('tomeChapter');

  let pages = []; let two = true; let pos = 0; let busy = false; let contentsAt = 0;
  let PW = 0; let PH = 0;

  // ---------- sizing: the book fills the reading area ----------
  function size() {
    const width = tome.clientWidth;
    two = width >= 760;
    const top = tome.getBoundingClientRect().top + scrollY;
    const ph = Math.floor(Math.max(380, innerHeight - top - 34));
    const pw = Math.floor(two ? (width - 44) / 2 : Math.min(width - 26, 680));
    PW = pw; PH = ph;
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
    return `<div class="sheet ${side} ${p.cls || ''}" data-i="${i}" style="--wear-x:${(i * 37) % 100}%;--wear-y:${(i * 61) % 100}%"><div class="sheet-head">${head}</div><div class="sheet-body">${p.html}</div><div class="sheet-foot">${p.folio}</div>${wear ? '<i class="paper-wear" aria-hidden="true"></i>' : ''}</div>`;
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

  // ---------- turning a leaf ----------
  // Every turn is one leaf on the spine. Forward: this spread's right page lifts and
  // lands on the left, showing the next spread's left page on its back. Backward is the
  // same leaf of the spread before, played from landed (1) back to flat (0). On a phone
  // the spine is the page's left edge and the leaf's back is blank.
  function turnFor(dir) {
    const step = two ? 2 : 1; const target = pos + dir * step;
    if (target < 0 || target >= pages.length) return null;
    const lo = dir > 0 ? pos : target; const hi = dir > 0 ? target : pos; // the leaf turns from spread lo to hi
    const under = two
      ? (dir > 0 ? sheet(pos, 'left') + sheet(target + 1, 'right') : sheet(target, 'left') + sheet(pos + 1, 'right'))
      : sheet(dir > 0 ? target : pos, 'single');
    const front = two ? sheet(lo + 1, 'right') : sheet(lo, 'single');
    const back = two ? sheet(hi, 'left') : '<div class="sheet single verso"></div>';
    return { dir, target, under, front, back, from: dir > 0 ? 0 : 1, to: dir > 0 ? 1 : 0 };
  }
  function beginTurn(t) {
    spread.innerHTML = t.under;
    const ctl = makeLeaf(spread, { x: two ? PW : 0, w: PW, h: PH, front: t.front, back: t.back, strips: two ? 14 : 9 });
    ctl.set(t.from);
    return ctl;
  }
  async function finishTurn(t, ctl, at, commit, speed = 1) {
    const end = commit ? t.to : t.from;
    if (commit) { setClosed(t.target); sound.page(speed); }
    await animate(ctl, at, end, Math.max(160, 760 * Math.abs(end - at) / Math.sqrt(speed)));
    ctl.destroy();
    if (commit) pos = t.target; else setClosed(pos);
    busy = false; draw();
  }

  function flip(dir) {
    if (busy) return;
    const t = turnFor(dir); if (!t) return;
    if (reduce.matches) { sound.page(); pos = t.target; draw(); return; }
    busy = true;
    finishTurn(t, beginTurn(t), t.from, true);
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
  // Take a page by its outer edge and draw it over: the leaf follows the pointer, and
  // on letting go it lands, or falls back if it wasn't drawn far or fast enough.
  let drag = null; let dragged = false;
  spread.addEventListener('pointerdown', (ev) => {
    if (busy || ev.button > 0 || ev.target.closest('a, button, select, [data-goto]')) return;
    const r = spread.getBoundingClientRect(); const fx = (ev.clientX - r.left) / r.width;
    const state = closedState(pos);
    const dir = state === 'closed-front' ? 1 : state === 'closed-back' ? -1 : fx > 0.62 ? 1 : fx < 0.38 ? -1 : 0;
    if (!dir) return;
    drag = { dir, x0: ev.clientX, id: ev.pointerId, t: null, ctl: null, last: [[ev.clientX, performance.now()]] };
    dragged = false;
  });
  spread.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x0;
    if (!drag.ctl) {
      if (Math.abs(dx) < 8 || Math.sign(dx) !== -drag.dir || reduce.matches) return;
      const t = turnFor(drag.dir); if (!t) { drag = null; return; }
      busy = true; dragged = true; drag.t = t; drag.ctl = beginTurn(t);
      spread.setPointerCapture(ev.pointerId); spread.classList.add('dragging');
    }
    const span = (two ? 2 : 1.2) * PW;
    const p = drag.dir > 0 ? -dx / span : 1 - dx / span;
    drag.p = Math.min(1, Math.max(0, p)); drag.ctl.set(drag.p);
    drag.last.push([ev.clientX, performance.now()]); if (drag.last.length > 6) drag.last.shift();
  });
  const release = (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag; drag = null; spread.classList.remove('dragging');
    if (!d.ctl) return;
    const [[x1, t1]] = d.last; const [x2, t2] = d.last[d.last.length - 1];
    const v = (x2 - x1) / Math.max(1, t2 - t1); // px per ms; a flick turns it
    const commit = d.dir > 0 ? (d.p > 0.4 || v < -0.45) : (d.p < 0.6 || v > 0.45);
    finishTurn(d.t, d.ctl, d.p, commit && ev.type === 'pointerup', Math.min(2.2, Math.max(0.8, Math.abs(v) * 1.6)));
  };
  spread.addEventListener('pointerup', release);
  spread.addEventListener('pointercancel', release);
  // a drag is not also a click
  spread.addEventListener('click', (ev) => { if (dragged) { ev.stopImmediatePropagation(); dragged = false; } }, true);

  // ---------- the paper ----------
  const paperMenu = document.getElementById('tomePaper');
  paperMenu.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.name === 'paperStock') { tome.dataset.paper = el.value; keep('artheria-paper', el.value); return; }
    if (el.id === 'paperCrumpled' || el.id === 'paperFolded') {
      keep(el.id === 'paperCrumpled' ? 'artheria-crumpled' : 'artheria-folded', el.checked ? 'on' : 'off');
      location.reload(); // these are heavy; a fresh page draws them cleanly
    }
  });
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
