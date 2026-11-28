// Long novels read as a printed book: two pages side by side, turned one leaf at a time.
// The text is set into pages in the browser, so it fits whatever screen it is read on.
// Each chapter (each heading in the novel's Markdown) opens on a fresh double page.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const ORNAMENT = '<svg class="orn" viewBox="0 0 120 12" aria-hidden="true"><path d="M0 6h48M72 6h48" stroke="currentColor" stroke-width=".8"/><path d="M60 1 65 6 60 11 55 6Z" fill="currentColor"/><circle cx="51" cy="6" r="1.4" fill="currentColor"/><circle cx="69" cy="6" r="1.4" fill="currentColor"/></svg>';

// Split a paragraph's HTML into words and tags, so it can break across pages.
const tokenize = (html) => html.match(/<[^>]+>|[^<\s]+\s*|\s+/g) || [];
const VOID = /^<(br|img|hr|wbr)\b/i;
function openTags(tokens) {
  const stack = [];
  for (const t of tokens) {
    if (!t.startsWith('<') || VOID.test(t) || t.endsWith('/>')) continue;
    if (t.startsWith('</')) stack.pop(); else stack.push(t);
  }
  return stack;
}

export async function bookView(main, h, id, startPage) {
  const { get, sound, esc, KIND, readingTime } = h;
  const b = await get(`stories/${id}.json`);

  // ---------- chapters ----------
  const src = document.createElement('div');
  src.innerHTML = b.html;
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
        <a href="#/stories/story~${esc(b.id)}">Back to the bookshelf</a>
        <label class="tome-chapters">Chapter <select id="tomeChapter">${chapters.map((c, i) => `<option value="${i}">${esc(c.title)}</option>`).join('')}</select></label>
        <span class="tome-folio" id="tomeFolio" aria-live="polite"></span>
      </nav>
      <div class="tome" id="tome">
        <button type="button" class="turn prev" id="turnPrev" aria-label="Turn back a page">‹</button>
        <div class="spread" id="spread"></div>
        <button type="button" class="turn next" id="turnNext" aria-label="Turn to the next page">›</button>
      </div>
      <p class="tome-hint">Turn the page with the arrow keys, by clicking a page, or by swiping.</p>
      <div class="tome-measure" id="tomeMeasure" aria-hidden="true"></div>
    </article>`;

  const tome = document.getElementById('tome');
  const spread = document.getElementById('spread');
  const measure = document.getElementById('tomeMeasure');
  const folio = document.getElementById('tomeFolio');
  const chapterSel = document.getElementById('tomeChapter');

  let pages = []; let two = true; let pos = 0; let busy = false;

  // ---------- sizing ----------
  function size() {
    const avail = tome.clientWidth - 90;
    two = avail >= 760;
    let ph = Math.max(380, Math.min(innerHeight - 170, 960));
    let pw = two ? Math.min(avail / 2, ph * 0.7) : Math.min(avail + 70, 640);
    if (!two) ph = Math.max(420, Math.min(innerHeight - 190, pw * 1.55));
    pw = Math.floor(pw); ph = Math.floor(ph);
    const fs = Math.max(14, Math.min(19, pw / 30));
    for (const el of [tome, measure]) {
      el.style.setProperty('--pw', `${pw}px`); el.style.setProperty('--ph', `${ph}px`); el.style.setProperty('--fs', `${fs.toFixed(1)}px`);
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
    const flush = (cls = '') => { pages.push({ html: body.innerHTML, chapter: chapterTitle, cls }); body.innerHTML = ''; };

    // title page and contents
    pages.push({ cls: 'title-page', chapter: '', html: `
      <div class="tp">
        <p class="tp-kind">${esc(KIND[b.kind] || 'A novel')}</p>
        <h1>${esc(b.title)}</h1>
        ${b.subtitle ? `<p class="tp-sub">${esc(b.subtitle)}</p>` : ''}
        ${ORNAMENT}
        ${front.map((f) => f.outerHTML).join('')}
        <p class="tp-time">${esc(readingTime(b.words))}</p>
      </div>` });
    pages.push({ cls: 'contents-page', chapter: '', html: '' });

    const place = (node) => {
      body.append(node);
      if (fits()) return;
      node.remove();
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
      if (two && pages.length % 2 === 1) pages.push({ html: '', chapter: chapterTitle, cls: 'blank' });
      chapterTitle = ch.title;
      ch.start = pages.length;
      body.innerHTML = `<header class="chapter-open"><p class="chapter-kicker">${chapters.length > 1 ? `Chapter ${i + 1}` : 'Here the tale begins'}</p><h2>${esc(ch.title)}</h2>${ORNAMENT}</header>`;
      let first = true;
      for (const blk of ch.blocks) {
        const node = blk.cloneNode(true);
        if (first && node.tagName === 'P') { node.classList.add('opening'); first = false; }
        place(node);
      }
      if (body.childElementCount) flush();
    });
    pages[1].html = `<div class="toc"><h2>Contents</h2><ol>${chapters.map((c, i) => `
      <li><button type="button" data-goto="${c.start}"><span>${esc(c.title)}</span><span class="dots"></span><span>${c.start + 1}</span></button></li>`).join('')}</ol></div>`;
    pages.forEach((p) => { const m = /data-b="(\d+)"/.exec(p.html); p.anchor = m ? Number(m[1]) : null; });
    measure.innerHTML = '';
  }

  // ---------- drawing ----------
  const sheet = (i, side) => {
    const p = pages[i];
    if (!p) return `<div class="sheet ${side} empty"></div>`;
    const head = i < 2 || p.cls === 'blank' ? '' : side === 'left' ? esc(b.title) : esc(p.chapter);
    return `<div class="sheet ${side} ${p.cls || ''}" data-i="${i}"><div class="sheet-head">${head}</div><div class="sheet-body">${p.html}</div><div class="sheet-foot">${i >= 2 && p.cls !== 'blank' ? i + 1 : ''}</div></div>`;
  };
  const spreadStart = (i) => (two ? i - (i % 2) : i);

  function draw() {
    spread.innerHTML = two ? sheet(pos, 'left') + sheet(pos + 1, 'right') : sheet(pos, 'single');
    const last = two ? Math.min(pos + 2, pages.length) : pos + 1;
    folio.textContent = two ? `Pages ${pos + 1}–${last} of ${pages.length}` : `Page ${pos + 1} of ${pages.length}`;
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

  // re-set the type when the window changes size, keeping your place
  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const anchor = pages[pos]?.anchor ?? pages[pos + 1]?.anchor;
      size(); paginate();
      const at = anchor == null ? pos : Math.max(0, pages.findIndex((p) => p.anchor != null && p.anchor >= anchor));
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
