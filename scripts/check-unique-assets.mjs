#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IMG_DIRS = ['assets/img', 'assets/images', 'assets/hosts'];

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile() && /\.(?:png|jpe?g|webp)$/i.test(e.name)) out.push(full);
  }
  return out.sort();
}

const hashToFiles = new Map();
for (const sub of IMG_DIRS) {
  for (const img of walk(path.join(ROOT, sub))) {
    const h = crypto.createHash('sha256').update(fs.readFileSync(img)).digest('hex').slice(0, 12);
    if (!hashToFiles.has(h)) hashToFiles.set(h, []);
    hashToFiles.get(h).push(path.relative(ROOT, img).split(path.sep).join('/'));
  }
}

const dupHashes = [...hashToFiles.entries()].filter(([, files]) => files.length > 1);
console.log('Bloompip Site Unique Asset Audit — Duplicate file hashes:', dupHashes.length);
for (const [h, files] of dupHashes) console.log('  [DUP]', h, files.join(', '));
process.exit(dupHashes.length === 0 ? 0 : 1);
