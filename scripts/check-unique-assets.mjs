#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IMG_DIRS = ['assets/img', 'assets/images', 'assets/hosts'];
const ALLOWED_GLOBAL_REUSE = /logo|favicon/i;

function walk(dir, extRe) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, extRe));
    else if (e.isFile() && extRe.test(e.name)) out.push(full);
  }
  return out.sort();
}

const hashToFiles = new Map();
for (const sub of IMG_DIRS) {
  for (const img of walk(path.join(ROOT, sub), /\.(?:png|jpe?g|webp)$/i)) {
    const h = crypto.createHash('sha256').update(fs.readFileSync(img)).digest('hex').slice(0, 12);
    if (!hashToFiles.has(h)) hashToFiles.set(h, []);
    hashToFiles.get(h).push(path.relative(ROOT, img).split(path.sep).join('/'));
  }
}

const dupHashes = [...hashToFiles.entries()].filter(([, files]) => files.length > 1);
const imgToPages = new Map();
for (const htmlFile of walk(ROOT, /\.html$/i)) {
  const relPage = path.relative(ROOT, htmlFile).split(path.sep).join('/');
  const raw = fs.readFileSync(htmlFile, 'utf8');
  for (const m of raw.matchAll(/\/(assets\/(?:img|images|hosts)\/[^"'\s)]+\.(?:png|jpe?g|webp))/gi)) {
    const asset = m[1];
    if (ALLOWED_GLOBAL_REUSE.test(asset)) continue;
    if (!imgToPages.has(asset)) imgToPages.set(asset, new Set());
    imgToPages.get(asset).add(relPage);
  }
}

const crossPageReuses = [...imgToPages.entries()].filter(([, pages]) => pages.size > 1);
console.log('Bloompip Site Unique Asset Audit — Duplicate hashes:', dupHashes.length, '| Cross-page reuses:', crossPageReuses.length);
for (const [h, files] of dupHashes) console.log('  [DUP HASH]', h, files.join(', '));
for (const [asset, pages] of crossPageReuses) console.log('  [CROSS-PAGE]', asset, '->', [...pages].join(', '));
const nonLogoCrossPage = crossPageReuses.filter(([asset]) => !/pip-sproutling\.(?:webp|jpe?g)$/i.test(asset));
process.exit(dupHashes.length === 0 && nonLogoCrossPage.length === 0 ? 0 : 1);
