// Builds the Artheria compendium: reads the lore repo (read-only) and writes
// a static JSON API plus the reader site into dist/.
//
//   LORE_DIR       path to a checkout of the lore repo (default ../Artheria-Lore-Repo-2027)
//   LORE_REPO_URL  GitHub URL of the lore repo, used for "view source" links

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LORE = path.resolve(ROOT, process.env.LORE_DIR || '../Artheria-Lore-Repo-2027');
const REPO_URL = (process.env.LORE_REPO_URL || 'https://github.com/Greiye/Artheria-Lore-Repo-2027').replace(/\/$/, '');
const OUT = path.join(ROOT, 'dist');
const BASE = (process.env.SITE_BASE || "").replace(/\/$/, ""); // e.g. https://greiye.github.io/ArtheriaCompendium
const API = path.join(OUT, 'api');

const MASTER = 'ARTHERIA.md';
const text = fs.readFileSync(path.join(LORE, MASTER), 'utf8').replace(/\r\n/g, '\n');
const lines = text.split('\n');

let loreCommit = null;
try { loreCommit = execSync('git rev-parse HEAD', { cwd: LORE }).toString().trim(); } catch { /* not a git checkout */ }

// ---------- text helpers ----------

const clean = (s) => s
  .replace(/\[\^[^\]]+\]/g, '')
  .replace(/[*_`]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/^[“"]+|[”"]+$/g, '')
  .trim();

const slug = (s) => clean(s).toLowerCase()
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'"“”]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const plain = (s) => s
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\[\^[^\]]+\]/g, '')
  .replace(/^>\s?/gm, '')
  .replace(/\\([-()[\]*_.#!+])/g, '$1')
  .replace(/[*_`]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const norm = (s) => clean(s).toLowerCase().replace(/[’']/g, "'").replace(/^the /, '');
// seeded random numbers, so generated layouts are the same on every build
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (s) => new RegExp(`(^|[^\\p{L}])${escRe(s)}(?=$|[^\\p{L}])`, 'iu');
const lineUrl = (n) => `${REPO_URL}/blob/${loreCommit || 'main'}/${MASTER}#L${n + 1}`;

// ---------- headings and sections ----------

const heads = [];
lines.forEach((l, i) => {
  const m = /^(#{1,6})\s+(.*)$/.exec(l);
  if (m) heads.push({ level: m[1].length, raw: m[2], title: clean(m[2]), line: i });
});
heads.forEach((h, k) => {
  h.ownEnd = k + 1 < heads.length ? heads[k + 1].line : lines.length;
  h.end = lines.length;
  for (let j = k + 1; j < heads.length; j++) if (heads[j].level <= h.level) { h.end = heads[j].line; break; }
});

const h1 = (t) => heads.find((h) => h.level === 1 && h.title === t);
const GLANCE = h1('At a Glance');
const PART1 = h1('Part I: The World');
const PART2 = h1('Part II: Chronology');
if (!GLANCE || !PART1 || !PART2) throw new Error('ARTHERIA.md is missing an expected top-level part');

// Footnote definitions (e.g. "[^nosaj]: Nosajic Lore") are attributions, not body text.
const footnotes = {};
lines.forEach((l) => { const m = /^\[\^([^\]]+)\]:\s*(.*)$/.exec(l); if (m) footnotes[m[1]] = m[2].trim(); });
const bodyLines = (a, b) => lines.slice(a, b).filter((l) => !/^\[\^[^\]]+\]:/.test(l));

// ---------- markdown rendering ----------

const existingImages = new Set();
let articleBySlug = new Map();

function makeMarked() {
  const m = new Marked({ gfm: true, breaks: false });
  m.use({
    renderer: {
      image({ href, text: alt, title }) {
        const rel = href.replace(/^\.?\//, '');
        const altText = alt || '';
        const caption = title === 'alt-only' ? '' : altText; // embed alt text is not a caption
        if (!/^https?:/.test(rel) && fs.existsSync(path.join(LORE, rel))) {
          existingImages.add(rel);
          return `<figure><img loading="lazy" src="${encodeURI(rel)}" alt="${altText.replace(/"/g, '&quot;')}">${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
        }
        return `<span class="img-missing" title="${rel}">Picture not in the lore repo yet${altText ? `: ${altText}` : ''}</span>`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        if (href.startsWith('#/')) return `<a href="${href}">${inner}</a>`;
        if (href.startsWith('#')) {
          const a = articleBySlug.get(href.slice(1));
          return a ? `<a href="#/a/${a.id}">${inner}</a>` : inner;
        }
        if (!/^[a-z]+:/i.test(href)) {
          const rel = href.replace(/^(\.\.\/|\.\/)+/, '');
          const toMaster = /^ARTHERIA\.md#(.+)$/.exec(rel);
          const a = toMaster && articleBySlug.get(toMaster[1]);
          if (a) return `<a href="#/a/${a.id}">${inner}</a>`;
          return `<a href="${REPO_URL}/blob/main/${rel}" target="_blank" rel="noopener">${inner}</a>`;
        }
        return `<a href="${href}" target="_blank" rel="noopener"${title ? ` title="${title}"` : ''}>${inner}</a>`;
      },
      blockquote({ tokens }) {
        const body = this.parser.parse(tokens);
        return body.includes('⚖') ? `<aside class="disagree">${body}</aside>\n` : `<blockquote>${body}</blockquote>\n`;
      },
    },
  });
  return m;
}
const marked = makeMarked();
const stripFootRefs = (s) => s.replace(/\[\^[^\]]+\]/g, '');
// A picture alone on its line comes out of marked as <p><figure>…</figure></p>, which is not
// valid HTML: browsers split it and leave empty paragraphs around the figure.
const render = (s) => marked.parse(stripFootRefs(s)).replace(/<p>\s*(<figure>[\s\S]*?<\/figure>)\s*<\/p>/g, '$1')
  // a roll table (its first column headed d6, d20, ...) gets a button that rolls it (app.js)
  .replace(/<table>(\s*<thead>\s*<tr>\s*<th[^>]*>\s*d(\d+)\s*<\/th>)/gi,
    (m, head, die) => `<p class="roll"><button type="button" class="roll-btn" data-die="${die}">Roll a d${die}</button> <output class="roll-out" aria-live="polite"></output></p><table class="roll-table" data-die="${die}">${head}`);
const renderInline = (s) => marked.parseInline(stripFootRefs(s));

// ---------- sources (narrators) ----------

function parseTable(from, to) {
  const rows = [];
  for (let i = from; i < to; i++) {
    const l = lines[i];
    if (!l.startsWith('|')) continue;
    const cells = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    rows.push({ cells, line: i });
  }
  return rows.slice(1); // drop header
}

const howTo = heads.find((h) => h.title === 'How to read this book');
const SOURCE_STOP = new Set(['Church', 'House', 'Royal', 'Black', 'Elven', 'Halfling', 'Ranlean', 'Lay', 'Scroll', 'The', 'Variegated', 'Travellers’', "Travellers'", 'Pallasite', 'Derby']);
const sources = parseTable(howTo.line, howTo.end).map(({ cells, line }) => {
  const name = clean(cells[0]);
  const keys = new Set([name]);
  const m = /^(\S+) (the|of) /.exec(name);
  if (m) keys.add(m[1]);
  const words = name.split(' ');
  if (words.length === 2 && /^[A-Z]/.test(words[1]) && !SOURCE_STOP.has(words[0])) keys.add(words[0]);
  return {
    id: slug(name), name, who_md: cells[1], who: plain(cells[1]), leaning: plain(cells[2]),
    keys: [...keys].filter((k) => k.length >= 4), source: { file: MASTER, line: line + 1, url: lineUrl(line) },
  };
});
const citedSources = (s) => {
  const p = plain(s);
  return sources.filter((src) => src.keys.some((k) => wordRe(k).test(p))).map((src) => src.id);
};

// ---------- disagreements ----------

const disagreements = [];
function makeDisagreement(md, line, where) {
  const d = {
    id: `d${disagreements.length + 1}`,
    text: plain(md).replace(/^⚖\s*Sources disagree\.\s*/, ''),
    text_md: md, html: renderInline(md.replace(/^⚖\s*\*\*Sources disagree\.\*\*\s*/, '')),
    sources: citedSources(md), where, source: { file: MASTER, line: line + 1, url: lineUrl(line) },
  };
  disagreements.push(d);
  return d;
}
const quoteAt = (i) => { // collects a "> ..." block starting at line i
  const buf = [];
  let j = i;
  while (j < lines.length && lines[j].startsWith('>')) { buf.push(lines[j].replace(/^>\s?/, '')); j++; }
  return { md: buf.join(' ').trim(), next: j };
};

// ---------- entities from "At a Glance" ----------

const CATEGORIES = {
  places: { name: 'Places', blurb: 'Continents, cities, towns and the places between.' },
  peoples: { name: 'Peoples', blurb: 'The races of Artheria, living and lost.' },
  characters: { name: 'Characters', blurb: 'Heroes, villains, royals and the people around them.' },
  groups: { name: 'Groups', blurb: 'Bands, orders, guilds and empires.' },
  gods: { name: 'Gods and faiths', blurb: 'Who is worshipped, by whom, and what they rule.' },
  creatures: { name: 'Creatures', blurb: 'Dragons, demons, hags and stranger things.' },
  artifacts: { name: 'Artifacts', blurb: 'Relics, weapons and materials worth a story.' },
  history: { name: 'History', blurb: 'The events of the First World, the Ice and the Heroic Age.' },
  concepts: { name: 'Magic and the world', blurb: 'How magic works, professions, and the rules of the world.' },
  materials: { name: 'Materials', blurb: 'Dragonglass, pyroveil and the other stuff the world is made of.' },
  legends: { name: 'Legends and songs', blurb: 'Origin stories, old tellings and the songs sung in taverns.' },
};

const entities = [];
const idsTaken = new Map(Object.keys(CATEGORIES).map((c) => [c, new Set()]));
function addEntity(category, name, extra) {
  const base = slug(name) || 'entry';
  const same = category !== 'history' && entities.find((x) => x.category === category && x.id === base);
  if (same) { same.summary_md = [same.summary_md, extra.summary_md].filter(Boolean).join(' '); return same; }
  let id = base; let n = 2;
  while (idsTaken.get(category).has(id)) id = `${base}-${n++}`;
  idsTaken.get(category).add(id);
  const e = { id, name: clean(name), category, kind: null, group: null, summary_md: '', disagreements: [], ...extra };
  entities.push(e);
  return e;
}

function categoryFor(h2, h3) {
  switch (h2) {
    case 'World': return 'places';
    case 'Places': return 'places';
    case 'Peoples': return 'peoples';
    case 'History': return 'history';
    case 'Gods and Faiths': return 'gods';
    case 'Magic': return 'concepts';
    case 'Heroes and Villains': return h3 === 'Groups' || h3 === 'The Caerne' ? 'groups' : 'characters';
    case 'Bestiary and Artifacts': return h3 === 'Artifacts' ? 'artifacts' : 'creatures';
    default: return null;
  }
}

(function parseGlance() {
  let h2 = null; let h3 = null; let sub = null; let last = null; let collecting = null;
  let scope = null; // { title, category, buf, count, quotes, line }
  let eventOrder = 0;

  const closeScope = () => {
    if (scope && scope.count === 0 && scope.category && plain(scope.buf.join(' ')).length >= 80) {
      const e = addEntity(scope.category === 'places' && h2 === 'World' ? 'concepts' : scope.category, scope.title, {
        kind: 'topic', summary_md: scope.buf.join('\n').trim(), line: scope.line,
      });
      scope.quotes.forEach((q) => e.disagreements.push(q));
    }
    scope = null;
  };
  const openScope = (title, line) => { closeScope(); scope = { title, category: categoryFor(h2, h3), buf: [], count: 0, quotes: [], line }; };

  for (let i = GLANCE.line + 1; i < GLANCE.end; i++) {
    const l = lines[i];
    const hm = /^(#{2,3})\s+(.*)$/.exec(l);
    if (hm) {
      collecting = null; last = null; sub = null;
      if (hm[1] === '##') { h2 = clean(hm[2]); h3 = null; } else h3 = clean(hm[2]);
      openScope(h3 || h2, i);
      continue;
    }
    const cat = categoryFor(h2, h3);
    if (!cat) continue;

    if (!l.trim()) { collecting = null; continue; }

    if (l.startsWith('>')) {
      const { md, next } = quoteAt(i);
      i = next - 1;
      if (!md.includes('⚖')) continue;
      const target = last || null;
      const d = makeDisagreement(md, i, { type: 'entity' });
      if (target) target.disagreements.push(d); else if (scope) scope.quotes.push(d);
      continue;
    }

    if (l.startsWith('|')) {
      const cells = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) { if (scope && !last) scope.buf.push(l); continue; }
      if (h2 === 'World' && /^\*\*/.test(cells[0])) {
        last = addEntity('places', cells[0], { kind: 'continent', summary_md: `${cells[1]}. ${cells[2]}`, line: i });
        scope.count++;
      } else if (h2 === 'Gods and Faiths' && /\*\*/.test(cells[1])) {
        last = addEntity('gods', cells[1], { kind: 'god', summary_md: `God of ${cells[0].toLowerCase()}. Rules ${cells[2].toLowerCase()}.`, domain: cells[0], line: i });
        scope.count++;
      } else if (scope && !last) scope.buf.push(l);
      continue;
    }

    const bold = /^\*\*([^*]+)\*\*$/.exec(l.trim());
    if (bold) {
      let j = i + 1; while (j < GLANCE.end && !lines[j].trim()) j++;
      if (/^[-*] /.test(lines[j] || '')) { sub = clean(bold[1]); continue; }
      if (h2 === 'World') { last = addEntity('concepts', bold[1], { kind: 'topic', line: i }); } else {
        last = addEntity(cat, bold[1], { kind: cat === 'places' ? 'settlement' : null, group: sub || h3, line: i });
      }
      scope.count++;
      collecting = last;
      continue;
    }

    const bullet = /^[-*] \*\*(.+?)\*\*(.*)$/.exec(l);
    if (bullet && h3 !== 'Groups') {
      const name = clean(bullet[1]).replace(/\.$/, '');
      const rest = bullet[2].replace(/^\.\s*/, '').trim();
      const summary = /^[A-Z(“"]/.test(rest) ? rest : l.replace(/^[-*] /, '');
      last = addEntity(cat, name, { group: sub || h3, summary_md: summary, line: i, ...(cat === 'history' ? { era: h3, order: ++eventOrder } : {}) });
      scope.count++;
      continue;
    }

    const numbered = /^(\d+)\.\s+\*\*(.+?)\*\*\.?\s*(.*)$/.exec(l);
    if (numbered && cat === 'history') {
      last = addEntity('history', numbered[2].replace(/\.$/, ''), { era: h3, order: ++eventOrder, step: Number(numbered[1]), summary_md: numbered[3], line: i });
      scope.count++;
      continue;
    }

    if (h3 === 'Groups' || h3 === 'The Caerne') {
      const names = [...l.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]);
      if (h3 === 'Groups') { names.forEach((n) => addEntity('groups', n, { kind: 'group', line: i })); scope.count += names.length; continue; }
      names.filter((n) => !/Telandor/.test(n)).forEach((n) => addEntity('characters', n, { group: 'The Caerne', line: i }));
    }

    if (collecting) collecting.summary_md += (collecting.summary_md ? '\n' : '') + l;
    else if (scope) scope.buf.push(l);
  }
  closeScope();
})();

// The world itself, from the first paragraph under World.
(() => {
  const world = heads.find((h) => h.title === 'World' && h.line > GLANCE.line && h.line < GLANCE.end);
  const para = lines.slice(world.line + 1, world.ownEnd).join('\n').trim().split(/\n\s*\n/)[0];
  addEntity('concepts', 'Artheria', { kind: 'world', summary_md: para, line: world.line + 2 });
})();

// ---------- articles from Part I and Part II ----------

const articles = [];
const articleTaken = new Set();
const stack = [];
for (const h of heads) {
  if (h.line <= PART1.line || h.level < 2) { if (h.level === 1) stack.length = 0; continue; }
  while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
  const parent = stack[stack.length - 1] || null;
  const base = slug(h.raw) || 'section';
  let id = base; let n = 2;
  while (articleTaken.has(id)) id = `${base}-${n++}`;
  articleTaken.add(id);
  const part = h.line > PART2.line ? 'Part II: Chronology' : 'Part I: The World';
  const notes = [...h.raw.matchAll(/\[\^([^\]]+)\]/g)].map((m) => footnotes[m[1]]).filter(Boolean);
  const a = {
    id, title: h.title, level: h.level, part,
    path: [part, ...stack.map((s) => s.title)],
    parent: parent ? parent.id : null, children: [],
    attribution: notes, line: h.line, end: h.end, ownEnd: h.ownEnd,
  };
  if (parent) parent.article.children.push(id);
  articles.push(a);
  h.article = a;
  stack.push({ level: h.level, id, title: h.title, article: a });
}
articleBySlug = new Map();
articles.forEach((a) => { if (!articleBySlug.has(slug(a.title))) articleBySlug.set(slug(a.title), a); });
// heading anchors the lore itself links to (e.g. #aralon) also resolve
heads.forEach((h) => { if (h.article) articleBySlug.set(slug(h.raw), h.article); });

const FULL_LIMIT = 450; // lines; bigger sections show their own text plus a contents list
for (const a of articles) {
  const own = bodyLines(a.line + 1, a.ownEnd).join('\n').trim();
  const fullLines = a.end - a.line;
  a.body_md = own;
  a.summary = plain(own).slice(0, 240);
  a.full = fullLines <= FULL_LIMIT;
  a.html = render(a.full ? bodyLines(a.line + 1, a.end).join('\n') : own);
  a.images = [...(a.full ? bodyLines(a.line + 1, a.end) : own.split('\n')).join('\n').matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)]
    .map((m) => ({ path: m[2], alt: m[1], available: fs.existsSync(path.join(LORE, m[2])) }));
  a.words = plain(bodyLines(a.line + 1, a.end).join(' ')).split(' ').filter(Boolean).length;
  a.source = { file: MASTER, line: a.line + 1, url: lineUrl(a.line) };
  a.disagreements = [];
  for (let i = a.line + 1; i < a.ownEnd; i++) {
    if (!lines[i].startsWith('>')) continue;
    const { md, next } = quoteAt(i);
    if (md.includes('⚖')) a.disagreements.push(makeDisagreement(md, i, { type: 'article', id: a.id }).id);
    i = next - 1;
  }
}

// ---------- names appendix ----------

const namesHead = heads.find((h) => h.title.startsWith('Appendix: Names'));
const names = parseTable(namesHead.line, namesHead.end).map(({ cells }) => ({
  canonical: clean(cells[0]), variants: plain(cells[1]), variants_md: cells[1],
}));

// ---------- the vault: the lore repo's Obsidian folders ----------
// Besides ARTHERIA.md, the lore repo keeps one note per thing in folders (Characters/,
// Creatures/, Materials/...). Each note joins the entry of the same name, or becomes a
// new entry when ARTHERIA.md doesn't have one yet. The DM's folders are never read here.

// A note's properties: Obsidian's YAML front matter between --- lines at the very top.
// Only what Obsidian's property editor writes is read: text, true/false, and lists.
function frontMatter(md) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(md);
  if (!m) return { props: {}, body: md };
  const val = (v) => {
    v = v.trim();
    if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(',').map(val).filter((x) => x !== '');
    if (/^(["']).*\1$/.test(v)) return v.slice(1, -1);
    return v === 'true' ? true : v === 'false' ? false : v;
  };
  const props = {}; let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && key) { if (!Array.isArray(props[key])) props[key] = []; props[key].push(val(item[1])); continue; }
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) { key = kv[1]; props[key] = kv[2].trim() === '' ? [] : val(kv[2]); }
  }
  return { props, body: md.slice(m[0].length) };
}
const propsCache = new Map();
const propsOf = (rel) => {
  if (!propsCache.has(rel)) propsCache.set(rel, frontMatter(fs.readFileSync(path.join(LORE, rel), 'utf8')).props);
  return propsCache.get(rel);
};
const listOf = (v) => (v == null || v === '' ? [] : [].concat(v).map(String));
// A property that names a picture in the lore repo ("[[file.webp]]" or "file.webp"):
// its site path, and the picture is copied into the build.
const pictureProp = (ref) => {
  const rel = imageFiles.get(String(ref || '').replace(/^!?\[\[|\]\]$/g, '').split('|')[0].trim());
  if (rel) existingImages.add(rel);
  return rel ? encodeURI(rel) : null;
};

const VAULT = [
  ['Locations', 'places'], ['Peoples', 'peoples'], ['Characters', 'characters'], ['Groups and Clans', 'groups'],
  ['Divinity, Gods', 'gods'], ['Creatures', 'creatures'], ['Artifacts', 'artifacts'], ['Materials', 'materials'],
  ['The World', 'concepts'], ['Stories and Lore', 'legends'], ['Songs', 'legends'],
];
// Notes whose file name differs from the entry they describe in ARTHERIA.md.
// Entries ARTHERIA.md files under artifacts that the vault keeps under Materials.
const MOVE_TO = { materials: ['artifacts'] };

const noteTitle = (file) => file.replace(/\.md$/, '')
  .replace(/^[^\p{L}\p{N}]+/u, '') // leading emoji
  .replace(/^\d+\.\s*/, '').replace(/[_]/g, ' ').trim();
// A folder's overview note opens its category page instead of becoming an entry.
// (or a note whose `type` property is `overview`)
const mainNote = (t) => /(^|\W)main(\W|$)/i.test(t);

const imageFiles = new Map();
(function walkImages(rel) {
  for (const f of fs.readdirSync(path.join(LORE, rel || '.'), { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    const r = rel ? path.posix.join(rel, f.name) : f.name;
    if (f.isDirectory()) walkImages(r); else if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name) && !imageFiles.has(f.name)) imageFiles.set(f.name, r);
  }
})('');

const keysOf = (name) => {
  const n = norm(name.replace(/\s+[–—:-]\s+.*$/, '').replace(/\([^)]*\)/g, ''));
  const keys = new Set([n, norm(name)]);
  for (const q of name.matchAll(/[‘'“"]([^’'”"]{3,})[’'”"]/g)) keys.add(norm(q[1]));
  return [...keys].filter(Boolean);
};
// Same name (ignoring "the", a subtitle after a dash, and a plural s); for characters, a
// first name or nickname is enough ("Biliran" is "Biliran, the Scorched Earth Soldier").
const sing = (k) => k.replace(/s$/, '');
// A note's `aliases` property names the entry it belongs to when its title differs
// ("The Elven" is "Elves"); they are tried before the title itself.
function findEntity(cats, title, aliases = []) {
  for (const a of aliases) { const e = findOne(cats, a); if (e) return e; }
  return findOne(cats, title);
}
function findOne(cats, target) {
  const keys = keysOf(target).map(sing);
  const pool = entities.filter((e) => cats.includes(e.category));
  return pool.find((e) => keysOf(e.name).map(sing).some((k) => keys.includes(k)) || keys.includes(sing(e.id)))
    || (cats[0] === 'characters' ? pool.find((e) => keys.some((k) => k.length >= 4 && (wordRe(k).test(norm(e.name))
      || keysOf(e.name).some((ek) => ek.length >= 4 && wordRe(ek).test(k))))) : null);
}

const vaultNotes = []; // { rel, title, entity }
const categoryIntro = {}; // category -> rel
const vaultUrl = (rel) => `${REPO_URL}/blob/main/${rel.split('/').map(encodeURIComponent).join('/')}`;
function attach(category, title, rel, extra = {}) {
  const own = noteTitle(path.basename(rel)) === title; // the note is this entry's own
  let e = findEntity([category, ...(MOVE_TO[category] || [])], title, own ? listOf(propsOf(rel).aliases) : []);
  if (e && e.category !== category) { idsTaken.get(e.category).delete(e.id); e.category = category; idsTaken.get(category).add(e.id); }
  if (!e) e = addEntity(category, title.replace(/\s+[–—]\s+.*$/, '').replace(/ Notes$/, ''), { kind: null, from_vault: true, file: rel, ...extra });
  e.notes = e.notes || [];
  e.notes.push({ title, path: rel });
  vaultNotes.push({ rel, title, entity: e });
  return e;
}
for (const [dir, category] of VAULT) {
  const walk = (rel, depth) => {
    const abs = path.join(LORE, rel);
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = path.posix.join(rel, f.name);
      if (f.isDirectory()) { walk(r, depth + 1); continue; }
      if (!f.name.endsWith('.md')) continue;
      const parts = r.split('/').slice(1, -1).map(noteTitle);
      const title = noteTitle(f.name);
      if (dir === 'Locations' && parts.length) {
        // Locations/<place>/<note>: notes on that place. Locations/<place>/Characters/[<band>/]<person>
        const place = parts[0];
        if (parts[1] === 'Characters') {
          const band = parts[2];
          if (band && (title === 'Lore' || /^(A|The)\s/.test(title))) attach('groups', band, r, { kind: 'group', group: place });
          else attach('characters', title, r, { group: band || place });
        } else attach('places', place, r, { kind: 'settlement' });
        continue;
      }
      if (mainNote(title) || propsOf(r).type === 'overview') {
        if (parts.length) attach(category, parts[parts.length - 1], r, { group: dir === 'Songs' ? 'Songs' : undefined });
        else categoryIntro[category] = r;
        continue;
      }
      attach(category, parts.length ? title : title, r, {
        group: dir === 'Songs' ? 'Songs' : dir === 'Stories and Lore' ? 'Stories and lore' : parts[parts.length - 1] || 'From the notes',
      });
    }
  };
  walk(dir, 0);
}

// Obsidian's [[links]] and ![[embeds]], made into ordinary Markdown.
const noteTarget = new Map(); // note name (any case) -> href
const unresolved = new Set(); // [[links]] that name no note or entry, reported at the end
const warnings = []; // other things to tidy in the lore repo, reported at the end (they never fail the build)
const hrefOf = (e) => `#/e/${e.category}/${e.id}`;
function obsidian(md) {
  return frontMatter(md).body.replace(/\r\n/g, '\n')
    // ![[file.webp|alt text]]: Obsidian's embed, whose text after | is the picture's alt
    // text (a number there is a width, and is ignored). The alt text describes the picture
    // for screen readers and anyone the image fails to reach; it is not shown as a caption.
    .replace(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (m, f, extra) => {
      const rel = imageFiles.get(f.trim());
      if (!rel) return '';
      const alt = (extra || '').split('|').map((x) => x.trim()).find((x) => x && !/^\d+(x\d+)?$/.test(x)) || '';
      return alt ? `![${alt.replace(/[[\]]/g, '')}](<${rel}> "alt-only")` : `![](<${rel}>)`;
    })
    .replace(/\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]+))?\]\]/g, (m, target, heading, label) => {
      const text = (label || target || heading || '').trim();
      const t = target.trim();
      if (t === 'ARTHERIA') {
        const a = heading && articleBySlug.get(slug(heading));
        return `[${text}](${a ? `#/a/${a.id}` : '#/book'})`;
      }
      const href = resolveLink(t);
      if (!href && t && !/\.(webp|png|jpe?g|gif|svg)$/i.test(t)) unresolved.add(t.replace(/\\$/, ''));
      return href ? `[${text.replace(/\\$/, '')}](${href})` : text.replace(/\\$/, '');
    })
    .replace(/^(\s*\|?\s*)([^|\n]{1,60}?)(\s*\|.*)$/gm, (row, lead, cell, rest) => {
      // A table that lists entities by plain name (the category overview notes do):
      // link the first cell when it names exactly one entry.
      if (/^[-:\s]+$/.test(cell) || /\[|\]|^name$/i.test(cell) || /^[#>*+-]\s|^#/.test(cell)) return row;
      const href = resolveLink(cell, true);
      return href ? `${lead}[${cell}](${href})${rest}` : row;
    });
}

// The note a [[link]] points at, tolerating how vault links are written in practice:
// a folder path, a "\" escaping the | inside a table, *italics*, a " 1" duplicate suffix,
// a category's overview note, or a first name / alias instead of the note's full name.
// `strict` (plain table text) only accepts an exact name or alias, never a first name.
const linkAlias = new Map(); // lower-cased name -> href, filled once entities and notes are known
function resolveLink(raw, strict = false) {
  const t = raw.trim().replace(/\\$/, '').replace(/^[*_]+|[*_]+$/g, '').trim();
  if (!t) return null;
  const base = t.split('/').pop();
  const tries = [t, base, noteTitle(base), base.replace(/\s+\d+$/, '')];
  for (const k of tries) {
    const hit = noteTarget.get(k.toLowerCase()) || linkAlias.get(k.toLowerCase()) || linkAlias.get(norm(k));
    if (hit) return hit;
  }
  if (strict) {
    const head = base.split(/,|\s+[–—-]\s+|\(/)[0].trim();
    if (head.length < 4) return null;
    const first = norm(head.replace(TITLES, '')).split(' ')[0];
    return noteTarget.get(head.toLowerCase()) || linkAlias.get(norm(head)) || linkAlias.get(`~${first}`) || null;
  }
  for (const k of tries) {
    const hit = linkAlias.get(`~${norm(k)}`);
    if (hit) return hit;
  }
  return null;
}

const TALES_DIR = 'Tales of Olde (Past Sessions)';
const isAuthorNote = (f) => / Author\.md$/.test(f);
const taleFiles = [];
(function walkTales(rel) {
  const abs = path.join(LORE, rel);
  if (!fs.existsSync(abs)) return;
  for (const f of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const r = path.posix.join(rel, f.name);
    if (f.isDirectory()) walkTales(r); else if (f.name.endsWith('.md') && !isAuthorNote(f.name)) taleFiles.push(r);
  }
})(TALES_DIR);
const taleId = (rel) => slug(path.basename(rel).replace(/\.md$/, '').replace(/_/g, ' '));

for (const e of entities) if (!noteTarget.has(e.name.toLowerCase())) noteTarget.set(e.name.toLowerCase(), hrefOf(e));
for (const v of vaultNotes) {
  const base = path.basename(v.rel).replace(/\.md$/, '');
  noteTarget.set(base.toLowerCase(), hrefOf(v.entity));
  noteTarget.set(noteTitle(base).toLowerCase(), hrefOf(v.entity));
  if (noteTitle(base) === v.title) for (const a of listOf(propsOf(v.rel).aliases)) if (!noteTarget.has(a.toLowerCase())) noteTarget.set(a.toLowerCase(), hrefOf(v.entity));
}
for (const rel of taleFiles) noteTarget.set(path.basename(rel).replace(/\.md$/, '').toLowerCase(), `#/read/${taleId(rel)}`);

// Names a link may use instead of a note's own: overview notes open their category,
// entries answer to their name without "the" or a title, and to the variant spellings
// in the names table. A first name alone ("~" keys) counts only for [[links]], and
// only when no other entry shares it.
for (const [c, rel] of Object.entries(categoryIntro)) {
  const base = path.basename(rel).replace(/\.md$/, '');
  for (const k of [base, noteTitle(base)]) noteTarget.set(k.toLowerCase(), `#/c/${c}`);
}
const TITLES = /^(king|queen|prince|princess|lord|lady|sir|dr\.?|doctor|st\.?|saint|captain|the)\s+/i;
const setAlias = (k, href) => { if (k && !linkAlias.has(k)) linkAlias.set(k, href); };
for (const e of entities) {
  const href = hrefOf(e);
  const unquoted = e.name.replace(/\s*[“"][^”"]+[”"]\s*/g, ' ');
  for (const k of [...keysOf(e.name), ...keysOf(unquoted)]) { setAlias(k, href); setAlias(norm(k.replace(TITLES, '')), href); }
  const pair = /^(\S+) and (\S+) (\S+)$/.exec(e.name); // "Sol and Lu Darak"
  if (pair) { setAlias(norm(`${pair[1]} ${pair[3]}`), href); setAlias(norm(`${pair[2]} ${pair[3]}`), href); }
}
for (const n of names) {
  const href = linkAlias.get(norm(n.canonical));
  if (href) for (const v of [].concat(n.variants || [])) for (const one of String(v).split(/[,;/]/)) setAlias(norm(one), href);
}
const firstNames = new Map();
for (const e of entities.filter((x) => x.category === 'characters')) {
  const first = norm(e.name.replace(TITLES, '')).split(/[ ,]/)[0];
  if (first.length >= 4) firstNames.set(first, firstNames.has(first) ? null : hrefOf(e));
}
for (const [k, href] of firstNames) if (href) linkAlias.set(`~${k}`, href);

const readNote = (rel) => obsidian(fs.readFileSync(path.join(LORE, rel), 'utf8')).replace(/^\s*#\s+[^\n]*\n/, '');
const noteSummary = (md) => {
  const paras = md.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !/^(#|>|!|\||-{3,}|\*{3,})/.test(p));
  const p = paras.find((x) => plain(x).length > 60) || paras[0] || '';
  const t = plain(p);
  return t.length > 320 ? `${t.slice(0, t.lastIndexOf(' ', 320))}…` : t;
};
// Roll tables, for games: a Markdown table whose first header is a die (d4 to d100), under
// the heading that names it ("### Who is at the store today? (d6)"). Each row is a result
// for one number or a range ("1–2"). See the lore repo's CLAUDE.md, "Dropping in an idea".
function rollTables(md) {
  const out = []; let heading = ''; const lines = md.split('\n');
  const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  for (let i = 0; i < lines.length; i++) {
    const h = /^#{1,6}\s+(.+?)\s*$/.exec(lines[i]);
    if (h) { heading = h[1]; continue; }
    if (!/^\s*\|/.test(lines[i])) continue;
    const head = cells(lines[i]); const die = /^d(\d+)$/i.exec(head[0] || '');
    if (!die || !/^\s*\|?[\s:|-]+$/.test(lines[i + 1] || '')) continue;
    const rows = [];
    for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
      const [roll, ...rest] = cells(lines[i]);
      const r = /^(\d+)(?:\s*[–—-]\s*(\d+))?$/.exec(roll);
      if (!r) continue;
      const n = (x) => (Number(x) === 0 && Number(die[1]) === 100 ? 100 : Number(x)); // d100's "00" is 100
      rows.push({ roll, min: n(r[1]), max: n(r[2] || r[1]), text: plain(renderInline(rest.join(' | '))) });
    }
    i--;
    if (rows.length) out.push({ title: heading.replace(/\s*\(d\d+\)\s*$/i, '').trim() || 'Roll table', die: Number(die[1]), rows });
  }
  return out;
}

for (const v of vaultNotes) {
  const md = readNote(v.rel);
  const n = v.entity.notes.find((x) => x.path === v.rel);
  const tables = rollTables(md);
  v.entity.tables = [...(v.entity.tables || []), ...tables];
  for (const t of tables) {
    const hits = new Array(t.die + 1).fill(0);
    for (const r of t.rows) for (let k = r.min; k <= r.max && k <= t.die; k++) hits[k]++;
    const gaps = hits.map((h, k) => (k && !h ? k : 0)).filter(Boolean); const twice = hits.map((h, k) => (h > 1 ? k : 0)).filter(Boolean);
    if (gaps.length || twice.length) warnings.push(`roll table "${t.title}" in ${v.rel}:${gaps.length ? ` no row for ${gaps.join(', ')}` : ''}${twice.length ? ` two rows for ${twice.join(', ')}` : ''}`);
  }
  const noAlt = (md.match(/!\[\]\(/g) || []).length;
  if (noAlt) warnings.push(`${noAlt} picture${noAlt === 1 ? '' : 's'} with no description in ${v.rel}`);
  // a note's own properties describe its entry: an idea not yet canon, its tags
  if (noteTitle(path.basename(v.rel)) === v.title) {
    const props = propsOf(v.rel);
    if (props.status) v.entity.status = String(props.status);
    if (props.tags) v.entity.tags = listOf(props.tags).filter(Boolean);
    if (props.origin) v.entity.origin = String(props.origin); // where it came from outside Artheria
    if (props.created_by) v.entity.created_by = listOf(props.created_by).join(', '); // who made it, when not Mike
    // a document read a certain way (stone, water, mud, light, sun, burn, cloth): its
    // "## Page" sections are the pages the site's document viewer shows, one at a time
    // featured: true puts the entry face out on the library's top shelf, beside the rare books
    if (props.featured === true || props.featured === 'true') v.entity.featured = { cover_color: props.cover_color ? String(props.cover_color) : null };
    if (props.medium) {
      const heads = [...md.matchAll(/^##\s+(.*)$/gm)];
      const pages = heads.map((m, k) => ({ m, k })).filter(({ m }) => /^Page\s+\d+/i.test(m[1])).map(({ m, k }) => ({
        title: m[1].replace(/^Page\s+\d+\s*[:.–—-]?\s*/i, '').trim(),
        html: render(md.slice(m.index + m[0].length, heads[k + 1]?.index ?? md.length).trim()),
      }));
      v.entity.document = { medium: String(props.medium).toLowerCase(), burns_from: props.burns_from ? String(props.burns_from) : null, pages };
    }
  }
  Object.assign(n, { html: render(md), words: plain(md).split(' ').filter(Boolean).length, url: vaultUrl(v.rel) });
  if (!v.entity.summary_md) v.entity.summary_md = noteSummary(md);
}
for (const e of entities.filter((x) => x.from_vault)) e.line = null;
const intros = Object.fromEntries(Object.entries(categoryIntro).map(([c, rel]) => {
  const md = readNote(rel);
  return [c, { path: rel, url: vaultUrl(rel), html: render(md) }];
}));
console.log(`vault notes ${vaultNotes.length}, new entries ${entities.filter((x) => x.from_vault).length}`);

// ---------- linking ----------

const articleIndex = new Map();
for (const a of articles) {
  const keys = [norm(a.title), norm(a.title.split(':')[0]), norm(a.title.replace(/^\d+[a-z]?\.\s*/, ''))];
  keys.forEach((k) => { if (k && !articleIndex.has(k)) articleIndex.set(k, a); });
}

const STOP_KEYS = new Set(['the', 'magic', 'world', 'history', 'today', 'others', 'groups', 'dragons', 'humans', 'elves', 'orcs']);
for (const e of entities) {
  const nameNoQuote = clean(e.name.replace(/[“"][^”"]+[”"]/g, ''));
  const keys = new Set([e.name, nameNoQuote]);
  if (e.category === 'characters') {
    const first = nameNoQuote.split(/[ ,]/)[0];
    if (first.length >= 4) keys.add(first);
    const nick = /[“"]([^”"]+)[”"]/.exec(e.name); if (nick) keys.add(nick[1]);
  }
  if (e.category === 'peoples' && e.name.endsWith('s')) keys.add(e.name);
  e.aliases = names.filter((n) => wordRe(n.canonical).test(e.name) || norm(n.canonical) === norm(e.name))
    .map((n) => ({ canonical: n.canonical, variants: n.variants }));
  e._keys = [...keys].filter((k) => k.length >= 4 && !STOP_KEYS.has(k.toLowerCase()));
  e._res = e._keys.map(wordRe);

  const a = articleIndex.get(norm(e.name)) || articleIndex.get(norm(nameNoQuote)) || null;
  e.article = a ? a.id : null;
  e.summary_html = render(e.summary_md);
  e.summary = plain(e.summary_md);
  e.source = e.from_vault ? { file: e.file, url: vaultUrl(e.file) } : { file: MASTER, line: e.line + 1, url: lineUrl(e.line) };
  if (a) e.images = a.images;
  e.disagreements.forEach((d) => { d.where = { type: 'entity', category: e.category, id: e.id }; });
}

const ref = (e) => ({ category: e.category, id: e.id, name: e.name });
for (const e of entities) {
  const hay = plain(e.summary_md + ' ' + e.disagreements.map((d) => d.text_md).join(' '));
  e.related = entities.filter((o) => o !== e && o.name !== e.name && o._res.some((r) => r.test(hay))).map(ref);
}
for (const e of entities) for (const r of e.related) {
  const o = entities.find((x) => x.category === r.category && x.id === r.id);
  if (!o.related.some((x) => x.category === e.category && x.id === e.id)) o.related.push(ref(e));
}
const articlePlain = new Map(articles.map((a) => [a.id, plain(a.body_md)]));
for (const e of entities) {
  e.mentioned_in = articles
    .map((a) => ({ a, hits: e._res.reduce((n, r) => n + (r.test(articlePlain.get(a.id)) ? 1 : 0), 0) }))
    .filter((x) => x.hits && x.a.id !== e.article)
    .slice(0, 30)
    .map(({ a }) => ({ id: a.id, title: a.title }));
}

// ---------- stories and sessions ----------

// The shelf holds two kinds of book: novels kept as their own files in the lore
// repo (stories/, sessions/), and the long tales told inside ARTHERIA.md itself.
const splitTitle = (t) => {
  const i = t.indexOf(':');
  return i > 0 ? { title: t.slice(0, i).trim(), subtitle: t.slice(i + 1).trim() } : { title: t, subtitle: null };
};
const firstParagraph = (md) => md.split(/\n\s*\n/).map((p) => p.trim())
  .find((p) => p && !p.startsWith('#') && !p.startsWith('>') && !p.startsWith('!') && !/^\*[^*].*\*$/.test(p) && plain(p).length > 60) || '';
const blurb = (md, n = 320) => { const p = plain(firstParagraph(md)); return p.length > n ? `${p.slice(0, p.lastIndexOf(' ', n))}…` : p; };

const stories = [];
const storyHtml = new Map();
function addBook(rel, kind, title) {
  const file = path.join(LORE, rel);
  if (!fs.existsSync(file)) { console.warn(`shelf: ${rel} is not in the lore repo, skipped`); return null; }
  const f = path.basename(rel);
  const body = obsidian(fs.readFileSync(file, 'utf8'));
  // the first # heading is the title only when the file opens with it; later ones are chapters
  const head = body.split('\n').filter((l) => l.trim()).slice(0, 5).join('\n');
  const t = /^#\s+(.+)$/m.exec(head);
  const full = title || (t ? clean(t[1]) : f.replace(/\.md$/, '').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim());
  const id = slug(f.replace(/\.md$/, '').replace(/_/g, ' '));
  if (storyHtml.has(id)) return stories.find((s) => s.id === id);
  const withoutTitle = t ? body.replace(t[0], '') : body;
  storyHtml.set(id, render(withoutTitle));
  stories.push({
    id, full_title: full, ...splitTitle(full), kind,
    words: plain(body).split(' ').length, blurb: blurb(withoutTitle), article: null,
    symbol: pictureProp(propsOf(rel).symbol), // the mark on its cover and spine
    frontispiece: pictureProp(propsOf(rel).frontispiece), // the plate facing its title page
    path: rel, url: `${REPO_URL}/blob/main/${rel.split('/').map(encodeURIComponent).join('/')}`,
  });
  return stories[stories.length - 1];
}
// Books featured by hand: shelf.json at the root of this repo lists lore-repo paths.
const shelfFile = path.join(ROOT, 'shelf.json');
const shelf = fs.existsSync(shelfFile) ? JSON.parse(fs.readFileSync(shelfFile, 'utf8')) : { books: [] };
for (const b of shelf.books || []) {
  const entry = typeof b === 'string' ? { path: b } : b;
  const s = addBook(entry.path, entry.kind || 'session', entry.title);
  if (s) s.featured = true;
}
// Tales of Olde: every session novel in the lore repo's "Tales of Olde (Past Sessions)"
// folder, by year. The DM's author notes beside them stay in the DM's tomes.
for (const rel of taleFiles) {
  const s = addBook(rel, 'session');
  if (!s) continue;
  const y = rel.split('/')[1];
  s.tales_of_olde = true;
  s.year = /^\d{4}$/.test(y) ? Number(y) : null;
}
const tales = stories.filter((s) => s.tales_of_olde)
  .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.full_title.localeCompare(b.full_title));
const taleYears = [...new Set(tales.map((t) => t.year))].map((year) => ({ year, count: tales.filter((t) => t.year === year).length }));
// Any .md in the lore repo's stories/ and sessions/ folders is shelved too.
for (const dir of ['stories', 'sessions']) {
  const d = path.join(LORE, dir);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort()) addBook(`${dir}/${f}`, dir === 'stories' ? 'story' : 'session');
}
const talesParent = articles.find((a) => a.title.startsWith('History and Lore'));
for (const a of articles.filter((x) => talesParent && x.parent === talesParent.id && x.words >= 300)) {
  stories.push({
    id: `tale-${a.id}`, full_title: a.title, ...splitTitle(a.title), kind: 'tale',
    words: a.words, blurb: blurb(lines.slice(a.line + 1, a.end).join('\n')), article: a.id, symbol: null, frontispiece: null,
    path: MASTER, url: a.source.url,
  });
}

// ---------- write ----------

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(API, { recursive: true });
const write = (p, data) => {
  const file = path.join(API, p);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 1));
};
const pub = (e) => {
  const { _keys, _res, line, ...rest } = e;
  return { ...rest, status: e.status || null, origin: e.origin || null, created_by: e.created_by || null, tags: e.tags || [], tables: e.tables || [], disagreements: e.disagreements.map((d) => d.id), url: `${BASE}/api/${e.category}/${e.id}.json` };
};
const pubArticle = ({ line, end, ownEnd, ...a }) => ({ ...a, url: `${BASE}/api/articles/${a.id}.json` });
const dPub = ({ text_md, ...d }) => d;

const builtAt = new Date().toISOString();
const meta = { lore_repo: REPO_URL, lore_commit: loreCommit, built_at: builtAt };

for (const [cat, info] of Object.entries(CATEGORIES)) {
  const list = entities.filter((e) => e.category === cat);
  write(`${cat}.json`, { ...info, id: cat, count: list.length, intro: intros[cat] || null, results: list.map((e) => ({
    id: e.id, name: e.name, kind: e.kind, group: e.group, status: e.status || null, summary: e.summary,
    ...(cat === 'characters' ? { portrait: e.portrait || e.picture || e.image || null, images: e.images || [] } : {}),
    url: `${BASE}/api/${cat}/${e.id}.json`,
  })) });
  for (const e of list) write(`${cat}/${e.id}.json`, { ...pub(e), disagreements: e.disagreements.map(dPub) });
}
// every roll table in the lore, with the entry it belongs to: one file for a game to load
{
  const all = entities.flatMap((e) => (e.tables || []).map((t) => ({ ...t, entry: { category: e.category, id: e.id, name: e.name, status: e.status || null, url: `${BASE}/api/${e.category}/${e.id}.json` } })));
  write('tables.json', { count: all.length, results: all });
}
write('articles.json', { count: articles.length, results: articles.map((a) => ({ id: a.id, title: a.title, level: a.level, path: a.path, parent: a.parent, words: a.words, url: `${BASE}/api/articles/${a.id}.json` })) });
const disagreementById = new Map(disagreements.map((d) => [d.id, d]));
for (const a of articles) {
  const linked = entities.filter((e) => e.article === a.id).map(ref);
  write(`articles/${a.id}.json`, {
    ...pubArticle(a), entities: linked,
    children: a.children.map((c) => { const x = articles.find((y) => y.id === c); return { id: x.id, title: x.title, words: x.words }; }),
    disagreements: a.disagreements.map((id) => dPub(disagreementById.get(id))),
  });
}
write('disagreements.json', { count: disagreements.length, results: disagreements.map(dPub) });
write('sources.json', { count: sources.length, results: sources.map(({ keys, ...s }) => ({ ...s, disagreements: disagreements.filter((d) => d.sources.includes(s.id)).length, url: `${BASE}/api/sources/${s.id}.json` })) });
for (const { keys, ...s } of sources) write(`sources/${s.id}.json`, { ...s, disagreements: disagreements.filter((d) => d.sources.includes(s.id)).map(dPub) });
write('names.json', { count: names.length, results: names.map(({ variants_md, ...n }) => n) });
write('stories.json', { count: stories.length, results: stories });
for (const s of stories.filter((x) => storyHtml.has(x.id))) write(`stories/${s.id}.json`, { ...s, html: storyHtml.get(s.id) });

// ---------- the DM's tomes ----------
// The DM's own notes: Story-Magicians-Tomes-DM/ and the author's notes beside the
// session novels. They are kept out of every other endpoint and search, and written
// as one file sealed with the DM password (AES-GCM, key from PBKDF2). This is a
// courtesy lock for a public site, not real secrecy: the password lives in this repo.
{
  const DM_PASSWORD = process.env.DM_PASSWORD || 'Variegated';
  const DM_DIRS = ['Dungeon Master Tomes-DM', 'Story-Magicians-Tomes-DM'];
  const files = [];
  const walk = (rel) => {
    const abs = path.join(LORE, rel);
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = path.posix.join(rel, f.name);
      if (f.isDirectory()) walk(r); else if (f.name.endsWith('.md')) files.push(r);
    }
  };
  DM_DIRS.forEach(walk);
  for (const r of files) unresolved.delete(noteTitle(path.basename(r))); // a link to a sealed tome is fine
  for (const r of files) unresolved.delete(path.basename(r).replace(/\.md$/, ''));
  const findAuthor = (rel) => {
    const abs = path.join(LORE, rel);
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs, { withFileTypes: true })) {
      const r = path.posix.join(rel, f.name);
      if (f.isDirectory()) findAuthor(r); else if (/ Author\.md$/.test(f.name)) files.push(r);
    }
  };
  findAuthor('Tales of Olde (Past Sessions)');

  const seen = new Set(); const bodies = new Set();
  const docs = files.filter((rel) => { // a note kept at the same place in both DM folders shows once, from the first
    const k = rel.split('/').slice(1).join('/');
    if (bodies.has(k)) return false; bodies.add(k); return true;
  }).map((rel) => {
    const body = fs.readFileSync(path.join(LORE, rel), 'utf8').replace(/\r\n/g, '\n')
      .replace(/!\[\[[^\]]*\]\]/g, '') // Obsidian embeds
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1'); // Obsidian links, as text
    const parts = rel.split('/');
    const file = parts.pop().replace(/\.md$/, '');
    const folder = DM_DIRS.includes(parts[0]) ? parts.slice(1).join(' / ') : 'Author’s notes';
    let id = slug(`${folder} ${file}`) || 'note'; while (seen.has(id)) id += '-2'; seen.add(id);
    return { id, title: file, folder, words: plain(body).split(' ').filter(Boolean).length, path: rel, html: render(body) };
  });

  const salt = crypto.randomBytes(16); const iv = crypto.randomBytes(12); const iter = 150000;
  const key = crypto.pbkdf2Sync(DM_PASSWORD, salt, iter, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([c.update(JSON.stringify({ count: docs.length, results: docs }), 'utf8'), c.final(), c.getAuthTag()]);
  write('dm.json', { salt: salt.toString('base64'), iv: iv.toString('base64'), iter, data: sealed.toString('base64') });
  console.log(`dm notes sealed ${docs.length}`);
}
write('timeline.json', {
  events: entities.filter((e) => e.category === 'history').sort((a, b) => a.order - b.order)
    .map((e) => ({ id: e.id, name: e.name, era: e.era, step: e.step || null, summary: e.summary, url: `${BASE}/api/history/${e.id}.json` })),
  chronology: articles.filter((a) => a.part === 'Part II: Chronology' && !a.title.startsWith('Appendix'))
    .map((a) => ({ id: a.id, title: a.title, level: a.level, summary: a.summary, url: `${BASE}/api/articles/${a.id}.json` })),
});

// ---------- the lore graph, laid out once like a map ----------
{
  const key = (e) => `${e.category}/${e.id}`;
  const byKey = new Map(entities.map((e) => [key(e), e]));
  const edges = new Map();
  const link = (a, b, w) => {
    if (a === b) return;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    edges.set(k, Math.max(edges.get(k) || 0, w));
  };
  // named in each other's summaries
  for (const e of entities) for (const r of e.related) link(key(e), `${r.category}/${r.id}`, 2);
  // named in the other's section of the lore book
  for (const a of entities.filter((x) => x.article)) {
    for (const b of entities) if (b.mentioned_in.some((m) => m.id === a.article)) link(key(a), key(b), 1);
  }
  const nodes = entities.map((e) => ({ id: key(e), name: e.name, category: e.category, kind: e.kind, summary: e.summary.slice(0, 180), degree: 0, x: 0, y: 0 }));
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const links = [...edges].map(([k, w]) => { const [s, t] = k.split('|'); return { s: index.get(s), t: index.get(t), w }; })
    .filter((l) => l.s !== undefined && l.t !== undefined);
  links.forEach((l) => { nodes[l.s].degree++; nodes[l.t].degree++; });

  // Force layout: each category starts in its own region of the map, linked entries pull together,
  // everything pushes apart, and loners drift to the margins like outlying villages.
  const cats = Object.keys(CATEGORIES);
  const r = rng(424242);
  nodes.forEach((n) => {
    const a = (cats.indexOf(n.category) / cats.length) * Math.PI * 2;
    const rad = n.degree ? 420 : 820;
    n.x = Math.cos(a) * rad + (r() - 0.5) * 160; n.y = Math.sin(a) * rad * 0.7 + (r() - 0.5) * 160;
    n.ax = Math.cos(a) * 480; n.ay = Math.sin(a) * 340;
  });
  const N = nodes.length;
  for (let it = 0; it < 600; it++) {
    const temp = 1 - it / 600;
    const fx = new Float64Array(N); const fy = new Float64Array(N);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      let dx = nodes[i].x - nodes[j].x; let dy = nodes[i].y - nodes[j].y;
      let d2 = dx * dx + dy * dy; if (d2 < 1) { dx = r() - 0.5; dy = r() - 0.5; d2 = 1; }
      const f = 16000 / d2; const d = Math.sqrt(d2);
      fx[i] += (dx / d) * f; fy[i] += (dy / d) * f; fx[j] -= (dx / d) * f; fy[j] -= (dy / d) * f;
    }
    for (const l of links) {
      const a = nodes[l.s]; const b = nodes[l.t];
      const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - 150) * 0.03 * l.w;
      fx[l.s] += (dx / d) * f; fy[l.s] += (dy / d) * f; fx[l.t] -= (dx / d) * f; fy[l.t] -= (dy / d) * f;
    }
    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      fx[i] += (n.ax - n.x) * 0.012 - n.x * 0.004; fy[i] += (n.ay - n.y) * 0.012 - n.y * 0.006;
      const m = Math.hypot(fx[i], fy[i]); const cap = 30 * temp + 1;
      n.x += (fx[i] / (m || 1)) * Math.min(m, cap); n.y += (fy[i] / (m || 1)) * Math.min(m, cap);
    }
  }
  // keep symbols and labels from sitting on top of each other
  for (let pass = 0; pass < 120; pass++) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = nodes[i]; const b = nodes[j];
      // labels run sideways, so places need more room left and right than above and below
      const dx = (b.x - a.x) * 0.8; const dy = (b.y - a.y) * 2.2; const d = Math.hypot(dx, dy);
      if (d < 95 && d > 0) { const push = (95 - d) / 2; a.x -= (dx / d) * push; b.x += (dx / d) * push; a.y -= (dy / d) * push * 0.6; b.y += (dy / d) * push * 0.6; }
    }
  }
  const minX = Math.min(...nodes.map((n) => n.x)); const minY = Math.min(...nodes.map((n) => n.y));
  const pad = 90;
  nodes.forEach((n) => { n.x = Math.round(n.x - minX + pad); n.y = Math.round(n.y - minY + pad); delete n.ax; delete n.ay; });
  const width = Math.max(...nodes.map((n) => n.x)) + pad; const height = Math.max(...nodes.map((n) => n.y)) + pad;
  write('graph.json', { width, height, categories: Object.entries(CATEGORIES).map(([id, c]) => ({ id, name: c.name })), nodes, links });
  console.log(`graph ${nodes.length} nodes, ${links.length} roads, ${width}x${height}`);
}

write('search.json', [
  ...entities.map((e) => ({ t: 'e', c: e.category, id: e.id, n: e.name, s: e.summary.slice(0, 160), a: e.aliases.map((x) => x.variants).join(' ') })),
  ...articles.map((a) => ({ t: 'a', id: a.id, n: a.title, s: a.summary.slice(0, 160), p: a.path.slice(1).join(' / ') })),
]);
// One file with everything, for games that want to import the whole world at once.
write('lore.json', {
  ...meta,
  entities: Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, entities.filter((e) => e.category === c).map((e) => {
    const { summary_html, images, notes, ...rest } = pub(e);
    return { ...rest, notes: (notes || []).map(({ html, ...n }) => n), disagreements: e.disagreements.map((d) => d.text) };
  })])),
  disagreements: disagreements.map(({ html, text_md, ...d }) => d),
  sources: sources.map(({ keys, ...s }) => s),
  names: names.map(({ variants_md, ...n }) => n),
  stories,
});
const counts = { ...Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, entities.filter((e) => e.category === c).length])), articles: articles.length, disagreements: disagreements.length, sources: sources.length, names: names.length, stories: stories.length };
write('index.json', {
  name: 'Artheria Compendium API', ...meta, counts,
  tales_of_olde: { count: tales.length, years: taleYears },
  categories: Object.entries(CATEGORIES).map(([id, c]) => ({ id, ...c, count: counts[id], url: `${BASE}/api/${id}.json` })),
  endpoints: {
    category: BASE + '/api/{category}.json', entry: BASE + '/api/{category}/{id}.json', articles: BASE + '/api/articles.json', article: BASE + '/api/articles/{id}.json',
    disagreements: BASE + '/api/disagreements.json', sources: BASE + '/api/sources.json', source: BASE + '/api/sources/{id}.json', names: BASE + '/api/names.json',
    timeline: BASE + '/api/timeline.json', stories: BASE + '/api/stories.json', tables: BASE + '/api/tables.json', search: BASE + '/api/search.json', graph: BASE + '/api/graph.json', everything: BASE + '/api/lore.json',
  },
});

