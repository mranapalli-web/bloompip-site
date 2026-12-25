#!/usr/bin/env node
// Zero-dependency public-safety check. Run from anywhere: node scripts/check-site-public-safety.mjs
// Checks: blocked internal names (C04), local asset/link integrity, site-asset-manifest.json.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://bloompip.com';
const errors = [];
const warnings = [];

// Blocked names are base64-encoded so this public file does not publish them.
const BLOCKED = ['bW9vbmxpZ2h0IHBpY25pYw==', 'aGF0Y2h5', 'bGVhcm5pbmcgcGV0'].map((b) => {
  const words = Buffer.from(b, 'base64').toString().split(' ');
  return new RegExp(words.join('[\\s_.+-]*') + (words.length > 1 ? 's?(?![a-z])' : ''), 'i');
});

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === '.git' || e.name === 'node_modules') return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [path.relative(ROOT, full).split(path.sep).join('/')];
  });
}
const files = walk(ROOT).sort();
const fileSet = new Set(files);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&nbsp;/g, ' ')
  .replace(/%20/g, ' ');

// 1. C04: every file name and every file body (binaries included, to catch embedded metadata).
for (const f of files) {
  const raw = decode(read(f));
  const views = [f, raw, raw.replace(/<\/?(?:a|b|i|em|strong|span)\b[^>]*>/gi, '')];
  BLOCKED.forEach((re, i) => {
    if (views.some((v) => re.test(v))) errors.push(`C04: blocked name #${i + 1} in ${f}`);
  });
}

// 2. Local references.
let refCount = 0;
function resolve(ref, from) {
  let r = decode(ref.trim()).replace(/&amp;/g, '&');
  if (r.startsWith(SITE)) r = r.slice(SITE.length) || '/';
  else if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(r)) return; // external, mailto:, data:
  if (!r) return;
  refCount++;
  const [beforeHash, hash] = r.split('#');
  const p = beforeHash.split('?')[0];
  let target = !p ? from : p.startsWith('/') ? p.slice(1) : path.posix.join(path.posix.dirname(from), p);
  if (target === '' || target === '.') target = 'index.html';
  else if (target.endsWith('/')) target += 'index.html';
  else if (!fileSet.has(target) && fileSet.has(`${target}/index.html`)) target += '/index.html';
  if (!fileSet.has(target)) errors.push(`MISSING: ${from} -> ${ref}`);
  else if (hash && target.endsWith('.html') && !new RegExp(`\\sid=["']${hash.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(read(target))) {
    errors.push(`ANCHOR: ${from} -> ${ref}`);
  }
}
const srcset = (v, from) => v.split(',').forEach((c) => resolve(c.trim().split(/\s+/)[0], from));

for (const f of files) {
  if (f.endsWith('.html')) {
    const s = read(f);
    for (const m of s.matchAll(/\s(?:src|href|action|poster|data-img|data-page)=["']([^"']*)["']/g)) resolve(m[1], f);
    for (const m of s.matchAll(/\s(?:srcset|data-srcset)=["']([^"']*)["']/g)) srcset(m[1], f);
    for (const m of s.matchAll(/<meta[^>]+property=["']og:(?:image|url)["'][^>]+content=["']([^"']*)["']/g)) resolve(m[1], f);
  } else if (f.endsWith('.css')) {
    for (const m of read(f).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) resolve(m[1], f);
  } else if (f.endsWith('.xml')) {
    for (const m of read(f).matchAll(/<loc>([^<]*)<\/loc>/g)) resolve(m[1], f);
  }
}

// 3. Asset manifest.
const MANIFEST = 'site-asset-manifest.json';
let manifest;
try { manifest = JSON.parse(read(MANIFEST)); } catch (e) { errors.push(`MANIFEST: ${e.message}`); }
if (manifest) {
  if (manifest.zeroRepeatPolicy !== true) errors.push('MANIFEST: zeroRepeatPolicy must be true');
  if (!Array.isArray(manifest.wiredApproved)) errors.push('MANIFEST: wiredApproved must be an array');
  const slots = new Set();
  const listed = new Set();
  const hashes = new Map();
  const pages = files.filter((f) => f.endsWith('.html'));
  for (const e of manifest.wiredApproved ?? []) {
    if (slots.has(e.slot)) errors.push(`MANIFEST: duplicate slot ${e.slot}`);
    slots.add(e.slot);
    if (e.approved !== true) errors.push(`MANIFEST: ${e.slot} is wired but not approved`);
    if (!fileSet.has(e.page)) errors.push(`MANIFEST: ${e.slot} page missing: ${e.page}`);
    for (const file of e.files ?? []) {
      if (listed.has(file)) errors.push(`MANIFEST: ${file} listed twice`);
      listed.add(file);
      if (!fileSet.has(file)) { errors.push(`MANIFEST: ${e.slot} file missing: ${file}`); continue; }
      const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('hex');
      if (hashes.has(hash)) errors.push(`REPEAT: ${file} is byte-identical to ${hashes.get(hash)}`);
      hashes.set(hash, file);
      // Social-card meta tags do not count as an on-page repeat.
      const used = pages.filter((p) => read(p).replace(/<meta[^>]*>/g, '').includes(`/${file}`));
      if (!used.includes(e.page)) errors.push(`MANIFEST: ${e.slot} ${file} is not used on ${e.page}`);
      for (const p of used) if (p !== e.page) errors.push(`REPEAT: ${file} also used on ${p}`);
    }
  }
  for (const slot of [...(manifest.homepageWorldCards ?? []), ...(manifest.worldsPageUniqueSlots ?? [])]) {
    if (!slots.has(slot)) warnings.push(`slot ${slot} is declared but has no wiredApproved file list`);
  }
}

for (const w of warnings) console.log(`WARN  ${w}`);
for (const e of errors) console.log(`FAIL  ${e}`);
console.log(`Scanned ${files.length} files, ${refCount} local references: ${errors.length} error(s), ${warnings.length} warning(s).`);
process.exit(errors.length ? 1 : 0);
