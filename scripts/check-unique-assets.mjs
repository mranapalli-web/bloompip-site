#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'site-asset-manifest.json'), 'utf8'));

function walk(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, ext));
    else if (e.isFile() && (!ext || e.name.endsWith(ext))) out.push(full);
  }
  return out.sort();
}

const hashToFiles = new Map();
for (const img of walk(path.join(ROOT, 'assets', 'img'))) {
  const h = crypto.createHash('sha256').update(fs.readFileSync(img)).digest('hex').slice(0, 12);
  if (!hashToFiles.has(h)) hashToFiles.set(h, []);
  hashToFiles.get(h).push(path.relative(ROOT, img).split(path.sep).join('/'));
}

const dupHashes = [...hashToFiles.entries()].filter(([, files]) => files.length > 1);
console.log('Bloompip Site Unique Asset Audit');
console.log('Duplicate file hashes:', dupHashes.length);
for (const [h, files] of dupHashes) console.log('  -', h, files.join(', '));
console.log('Flagged slots awaiting unique replacement:', manifest.awaitingUniqueReplacement.length);
for (const s of manifest.awaitingUniqueReplacement) console.log('  -', s.slot + ':', s.note);
