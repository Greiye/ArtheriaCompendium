import { sound } from './sound.js';
import { mapView } from './map.js';
import { shelfView } from './shelf.js';
import { bookView } from './book.js';
import { dmView } from './dm.js';

// Artheria Compendium reader. Everything it shows comes from the static API in ./api.

const main = document.getElementById('main');
const cache = new Map();
const get = (p) => {
  if (!cache.has(p)) cache.set(p, fetch(`api/${p}`).then((r) => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); }));
  return cache.get(p);
};
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

let INDEX;
let SOURCES;

const whereLink = (w) => (w.type === 'entity' ? `#/e/${w.category}/${w.id}` : `#/a/${w.id}`);
const sourceNames = (ids) => ids.map((id) => {
  const s = SOURCES.find((x) => x.id === id);
  return s ? `<a href="#/s/${s.id}">${esc(s.name)}</a>` : '';
}).filter(Boolean).join(', ');

function noteHtml(d, { showWhere = false } = {}) {
  const cites = d.sources.length ? `<p class="cites">Voices: ${sourceNames(d.sources)}</p>` : '';
  const where = showWhere ? `<p class="cites"><a href="${whereLink(d.where)}">Read it in context</a></p>` : '';
  return `<aside class="disagree"><p><strong>Sources disagree.</strong> ${d.html}</p>${cites}${where}</aside>`;
}

// ---------- views ----------

async function home() {
  const all = await get('disagreements.json');
  const c = INDEX.counts;
  const lists = await Promise.all(INDEX.categories.map((cat) => get(`${cat.id}.json`)));
  const pick = () => all.results[Math.floor(Math.random() * all.results.length)];
  const feature = (d) => `
    ${noteHtml(d)}
    <p class="where">From <a href="${whereLink(d.where)}">${esc(d.where.type === 'entity' ? 'this entry' : 'this part of the lore book')}</a>${d.sources.length ? `, citing ${sourceNames(d.sources)}` : ''}.</p>`;

  main.innerHTML = `
    <article class="page home">
      <h1>Artheria</h1>
      <div class="lede"><p>A world built at the table by a group of friends over years of play, kept in one lore book. This compendium reads that book and sorts it into places, peoples, characters and history.</p>
      <p>Artheria’s history is told by narrators who don’t agree. Wherever they clash, their notes sit in the margin.</p></div>
      <p class="stats">${plural(INDEX.categories.reduce((n, x) => n + x.count, 0), 'entry', 'entries')}, ${plural(c.articles, 'section')} of the lore book, ${plural(c.disagreements, 'disagreement')} between ${c.sources} narrators.</p>

      <section class="feature" aria-live="polite"><div id="feature">${feature(pick())}</div>
        <button type="button" id="another">Show another disagreement</button></section>

      <ul class="index">
        ${INDEX.categories.map((cat, i) => `
          <li><h2><a href="#/c/${cat.id}">${esc(cat.name)}</a><span class="count">${cat.count}</span></h2>
          <p>${esc(cat.blurb)} ${lists[i].results.slice(0, 5).map((e) => `<a href="#/e/${cat.id}/${e.id}">${esc(e.name)}</a>`).join(', ')}.</p></li>`).join('')}
      </ul>

      <h2>Use the lore in a game</h2>
      <p>Every entry is also a JSON file, so a game, bot or tool can read Artheria directly. The lore stays system-free; each game adds its own rules on top.</p>
      <pre><code>const aralon = await fetch('${location.origin}${location.pathname.replace(/index\.html$/, '')}api/places/aralon.json').then(r =&gt; r.json());
aralon.summary        // "A rainy farming town and haven for artists…"
aralon.disagreements  // what the narrators argue about</code></pre>
      <p><a href="#/api">See every endpoint</a></p>
    </article>`;
  document.getElementById('another').addEventListener('click', () => { document.getElementById('feature').innerHTML = feature(pick()); });
}