// site + images
fs.cpSync(path.join(ROOT, 'site'), OUT, { recursive: true });

// three.js, served from the site itself (the shelf's 3D models), named by its version
// so a browser never mixes copies; loaded only when the shelf is opened.
{
  const three = path.join(ROOT, 'node_modules', 'three');
  const { version } = JSON.parse(fs.readFileSync(path.join(three, 'package.json'), 'utf8'));
  fs.mkdirSync(path.join(OUT, 'vendor'), { recursive: true });
  fs.copyFileSync(path.join(three, 'build', 'three.module.min.js'), path.join(OUT, 'vendor', `three-${version}.module.js`));
  const controls = fs.readFileSync(path.join(three, 'examples', 'jsm', 'controls', 'OrbitControls.js'), 'utf8')
    .replace(/from 'three';/, `from './three-${version}.module.js';`);
  fs.writeFileSync(path.join(OUT, 'vendor', `three-${version}-OrbitControls.js`), controls);
  for (const f of ['shelf3d.js']) {
    const p = path.join(OUT, f);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll('three-0.160.0', `three-${version}`));
  }
}

// Rare books for the top shelf: one note per book in the lore repo's Rare Books/ folder.
// Properties hold the facts (title, author, credit, details, link, link_label, shelf, and
// the cover: cover, cover_color, cover_veins); the text before the first ## heading is the
// blurb; "## Related" lists [[links]]; "## Visions" lists ![[pictures]], each followed by
// its caption, which the shelf shows rising out of the dark.
{
  const dir = 'Rare Books';
  const files = fs.existsSync(path.join(LORE, dir))
    ? fs.readdirSync(path.join(LORE, dir)).filter((f) => f.endsWith('.md') && !mainNote(noteTitle(f))).sort() : [];
  let label = null;
  const books = files.map((f) => {
    const rel = `${dir}/${f}`;
    const { props } = frontMatter(fs.readFileSync(path.join(LORE, rel), 'utf8'));
    const md = obsidian(fs.readFileSync(path.join(LORE, rel), 'utf8'));
    const sections = { '': [] }; let at = '';
    for (const line of md.split('\n')) {
      const h = /^##\s+(.+?)\s*$/.exec(line);
      if (h) { at = h[1].toLowerCase(); sections[at] = []; } else sections[at].push(line);
    }
    const intro = sections[''].join('\n').replace(/^\s*#\s+[^\n]*\n/, '');
    const items = (name) => (sections[name] || []).map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean);
    label = label || props.shelf || null;
    const title = props.title || noteTitle(f);
    return {
      id: slug(title), title, author: props.author || '', credit: props.credit || '',
      details: listOf(props.details), blurb: plain(intro),
      link: props.link || null, linkLabel: props.link_label || null,
      related: items('related').map((l) => /^\[([^\]]+)\]\(([^)]+)\)$/.exec(l)).filter(Boolean).map((m) => ({ label: m[1], href: m[2] })),
      cover: { image: pictureProp(props.cover), base: props.cover_color || null, veins: listOf(props.cover_veins) },
      visions: items('visions').map((l) => /^!\[([^\]]*)\]\(<?([^)>]+)>?(?:\s+"alt-only")?\)\s*(.*)$/.exec(l)).filter(Boolean)
        .map((m) => { existingImages.add(m[2]); return { src: encodeURI(m[2]), alt: m[1].trim(), caption: m[3].trim() }; }),
    };
  });
  // entries whose notes say featured: true (the lore's documents, say), read here on the site
  const HOW = { stone: 'Carved in stone', water: 'Read only under water', mud: 'Read only in the mire', light: 'Read only by lamplight', sun: 'Read only in the sun', burn: 'Read only by fire', cloth: 'Woven on a banner', banner: 'Woven on a banner', curtain: 'Woven on a hanging' };
  for (const e of entities.filter((x) => x.featured)) {
    const doc = e.document;
    books.push({
      id: `${e.category}-${e.id}`, title: e.name, author: '', credit: '', entry: `#/e/${e.category}/${e.id}`,
      kind: doc ? (HOW[doc.medium] || 'A document') : null,
      details: doc ? [`${doc.pages.length} page${doc.pages.length === 1 ? '' : 's'}`, ...(e.status === 'idea' ? ['An idea, not yet canon'] : [])] : [],
      blurb: e.summary || '', link: null, linkLabel: null, related: [],
      cover: { image: null, base: e.featured.cover_color, veins: [] }, visions: [],
    });
  }
  if (books.length) fs.writeFileSync(path.join(OUT, 'featured.json'), JSON.stringify({ label: label || 'Rare books', books }, null, 2));
  console.log(`rare books ${books.length}`);
}

