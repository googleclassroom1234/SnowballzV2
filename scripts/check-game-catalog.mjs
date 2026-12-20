import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const base = new URL('https://googleclassroom1234.github.io/SnowballzV2/');
const catalog = JSON.parse(await fs.readFile(path.join(root, 'games.json'), 'utf8'));
const games = Array.isArray(catalog.games) ? catalog.games : [];
const missing = [];
let checked = 0;
let external = 0;
let unavailable = 0;

for (const game of games) {
  if (!game || game.available === false) {
    unavailable++;
    continue;
  }

  const folder = String(game.file || game.id || '').trim();
  if (!folder) continue;
  const raw = game.url || './Games/' + encodeURIComponent(folder) + '/index.html';

  let url;
  try {
    url = new URL(String(raw), base);
  } catch {
    missing.push({ name: game.name || game.id, url: raw, reason: 'invalid URL' });
    continue;
  }

  if (url.origin !== base.origin) {
    external++;
    continue;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    missing.push({ name: game.name || game.id, url: raw, reason: 'invalid URL encoding' });
    continue;
  }

  const prefix = '/SnowballzV2/';
  if (!pathname.startsWith(prefix)) {
    missing.push({ name: game.name || game.id, url: raw, reason: 'URL escapes project path' });
    continue;
  }

  const relative = pathname.slice(prefix.length);
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) {
    missing.push({ name: game.name || game.id, url: raw, reason: 'path escapes repository' });
    continue;
  }

  checked++;
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    missing.push({ name: game.name || game.id, url: raw, reason: 'game entry file is missing' });
  }
}

console.log('Game catalog integrity');
console.log('  Catalog entries: ' + games.length);
console.log('  Local game pages checked: ' + checked);
console.log('  External game URLs: ' + external);
console.log('  Unavailable entries hidden: ' + unavailable);
console.log('  Broken playable entries: ' + missing.length);
for (const item of missing) console.error('  BROKEN: ' + item.name + ' — ' + item.reason + ' (' + item.url + ')');

if (missing.length) process.exitCode = 1;