function characterPortrait(e) {
  const fields = [e.portrait, e.picture, e.image, ...(Array.isArray(e.images) ? e.images : [])];
  const candidates = fields.map((image) => typeof image === 'string'
    ? { src: image, alt: '' }
    : { src: image?.src || image?.path || image?.url, alt: image?.alt || '', available: image?.available });
  const usable = candidates.filter((image) => image.available !== false && typeof image.src === 'string' && image.src.trim());
  return usable.find((image) => /portrait|character|headshot/i.test(image.alt)) || usable[0] || null;
}

function characterAccent(id) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 360;
}

function characterCard(e) {
  const portrait = characterPortrait(e);
  const details = [e.group, e.kind, e.status === 'idea' ? 'Idea, not yet canon' : null].filter(Boolean);
  return `<li>
    <a class="character-card" href="#/e/characters/${esc(e.id)}" style="--character-hue:${characterAccent(e.id)}">
      <span class="character-card-art">
        <span class="character-card-placeholder">${esc(e.name.slice(0, 1))}</span>
        ${portrait ? `<img class="character-card-image character-card-image-base" src="${esc(portrait.src)}" alt="${esc(portrait.alt)}" loading="lazy" decoding="async">
          <img class="character-card-image character-card-image-tint" src="${esc(portrait.src)}" alt="" loading="lazy" decoding="async">
          <img class="character-card-image character-card-image-original" src="${esc(portrait.src)}" alt="" loading="lazy" decoding="async">` : ''}
      </span>
      <span class="character-card-caption">
        <span class="character-card-name">${esc(e.name)}</span>
        ${details.length ? `<span class="character-card-details">${details.map(esc).join(' · ')}</span>` : ''}
        ${e.summary ? `<span class="character-card-summary">${esc(e.summary)}</span>` : ''}
      </span>
    </a>
  </li>`;
}

async function category(id) {
  const cat = await get(`${id}.json`);
  const groups = new Map();
  for (const e of cat.results) {
    const g = e.group || '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(e);
  }
  const isCharacters = id === 'characters';
  main.innerHTML = `
    <article class="page${isCharacters ? ' character-directory' : ''}">
      <p class="crumbs"><a href="#/">Artheria</a></p>
      <h1>${esc(cat.name)}</h1>
      <p class="kind">${esc(cat.blurb)}</p>
      ${cat.intro ? `<div class="prose intro">${cat.intro.html}<p class="cites"><a href="${cat.intro.url}" target="_blank" rel="noopener">See this note in the lore repo</a></p></div>` : ''}
      ${isCharacters ? `<svg class="character-filters" aria-hidden="true" focusable="false"><filter id="character-quadtone">
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0.12 0.88"/>
          <feFuncG type="table" tableValues="0.08 0.64"/>
          <feFuncB type="table" tableValues="0.16 0.34"/>
        </feComponentTransfer>
      </filter></svg>` : ''}
      ${[...groups].map(([g, list]) => `
        ${g && groups.size > 1 ? `<h2 class="group-title">${esc(g)}</h2>` : ''}
        ${isCharacters ? `<ul class="character-grid">${list.map(characterCard).join('')}</ul>` : `<ul class="index">${list.map((e) => `
          <li><h3><a href="#/e/${id}/${e.id}">${esc(e.name)}</a></h3>${e.summary ? `<p>${esc(e.summary.length > 220 ? `${e.summary.slice(0, 220)}…` : e.summary)}</p>` : ''}</li>`).join('')}
        </ul>`}`).join('')}
      <div class="meta"><p><a href="api/${id}.json">This list as JSON</a></p></div>
    </article>`;
  if (isCharacters) main.querySelectorAll('.character-card-image').forEach((image) => {
    image.addEventListener('error', () => image.closest('.character-card').classList.add('character-card-no-image'), { once: true });
  });
}

