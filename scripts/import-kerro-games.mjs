import fs from 'node:fs/promises';

// Scheduled catalog refresh; archive workflow runs after this importer completes.
const CATALOG_URL = 'https://kerro.me/games.json';
const KERRO_ORIGIN = 'https://kerro.me'; // Source catalog credited to Kerro.

const existing = JSON.parse(await fs.readFile('games.json', 'utf8'));
const response = await fetch(CATALOG_URL, { headers: { 'user-agent': 'Snowballz-Kerro-Importer/1.0' } });
if (!response.ok) throw new Error(`Kerro catalog returned HTTP ${response.status}`);
const catalog = await response.json();
if (!Array.isArray(catalog.games)) throw new Error('Kerro catalog has no games array');

const games = Array.isArray(existing.games) ? existing.games : [];
const known = new Set(games.map(g => String(g.id || '').toLowerCase()));
const slug = value => String(value || 'game').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'game';
const folderName = value => slug(value).split('-').filter(Boolean).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('-');
let added = 0;
let skipped = 0;

for (let i = 0; i < catalog.games.length; i++) {
  const g = catalog.games[i] || {};
  const id = String(g.id || '').trim();
  if (!id || known.has(id.toLowerCase())) { skipped++; continue; }

  let playUrl = '';
  if (g.src) {
    playUrl = new URL(String(g.src), KERRO_ORIGIN).href;
  } else if (g.site !== undefined && g.site !== null && String(g.site).trim() !== '') {
    const relative = String(g.path || (id + '/')).replace(/^\/+/, '');
    playUrl = new URL('/vault' + encodeURIComponent(String(g.site)) + '/' + relative, KERRO_ORIGIN).href;
  } else {
    const relative = String(g.path || (id + '/')).replace(/^\/+/, '');
    playUrl = new URL('/games/' + relative, KERRO_ORIGIN).href;
  }

  const image = g.img ? new URL(String(g.img), KERRO_ORIGIN).href : '';
  const ranking = Number(g.ranking);
  games.push({
    id,
    name: String(g.name || id),
    file: folderName(g.name || id),
    image,
    ranking: Number.isFinite(ranking) && ranking > 0 ? ranking : 10000 + i,
    categories: Array.isArray(g.categories) ? g.categories : [],
    added: g.added || '',
    url: playUrl,
    author: 'Kerro',
    source: 'Kerro',
    sourceUrl: 'https://kerro.me/library/'
  });
  known.add(id.toLowerCase());
  added++;
}

await fs.writeFile('games.json', JSON.stringify({ ...existing, games }, null, 2) + '\n');
console.log(`Kerro import complete: added ${added}, skipped ${skipped}, total Snowballz games ${games.length}`);

// Manual refresh trigger: keep this importer duplicate-safe.
