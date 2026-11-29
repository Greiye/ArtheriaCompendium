// The DM's tomes: the Dungeon Master's own notes, behind the same stone door as the
// library. Choosing the tab fades the door in, the chains and padlock climb back
// onto it, and a riddle asks for the password. The right answer unlocks the door the
// way the entrance does; anything else is turned away.
//
// The notes arrive as one sealed file (api/dm.json), opened in the browser with the
// password. It keeps casual readers out; it is not real secrecy.

import { gateSvg } from './gate.js';

const QUESTION = 'What botanical term describes leaves or petals that feature irregular patches, streaks, or borders of different colors, most commonly due to a lack of chlorophyll in certain cells?';
const KEY = 'artheria-dm';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, reduce.matches ? 0 : ms));
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let notes = null; // the opened tomes, kept for this visit

async function open(password) {
  const box = await fetch('api/dm.json', { cache: 'no-cache' }).then((r) => r.json());
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(box.salt), iterations: box.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(box.iv) }, key, b64(box.data)); // throws on a wrong password
  return JSON.parse(new TextDecoder().decode(plain));
}

async function unlocked() {
  if (notes) return notes;
  let saved = null;
  try { saved = sessionStorage.getItem(KEY); } catch { /* storage blocked */ }
  if (!saved) return null;
  try { notes = await open(saved); } catch { try { sessionStorage.removeItem(KEY); } catch { /* */ } }
  return notes;
}

// The door, as a popup. Resolves true once the right answer opens it, false if the reader walks away.
function askAtTheDoor(sound) {
  return new Promise((resolve) => {
    const back = document.activeElement;
    const pop = document.createElement('div');
    pop.className = 'gate dm-gate unlocked dropped';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-labelledby', 'dmQuestion');
    pop.innerHTML = `
      <div class="gate-mist" aria-hidden="true"></div>
      <button type="button" class="dm-leave" title="Leave the door">×<span class="visually-hidden">Leave the door</span></button>
      <div class="gate-stage">${gateSvg()}</div>
      <form class="gate-copy dm-copy" autocomplete="off">
        <p class="seal-text">The Dungeon Master’s tomes are sealed behind this door. Answer the riddle to pass.</p>
        <p class="seal-question dm-question" id="dmQuestion">${QUESTION}</p>
        <p class="gate-note dm-hint">Note: capitalize the password.</p>
        <div class="dm-field">
          <label for="dmPass" class="visually-hidden">Password</label>
          <input id="dmPass" type="password" placeholder="Password" autocapitalize="off" autocorrect="off" spellcheck="false" required>
          <button type="submit">Open</button>
        </div>
        <p class="dm-error" role="alert" aria-live="assertive"></p>
      </form>`;
    document.body.append(pop);
    document.body.classList.add('sealed');

    const form = pop.querySelector('form');
    const input = pop.querySelector('#dmPass');
    const error = pop.querySelector('.dm-error');
    const submit = form.querySelector('button[type="submit"]');

    // fade in, then the lock and chains climb back onto the door and snap shut
    requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add('shown')));
    (async () => {
      await wait(700);
      pop.classList.add('relocking');
      pop.classList.remove('dropped');
      await wait(950);
      pop.classList.remove('unlocked');
      sound.lockDrop?.(0.2);
      await wait(300);
      pop.classList.remove('relocking');
      pop.classList.add('ready');
      input.focus();
    })();

    const close = async (ok) => {
      pop.classList.remove('shown');
      await wait(600);
      pop.remove();
      document.body.classList.remove('sealed');
      if (!ok) back?.focus?.();
      resolve(ok);
    };

    pop.querySelector('.dm-leave').addEventListener('click', () => close(false));
    pop.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !pop.classList.contains('opening')) close(false); });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const guess = input.value.trim();
      if (!guess || pop.classList.contains('opening')) return;
      submit.disabled = true;
      error.textContent = '';
      try {
        notes = await open(guess);
      } catch {
        submit.disabled = false;
        error.textContent = 'Incorrect password';
        pop.classList.remove('denied'); void pop.offsetWidth; pop.classList.add('denied');
        input.select();
        return;
      }
      try { sessionStorage.setItem(KEY, guess); } catch { /* storage blocked */ }
      // the entrance's own sequence: key turns, lock and chains fall, the doors grind apart
      pop.classList.add('opening');
      sound.unlock();
      pop.classList.add('unlocked');
      await wait(450); pop.classList.add('dropped'); sound.lockDrop(0.45);
      await wait(1050); pop.classList.add('parting'); sound.grind(2.6);
      await wait(2400);
      close(true);
    });
  });
}

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function sealedPage(main) {
  main.innerHTML = `
    <article class="page">
      <h1>The DM’s tomes</h1>
      <p class="kind">Sealed behind the stone door.</p>
      <p><button type="button" class="dm-knock">Approach the door</button></p>
    </article>`;
}

export async function dmView(main, sound, id) {
  let tomes = await unlocked();
  if (!tomes) {
    sealedPage(main);
    const knock = () => askAtTheDoor(sound).then((ok) => { if (ok) dmView(main, sound, id); });
    main.querySelector('.dm-knock').addEventListener('click', knock);
    knock();
    return;
  }

  if (id) {
    const d = tomes.results.find((x) => x.id === id);
    if (!d) throw new Error('not found');
    main.innerHTML = `
      <article class="page">
        <p class="crumbs"><a href="#/dm">The DM’s tomes</a> / ${esc(d.folder)}</p>
        <h1>${esc(d.title)}</h1>
        <div class="prose">${d.html || '<p><em>This note is still blank.</em></p>'}</div>
        <div class="meta"><p>${esc(d.path)}</p></div>
      </article>`;
    return;
  }

  const groups = new Map();
  for (const d of tomes.results) {
    const g = d.folder || 'Loose pages';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(d);
  }
  main.innerHTML = `
    <article class="page">
      <h1>The DM’s tomes</h1>
      <p class="kind">The Dungeon Master’s notes, drafts and ideas. Not canon until the lore book says so.</p>
      ${[...groups].map(([g, list]) => `
        <h2 class="group-title">${esc(g)}</h2>
        <ul class="links">${list.map((d) => `<li><a href="#/dm/${d.id}">${esc(d.title)}</a></li>`).join('')}</ul>`).join('')}
    </article>`;
}