async function entity(cat, id) {
  const [e, catInfo] = await Promise.all([get(`${cat}/${id}.json`), get(`${cat}.json`)]);
  const article = e.article ? await get(`articles/${e.article}.json`) : null;
  const kind = [e.kind && !['topic', 'settlement'].includes(e.kind) ? e.kind : null, e.group, e.era].filter(Boolean);
  main.innerHTML = `
    <article class="page">
      <p class="crumbs"><a href="#/">Artheria</a> / <a href="#/c/${cat}">${esc(catInfo.name)}</a></p>
      <h1>${esc(e.name)}</h1>
      ${kind.length ? `<p class="kind">${esc([...new Set(kind)].join(', '))}</p>` : '<p class="kind"></p>'}
      ${e.status === 'idea' ? '<p class="status-idea" title="Its note in the lore repo is marked status: idea">An idea, not yet canon</p>' : ''}
      ${e.created_by ? `<p class="origin"><em>Created by</em> ${esc(e.created_by)}</p>` : ''}
      ${e.origin ? `<p class="origin"><em>Where it came from:</em> ${esc(e.origin)}</p>` : ''}
      ${e.document?.pages?.length ? '<section class="relic" id="relic" aria-label="The document"></section>' : ''}
      <div class="prose">
        ${e.disagreements.map((d) => noteHtml(d)).join('')}
        <div class="lede">${e.summary_html || ''}</div>
        ${e.aliases.length ? `<p><em>Also written as:</em> ${e.aliases.map((a) => esc(a.variants)).join('; ')}</p>` : ''}
        ${article ? `<h2>From the lore book</h2>${article.html}
          ${article.full ? '' : `<p><a href="#/a/${article.id}">Read the whole section</a></p>`}
          ${!article.full && article.children.length ? childList(article) : ''}` : ''}
        ${(e.notes || []).map((n) => (e.document
          ? `<details class="transcription"><summary>Show the transcription</summary>${n.html || ''}
          <p class="cites"><a href="${n.url}" target="_blank" rel="noopener">See this note in the lore repo</a></p></details>`
          : `<h2>${e.notes.length > 1 ? `From the notes: ${esc(n.title)}` : 'From the notes'}</h2>${n.html || ''}
          <p class="cites"><a href="${n.url}" target="_blank" rel="noopener">See this note in the lore repo</a></p>`)).join('')}
      </div>
      ${e.related.length ? `<h2>Related</h2><ul class="links">${e.related.map((r) => `<li><a href="#/e/${r.category}/${r.id}">${esc(r.name)}</a></li>`).join('')}</ul>` : ''}
      ${e.mentioned_in.length ? `<h2>Mentioned in the lore book</h2><ul class="links">${e.mentioned_in.map((a) => `<li><a href="#/a/${a.id}">${esc(a.title)}</a></li>`).join('')}</ul>` : ''}
      <div class="meta">
        ${e.source.line ? `<p><a href="${e.source.url}" target="_blank" rel="noopener">See this in ARTHERIA.md, line ${e.source.line}</a></p>` : ''}
        <p><a href="api/${cat}/${id}.json">This entry as JSON</a></p>
      </div>
    </article>`;
  // a document that can be read only a certain way: in water, by light, in the sun, by fire...
  const relic = main.querySelector('#relic');
  if (relic) import('./relic.js').then((m) => { if (relic.isConnected) m.mount(relic, e.document, e.name, esc); }).catch(() => relic.remove());
}

// Roll tables: the build puts a "Roll a d6" button above every table whose first column is
// headed by a die. Rolling picks a number, lights up the row it lands on, and says it aloud.
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('.roll-btn');
  if (!btn) return;
  const die = Number(btn.dataset.die);
  const table = btn.closest('p')?.nextElementSibling;
  if (!die || !table || !table.matches('table.roll-table')) return;
  const n = 1 + Math.floor(Math.random() * die);
  let hit = null;
  for (const tr of table.tBodies[0]?.rows || []) {
    tr.classList.remove('rolled');
    const m = /^(\d+)(?:\s*[–—-]\s*(\d+))?$/.exec(tr.cells[0]?.textContent.trim() || '');
    if (!m) continue;
    const lo = Number(m[1]) || (die === 100 ? 100 : 0); const hi = m[2] ? Number(m[2]) : lo;
    if (n >= lo && n <= hi) hit = tr;
  }
  const out = btn.parentElement.querySelector('.roll-out');
  if (hit) {
    void hit.offsetWidth; hit.classList.add('rolled');
    hit.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (out) out.textContent = `Rolled ${n}: ${hit.cells[1]?.textContent.trim() || ''}`;
  } else if (out) out.textContent = `Rolled ${n}`;
});

