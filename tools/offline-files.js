#!/usr/bin/env node
/* Rewrites the FILES list in sw.js (what the game keeps for offline play) from the files on
   disk, and bumps VERSION so phones fetch the new copies. Run it after adding or changing
   any file: node tools/offline-files.js */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const walk = (dir) => fs.readdirSync(path.join(root, dir)).sort().flatMap((f) => {
  const rel = dir + '/' + f;
  return fs.statSync(path.join(root, rel)).isDirectory() ? walk(rel) : [rel];
});
const files = ['./', 'index.html', 'manifest.webmanifest', ...['css', 'js', 'icons', 'assets'].flatMap(walk)];
const sw = path.join(root, 'sw.js');
let s = fs.readFileSync(sw, 'utf8');
const n = +s.match(/tidynest-v(\d+)/)[1] + 1;
const lines = [];
for (let i = 0; i < files.length; i += 6) lines.push('  ' + files.slice(i, i + 6).map((f) => `'${f}'`).join(', ') + ',');
s = s.replace(/const VERSION = '[^']*';/, `const VERSION = 'tidynest-v${n}';`)
  .replace(/const FILES = \[[\s\S]*?\n\];/, `const FILES = [\n${lines.join('\n')}\n];`);
fs.writeFileSync(sw, s);
console.log(`sw.js: ${files.length} files, version tidynest-v${n}`);