// Stamp this build's version onto every script, style and data file the site loads,
// so a new deploy is never mixed with copies a browser kept from the last one.
// Every module imports the others with the same stamp, so each still loads only once.
{
  const v = `${(loreCommit || 'local').slice(0, 7)}-${Date.now().toString(36)}`;
  const stamp = (file, rules) => {
    const p = path.join(OUT, file);
    let s = fs.readFileSync(p, 'utf8');
    for (const [re, to] of rules) s = s.replace(re, to);
    fs.writeFileSync(p, s);
  };
  stamp('index.html', [
    [/(src|href)="([\w-]+\.(?:js|css))"/g, `$1="$2?v=${v}"`],
  ]);
  for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith('.js'))) {
    stamp(f, [
      [/from '\.\/([\w-]+\.js)'/g, `from './$1?v=${v}'`],
      [/import\('\.\/([\w-]+\.js)'\)/g, `import('./$1?v=${v}')`],
      [/fetch\('featured\.json'\)/g, `fetch('featured.json?v=${v}')`],
      [/fetch\(`api\/\$\{p\}`\)/g, `fetch(\`api/\${p}?v=${v}\`)`],
    ]);
  }
  console.log(`assets stamped ${v}`);
}
for (const rel of existingImages) {
  fs.mkdirSync(path.join(OUT, path.dirname(rel)), { recursive: true });
  fs.copyFileSync(path.join(LORE, rel), path.join(OUT, rel));
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

console.log(`Built from ${LORE}${loreCommit ? ` @ ${loreCommit.slice(0, 7)}` : ''}`);
console.log(Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`images copied ${existingImages.size}`);
if (unresolved.size) console.warn(`warning: ${unresolved.size} [[links]] name no note or entry: ${[...unresolved].sort().join('; ')}`);
{
  const seen = new Map();
  for (const e of entities) { const k = norm(e.name); seen.set(k, [...(seen.get(k) || []), e]); }
  for (const list of seen.values()) if (list.length > 1) warnings.push(`"${list[0].name}" is listed ${list.length} times: ${list.map((e) => e.category).join(', ')}`);
  const untyped = vaultNotes.filter((v) => noteTitle(path.basename(v.rel)) === v.title && !propsOf(v.rel).type).length;
  if (untyped) warnings.push(`${untyped} entity notes have no type property`);
}
for (const w of warnings) console.warn(`warning: ${w}`);