const childList = (a) => `<h2>In this section</h2><ul class="links">${a.children.map((c) => `<li><a href="#/a/${c.id}">${esc(c.title)}</a></li>`).join('')}</ul>`;

async function articleView(id) {
  const a = await get(`articles/${id}.json`);
  const parent = a.parent ? await get(`articles/${a.parent}.json`) : null;
  main.innerHTML = `
    <article class="page">
      <p class="crumbs"><a href="#/book">${esc(a.part)}</a>${parent ? ` / <a href="#/a/${parent.id}">${esc(parent.title)}</a>` : ''}</p>
      <h1>${esc(a.title)}</h1>
      <p class="kind">${a.attribution.length ? esc(a.attribution.join(', ')) : ''}</p>
      <div class="prose opening">${a.html || '<p><em>This section has no text of its own.</em></p>'}</div>
      ${a.entities.length ? `<h2>Entries for this section</h2><ul class="links">${a.entities.map((r) => `<li><a href="#/e/${r.category}/${r.id}">${esc(r.name)}</a></li>`).join('')}</ul>` : ''}
      ${!a.full && a.children.length ? childList(a) : ''}
      <div class="meta">
        <p><a href="${a.source.url}" target="_blank" rel="noopener">See this in ARTHERIA.md, line ${a.source.line}</a></p>
        <p><a href="api/articles/${id}.json">This section as JSON</a></p>
      </div>
    </article>`;
}

async function book() {
  const list = await get('articles.json');
  main.innerHTML = `
    <article class="page">
      <h1>The lore book</h1>
      <p class="kind">Every section of ARTHERIA.md, in the order the book tells it.</p>
      ${['Part I: The World', 'Part II: Chronology'].map((part) => `
        <h2>${esc(part)}</h2>
        <ul class="links" style="columns:1">${list.results.filter((a) => a.path[0] === part).map((a) => `
          <li style="padding-left:${(a.level - 2) * 1.25}rem"><a href="#/a/${a.id}">${esc(a.title)}</a></li>`).join('')}</ul>`).join('')}
    </article>`;
}

async function timeline() {
  const t = await get('timeline.json');
  const eras = new Map();
  t.events.forEach((e) => { if (!eras.has(e.era)) eras.set(e.era, []); eras.get(e.era).push(e); });
  main.innerHTML = `
    <article class="page">
      <h1>Timeline</h1>
      <p class="kind">From the titans of creation to today, as the lore book’s summary tells it.</p>
      ${[...eras].map(([era, list]) => `
        <h2>${esc(era)}</h2>
        <ol class="timeline">${list.map((e) => `
          <li><span class="n">${e.step || ''}</span><div><a href="#/e/history/${e.id}">${esc(e.name)}</a><p>${esc(e.summary)}</p></div></li>`).join('')}</ol>`).join('')}
      <h2>The full chronology</h2>
      <ul class="links" style="columns:1">${t.chronology.map((a) => `<li style="padding-left:${(a.level - 3) * 1.25}rem"><a href="#/a/${a.id}">${esc(a.title)}</a></li>`).join('')}</ul>
    </article>`;
}

