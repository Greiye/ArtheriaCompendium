// Checks run on every pull request (and by hand: npm run check, after npm run build).
// 1. every script parses; 2. no top-level name is declared twice in a file (an earlier
// merge duplicated a block and took the site down); 3. the built site loads in a real
// browser, desktop and phone, with no errors, no page wider than the screen, and every
// lore document's viewer showing.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const files = [...fs.readdirSync(path.join(ROOT, 'site')).filter((f) => f.endsWith('.js')).map((f) => `site/${f}`),
  'site/world/simple-buildings.js',
  ...fs.readdirSync(path.join(ROOT, 'scripts')).filter((f) => f.endsWith('.mjs')).map((f) => `scripts/${f}`)];
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' }); } catch (e) { fail.push(`${f} does not parse: ${String(e.stderr).split('\n').find(Boolean)}`); }
  const seen = new Map();
  for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/^(?:export\s+)?(?:const|let|function|async function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  }
  for (const [n, c] of seen) if (c > 1) fail.push(`${f} declares ${n} ${c} times at the top level`);
}
console.log(`parsed ${files.length} scripts`);

if (!process.argv.includes('--no-browser')) {
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) { fail.push('dist/ is missing: run npm run build first'); } else {
    const { chromium, devices } = createRequire(import.meta.url)('playwright'); // require, so a global install works too
    const port = 4400 + Math.floor(Math.random() * 400);
    const server = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs')], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 600));
    const base = `http://localhost:${port}/`;
    const artifacts = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'api', 'artifacts.json'), 'utf8')).results;
    const docs = artifacts.filter((a) => JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'api', 'artifacts', `${a.id}.json`), 'utf8')).document);
    const routes = ['', '#/stories', '#/book', ...docs.map((d) => `#/e/artifacts/${d.id}`)];
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      for (const [label, opts] of [['desktop', { viewport: { width: 1300, height: 900 } }], ['phone', devices['iPhone 13']]]) {
        const ctx = await browser.newContext(opts); const page = await ctx.newPage();
        await page.addInitScript(() => sessionStorage.setItem('artheria-entered', 'yes'));
        const errors = []; page.on('pageerror', (e) => errors.push(e.message));
        for (const r of routes) {
          errors.length = 0;
          await page.goto(base + r); await page.waitForTimeout(r.startsWith('#/e/') ? 1400 : 1800);
          if (r.startsWith('#/e/') && !(await page.locator('#relic .relic-stage > *').count())) fail.push(`${label} ${r}: the document viewer did not show`);
          const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
          if (sw > iw + 1) fail.push(`${label} ${r || '/'}: page is ${sw}px wide on a ${iw}px screen`);
          for (const e of errors) fail.push(`${label} ${r || '/'}: ${e}`);
        }
        await ctx.close();
      }
      console.log(`checked ${routes.length} pages on desktop and phone (${docs.length} documents)`);
    } finally { await browser.close(); server.kill(); }
  }
}
for (const f of fail) console.error(`✗ ${f}`);
if (fail.length) process.exit(1);
console.log('all checks passed');
