#!/usr/bin/env node
// Zero-dependency public-site safety check. Run from the repo root:
//   node scripts/check-site-public-safety.mjs
// Checks: C04 internal-name leaks, local asset/link targets, and
// site-asset-manifest.json integrity (incl. zeroRepeatPolicy).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://bloompip.com';
const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === '.git' || e.name === 'node_modules') return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [path.relative(ROOT, full).split(path.sep).join('/')];
  });
}
const files = walk(ROOT);
const fileSet = new Set(files);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 1. C04 leaks. Terms are split so this file never contains them verbatim.
const gap = '(?:[\\s_+-]|%20|&nbsp;|&#160;|<[^>]*>)*';
const banned = [['moon', 'light', 'picnic'], ['hat', 'chy'], ['learning', 'pet']]
  .map((words) => new RegExp(words.join(gap), 'i'));
for (const f of files) {
  const haystacks = [f];
  if (/\.(html|m?js|css|json|xml|txt|svg|md)$/i.test(f)) haystacks.push(read(f));
  for (const re of banned) {
    for (const text of haystacks) {
      const m = text.match(re);
      if (m) fail(f, `C04 leak "${m[0]}"`);
    }
  }
}

// 2. Local targets exist.
function checkRef(from, ref) {
  let url = ref.trim().replace(/&amp;/g, '&');
  if (url.startsWith(SITE)) url = url.slice(SITE.length) || '/';
  if (!url || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return;
  const [beforeHash, hash] = url.split('#');
  let target = beforeHash.split('?')[0];
  if (!target) target = from;
  else if (target.startsWith('/')) target = target.slice(1);
  else target = path.posix.join(path.posix.dirname(from), target);
  if (target === '' || target === '.' || target.endsWith('/')) {
    target = path.posix.join(target, 'index.html');
  } else if (!fileSet.has(target) && fileSet.has(`${target}/index.html`)) {
    target = `${target}/index.html`;
  }
  if (!fileSet.has(target)) return fail(from, `missing target ${ref}`);
  if (hash && target.endsWith('.html') && !read(target).includes(`id="${hash}"`)) {
    fail(from, `missing anchor ${ref}`);
  }
}

const refsByPage = new Map();
for (const f of files) {
  const refs = [];
  if (f.endsWith('.html')) {
    const html = read(f);
    for (const m of html.matchAll(/\s(href|src|action|poster|data-img|data-page)\s*=\s*(["'])(.*?)\2/gi)) refs.push(m[3]);
    for (const m of html.matchAll(/\s(?:data-)?srcset\s*=\s*(["'])(.*?)\1/gi)) {
      refs.push(...m[2].split(',').map((s) => s.trim().split(/\s+/)[0]));
    }
    for (const m of html.matchAll(/\scontent\s*=\s*"(https:\/\/bloompip\.com[^"]*)"/gi)) refs.push(m[1]);
  } else if (f.endsWith('.css')) {
    for (const m of read(f).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) refs.push(m[1]);
  } else if (f.endsWith('.xml')) {
    for (const m of read(f).matchAll(/<loc>(.*?)<\/loc>/g)) refs.push(m[1]);
  } else continue;
  refs.forEach((r) => checkRef(f, r));
  refsByPage.set(f, new Set(refs.map((r) => r.replace(SITE, '').replace(/^\//, ''))));
}

// 3. JSON parses; asset manifest integrity.
for (const f of files.filter((x) => x.endsWith('.json'))) {
  try { JSON.parse(read(f)); } catch (e) { fail(f, `invalid JSON (${e.message})`); }
}
try {
  const manifest = JSON.parse(read('site-asset-manifest.json'));
  if (!Array.isArray(manifest.wiredApproved) || !manifest.wiredApproved.length) {
    fail('site-asset-manifest.json', 'wiredApproved is missing or empty');
  }
  const slots = new Set();
  const owner = new Map();
  for (const entry of manifest.wiredApproved ?? []) {
    const where = `site-asset-manifest.json ${entry.slot}`;
    if (slots.has(entry.slot)) fail(where, 'duplicate slot');
    slots.add(entry.slot);
    if (entry.approved !== true) fail(where, 'wired but not approved');
    if (!fileSet.has(entry.page)) fail(where, `missing page ${entry.page}`);
    if (!entry.files?.length) fail(where, 'no files listed');
    for (const file of entry.files ?? []) {
      if (!fileSet.has(file)) fail(where, `missing file ${file}`);
      if (!refsByPage.get(entry.page)?.has(file)) fail(where, `${file} not used on ${entry.page}`);
      if (manifest.zeroRepeatPolicy && owner.has(file)) fail(where, `${file} also in ${owner.get(file)}`);
      owner.set(file, entry.slot);
    }
  }
  for (const slot of manifest.worldsPageUniqueSlots ?? []) {
    if (!slots.has(slot)) fail('site-asset-manifest.json', `worlds slot ${slot} not wired`);
  }
  if (manifest.zeroRepeatPolicy) {
    const r = spawnSync(process.execPath, ['scripts/check-unique-assets.mjs'], { cwd: ROOT, encoding: 'utf8' });
    if (r.status !== 0) fail('zeroRepeatPolicy', `check-unique-assets.mjs failed\n${r.stdout}${r.stderr}`);
  }
} catch (e) {
  fail('site-asset-manifest.json', e.message);
}

if (errors.length) {
  console.error(`Public-safety check FAILED (${errors.length}):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`Public-safety check passed: ${files.length} files, 0 C04 leaks, 0 missing targets, manifest OK.`);