async function disagreementsView(filter = '') {
  const all = await get('disagreements.json');
  const list = filter ? all.results.filter((d) => d.sources.includes(filter)) : all.results;
  main.innerHTML = `
    <article class="page">
      <h1>Where the sources disagree</h1>
      <p class="kind">No version is final. To change canon, the lore book promotes a different source.</p>
      <p><label for="src">Show notes that cite </label>
        <select id="src"><option value="">any narrator</option>${SOURCES.map((s) => `<option value="${s.id}"${s.id === filter ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></p>
      <p class="kind">${plural(list.length, 'note')}</p>
      <div class="prose stacked">${list.map((d) => noteHtml(d, { showWhere: true })).join('')}</div>
    </article>`;
  main.querySelectorAll('.stacked .disagree').forEach((n) => { n.style.float = 'none'; n.style.width = 'auto'; n.style.margin = '0 0 1.75rem'; });
  document.getElementById('src').addEventListener('change', (ev) => { location.hash = ev.target.value ? `#/disagreements/${ev.target.value}` : '#/disagreements'; });
}

async function sourcesView() {
  main.innerHTML = `
    <article class="page">
      <h1>Narrators</h1>
      <p class="kind">The voices the lore book is told in, and which way each one leans.</p>
      <ul class="index">${SOURCES.map((s) => `
        <li><h3><a href="#/s/${s.id}">${esc(s.name)}</a>${s.disagreements ? `<span class="count">${plural(s.disagreements, 'note')}</span>` : ''}</h3>
        <p>${esc(s.who)}. <em>${esc(s.leaning)}</em></p></li>`).join('')}</ul>
    </article>`;
}

async function sourceView(id) {
  const s = await get(`sources/${id}.json`);
  main.innerHTML = `
    <article class="page">
      <p class="crumbs"><a href="#/sources">Narrators</a></p>
      <h1>${esc(s.name)}</h1>
      <p class="kind">${esc(s.who)}</p>
      <p class="lede">${esc(s.leaning)}</p>
      <h2>${s.disagreements.length ? `Where ${esc(s.name)} is cited` : 'Not yet cited in a disagreement'}</h2>
      <div class="prose stacked">${s.disagreements.map((d) => noteHtml(d, { showWhere: true })).join('')}</div>
    </article>`;
  main.querySelectorAll('.stacked .disagree').forEach((n) => { n.style.float = 'none'; n.style.width = 'auto'; n.style.margin = '0 0 1.75rem'; });
}

// ---------- the bookshelf ----------

// Book cloth and the ink printed on it. Each book keeps the same cloth on every build.
const CLOTH = [
  ['#6e2a33', '#ecd2b4'], ['#2c5d57', '#e7dcbf'], ['#4b3878', '#e6dbff'], ['#8a6a1e', '#20190a'],
  ['#233660', '#dcc78e'], ['#4b3a2d', '#e6d1aa'], ['#5b2442', '#f1d8cb'], ['#36414a', '#d9dfe4'],
];
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const KIND = { session: 'Session novel', story: 'Novel', tale: 'Tale from the lore book' };
const readHref = (b) => (b.article ? `#/a/${b.article}` : `#/read/${b.id}`);
const splitLetters = (text, step = 0) => {
  let i = 0;
  return esc(text).split(' ').map((w) => `<span class="w">${[...w.replace(/&[a-z#0-9]+;/g, (m) => `\u0000${m}\u0000`).split('\u0000')]
    .flatMap((part) => (part.startsWith('&') ? [part] : [...part]))
    .map((ch) => `<span style="--i:${i++ + step}">${ch}</span>`).join('')}</span>`).join(' ');
};
const readingTime = (words) => {
  const min = Math.round(words / 230);
  if (min < 2) return 'a couple of minutes to read';
  if (min < 60) return `about ${min} minutes to read`;
  const h = Math.round(min / 30) / 2;
  return `about ${h} ${h === 1 ? 'hour' : 'hours'} to read`;
};

// ---------- Tales of Olde: the past sessions, written up, by year ----------

const yearKey = (y) => (y == null ? 'undated' : String(y));
const yearName = (y) => (y == null ? 'Undated' : String(y));
async function talesView(year) {
  const all = (await get('stories.json')).results.filter((s) => s.tales_of_olde);
  const years = [...new Set(all.map((t) => t.year))];
  const shown = year ? years.filter((y) => yearKey(y) === year) : years;
  if (year && !shown.length) throw new Error('no such year');
  main.innerHTML = `
    <article class="page tales">
      <p class="crumbs"><a href="#/stories">The bookshelf</a>${year ? ' / <a href="#/tales">Tales of Olde</a>' : ''}</p>
      <h1>${year ? `Tales of Olde, ${esc(yearName(shown[0]))}` : 'Tales of Olde'}</h1>
      <p class="kind">The past sessions at the table, written up as stories.</p>
      ${shown.map((y) => `
        ${year ? '' : `<h2 class="group-title"><a href="#/tales/${yearKey(y)}">${esc(yearName(y))}</a></h2>`}
        <ul class="index">${all.filter((t) => t.year === y).map((t) => `
          <li><h3><a href="#/read/${t.id}">${esc(t.full_title)}</a></h3>
          <p class="tale-meta">${esc(readingTime(t.words))}. <a href="${t.url}" target="_blank" rel="noopener">See it in the lore repo</a></p>
          ${t.blurb ? `<p>${esc(t.blurb)}</p>` : ''}</li>`).join('')}
        </ul>`).join('')}
      <div class="meta"><p><a href="#/stories">See them on the bookshelf</a></p><p><a href="api/stories.json">The bookshelf as JSON</a></p></div>
    </article>`;
}

async function storiesView(selectedKey) {
  await shelfView(main, { get, sound, esc, CLOTH, hash, KIND, splitLetters, readingTime }, selectedKey);
}


async function apiView() {
  const base = `${location.origin}${location.pathname.replace(/index\.html$/, '')}api/`;
  const rows = [
    ['index.json', 'What’s in the API, counts, and the lore commit it was built from'],
    ...INDEX.categories.map((c) => [`${c.id}.json`, `${c.name}: list of ${c.count}`]),
    ['places/aralon.json', 'One entry: summary, disagreements, aliases, related entries, images, the lore-book section'],
    ['articles.json', 'Every section of the lore book'],
    ['articles/aralon.json', 'One section, rendered, with its pictures and notes'],
    ['timeline.json', 'History events in order, and the chronology sections'],
    ['disagreements.json', 'Every “Sources disagree” note, with the narrators it cites'],
    ['sources.json', 'The narrators and their leanings'],
    ['names.json', 'Canonical spellings and their variants'],
    ['stories.json', 'Stories and session novels in the lore repo'],
    ['search.json', 'A small index for search boxes'],
    ['lore.json', 'Everything in one file, for games that import the whole world'],
  ];
  main.innerHTML = `
    <article class="page">
      <h1>API for games</h1>
      <p class="lede">The compendium is built from the lore repo as plain JSON files. There is no server and no key: fetch a URL and you have the lore.</p>
      <div class="prose">
        <table><thead><tr><th>Endpoint</th><th>What it gives you</th></tr></thead><tbody>
          ${rows.map(([p, d]) => `<tr><td><a href="api/${p}"><code>${p}</code></a></td><td>${esc(d)}</td></tr>`).join('')}
        </tbody></table>
        <h2>Bringing the lore into a game</h2>
        <p>Entries describe the world, not game rules. Keep rules in the game that uses them: a Draw Steel adapter can turn a creature into a stat block, a text game can turn a place into a room, and both read the same entry.</p>
        <pre><code>// Pin a version of the world by reading lore.json from a tagged build,
// or read live entries:
const res = await fetch('${base}creatures/goblins.json');
const goblin = await res.json();

const monster = {
  name: goblin.name,
  flavor: goblin.summary,
  rumors: goblin.disagreements.map(d =&gt; d.text),   // narrators who disagree
  // stats come from your game's own rules
};</code></pre>
        <h2>Ground rules</h2>
        <p>The lore repo is the canon and is read-only. Games read from this API and keep their own data, caches and edits in their own projects. A change to the lore happens in the lore repo; the compendium rebuilds from it.</p>
      </div>
    </article>`;
}

// ---------- search ----------

const input = document.getElementById('q');
const results = document.getElementById('results');
let searchIndex = null;
let active = -1;

function hrefFor(r) { return r.t === 'e' ? `#/e/${r.c}/${r.id}` : `#/a/${r.id}`; }
async function runSearch() {
  const q = input.value.trim().toLowerCase();
  if (q.length < 2) { results.hidden = true; return; }
  searchIndex ||= await get('search.json');
  const score = (r) => {
    const n = r.n.toLowerCase();
    if (n === q) return 0; if (n.startsWith(q)) return 1; if (n.includes(q)) return 2;
    if ((r.a || '').toLowerCase().includes(q)) return 3; if (r.s.toLowerCase().includes(q)) return 4; return 9;
  };
  const hits = searchIndex.map((r) => [score(r) + (r.t === 'a' ? 0.5 : 0), r]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).slice(0, 12);
  active = -1;
  results.innerHTML = hits.length
    ? hits.map(([, r]) => `<li><a href="${hrefFor(r)}">${esc(r.n)}<small>${r.t === 'e' ? esc(INDEX.categories.find((c) => c.id === r.c)?.name || '') : `Lore book${r.p ? `, ${esc(r.p)}` : ''}`}</small></a></li>`).join('')
    : `<li class="none">Nothing in the lore matches “${esc(input.value.trim())}”. Try a shorter word or another spelling.</li>`;
  results.hidden = false;
}
input.addEventListener('input', runSearch);
input.addEventListener('keydown', (ev) => {
  const links = [...results.querySelectorAll('a')];
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (!links.length) return;
    active = (active + (ev.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    links.forEach((l, i) => l.classList.toggle('active', i === active));
  } else if (ev.key === 'Escape') { results.hidden = true; }
});
document.getElementById('searchForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const links = [...results.querySelectorAll('a')];
  const target = links[Math.max(active, 0)];
  if (target) location.hash = target.getAttribute('href');
});
results.addEventListener('click', () => { results.hidden = true; input.value = ''; });
document.addEventListener('click', (ev) => { if (!ev.target.closest('.search')) results.hidden = true; });

// ---------- page turning ----------

const trail = [];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Takes a picture of the current page before it changes, then turns it away
// to reveal the new one underneath.
function prepareTurn() {
  const hash = location.hash || '#/';
  const back = trail.length > 1 && trail[trail.length - 2] === hash;
  if (back) trail.pop(); else trail.push(hash);
  if (!main.querySelector('.page')) return null; // first load: nothing to turn

  const r = main.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'turn-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${r.left}px`;
  layer.style.width = `${r.width}px`;
  const leaf = document.createElement('div');
  leaf.className = `turn-leaf ${back ? 'back' : 'fwd'}`;
  const copy = main.cloneNode(true);
  // a cloned canvas comes out blank: paint each copy with what its original shows
  // (a WebGL canvas may still copy blank, as its picture is gone once it is shown)
  const from = main.querySelectorAll('canvas'); const to = copy.querySelectorAll('canvas');
  to.forEach((c, k) => { try { c.width = from[k].width; c.height = from[k].height; c.getContext('2d')?.drawImage(from[k], 0, 0); } catch { /* leave it blank */ } });
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copy.style.top = `${r.top}px`;
  copy.style.width = `${r.width}px`;
  leaf.append(copy);
  layer.append(leaf);

  return {
    play() {
      sound.page();
      if (reduceMotion.matches) return;
      document.body.append(layer);
      const done = () => layer.remove();
      leaf.addEventListener('animationend', (ev) => { if (ev.target === leaf) done(); });
      setTimeout(done, 1200);
    },
  };
}

// ---------- router ----------

const rail = document.getElementById('rail');

// The sidebar folds away on wide screens; a red bookmark ribbon brings it back.
(() => {
  const collapseBtn = document.getElementById('railCollapse');
  const tab = document.getElementById('bookmarkTab');
  const setRail = (hidden, { save = true } = {}) => {
    document.body.classList.toggle('rail-hidden', hidden);
    collapseBtn.setAttribute('aria-expanded', String(!hidden));
    tab.setAttribute('aria-expanded', String(!hidden));
    if (save) localStorage.setItem('artheria-rail', hidden ? 'hidden' : 'shown');
    // let anything sized to the reading area (the open book) re-measure once the slide ends
    setTimeout(() => dispatchEvent(new Event('resize')), 450);
  };
  collapseBtn.addEventListener('click', () => { setRail(true); tab.focus(); });
  tab.addEventListener('click', () => { setRail(false); collapseBtn.focus(); });
  if (localStorage.getItem('artheria-rail') === 'hidden') setRail(true, { save: false });
})();
const toggle = document.getElementById('menuToggle');
toggle.addEventListener('click', () => { const open = rail.classList.toggle('open'); toggle.setAttribute('aria-expanded', open); });

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const turn = prepareTurn();
  rail.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('.nav a').forEach((a) => a.removeAttribute('aria-current'));
  const cur = document.querySelector(`.nav a[href="#/${parts.slice(0, 2).join('/')}"]`) ||
    document.querySelector(`.nav a[href="#/${parts[0] || ''}"]`) ||
    (parts[0] === 'e' ? document.querySelector(`.nav a[href="#/c/${parts[1]}"]`) : null);
  if (cur) cur.setAttribute('aria-current', 'page');
  try {
    switch (parts[0]) {
      case undefined: await home(); break;
      case 'c': await category(parts[1]); break;
      case 'e': await entity(parts[1], parts[2]); break;
      case 'a': await articleView(parts[1]); break;
      case 'book': await book(); break;
      case 'map': await mapView(main, get); break;
      case 'timeline': await timeline(); break;
      case 'disagreements': await disagreementsView(parts[1]); break;
      case 'sources': await sourcesView(); break;
      case 's': await sourceView(parts[1]); break;
      case 'stories': await storiesView(parts[1]); break;
      case 'tales': await talesView(parts[1]); break;
      case 'read': await bookView(main, { get, sound, esc, KIND, readingTime }, parts[1], parts[2]); break;
      case 'api': await apiView(); break;
      case 'dm': await dmView(main, sound, parts[1]); break;
      default: throw new Error('not found');
    }
    const h1 = main.querySelector('h1');
    document.title = h1 && parts.length ? `${h1.textContent} | Artheria Compendium` : 'Artheria Compendium';
  } catch (err) {
    console.error(err);
    main.innerHTML = `<article class="page"><h1>That page isn’t in the book</h1><p>The link may point to an entry that was renamed in the lore. <a href="#/">Go to the start</a> or search for it by name.</p></article>`;
  }
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
  if (turn) turn.play();
}

(async function start() {
  [INDEX, { results: SOURCES }] = await Promise.all([get('index.json'), get('sources.json')]);
  // The sidebar: the bookshelf, then the Tales of Olde by year, then the lore by kind.
  const olde = INDEX.tales_of_olde || { count: 0, years: [] };
  document.getElementById('nav').innerHTML = [
    '<li class="nav-shelf"><a href="#/stories">The bookshelf</a></li>',
    olde.count ? `<li class="nav-shelf nav-tales"><a href="#/tales">Tales of Olde<span>${olde.count}</span></a></li>` : '',
    ...olde.years.map((y) => `<li class="nav-sub"><a href="#/tales/${yearKey(y.year)}">${esc(yearName(y.year))}<span>${y.count}</span></a></li>`),
    '<li class="nav-head" aria-hidden="true">The lore, by kind</li>',
    ...INDEX.categories.map((c) => `<li><a href="#/c/${c.id}">${esc(c.name)}<span>${c.count}</span></a></li>`),
  ].join('');
  const commit = INDEX.lore_commit ? INDEX.lore_commit.slice(0, 7) : null;
  document.getElementById('built').innerHTML = `Built ${new Date(INDEX.built_at).toLocaleDateString(undefined, { dateStyle: 'medium' })} from <a href="${INDEX.lore_repo}" target="_blank" rel="noopener">the lore repo</a>${commit ? ` at ${commit}` : ''}.`;
  window.addEventListener('hashchange', route);
  route();
})();
