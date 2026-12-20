import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIR = path.join(ROOT, 'assets', 'games');
const BATCH_SIZE = Math.max(1, Math.min(300, Number(process.env.BATCH_SIZE || 300)));
const CONCURRENCY = Math.max(1, Math.min(16, Number(process.env.CONCURRENCY || 12)));
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const UA = 'Snowballz-Game-Art-Archive/1.0 (authorized catalog import)';
const catalogPath = path.join(ROOT, 'games.json');
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
const games = Array.isArray(catalog.games) ? catalog.games : [];

const slug = value => String(value || 'game').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'game';

async function downloadImage(url) {
  const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const type = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
  if (!extensions[type]) throw new Error('Unsupported image content type: ' + type);
  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_IMAGE_BYTES) throw new Error('Image exceeds size limit');
  const data = Buffer.from(await response.arrayBuffer());
  if (!data.length || data.length > MAX_IMAGE_BYTES) throw new Error('Image is empty or exceeds size limit');
  return { data, ext: extensions[type] };
}

const pending = games.filter(game => {
  if (game.source !== 'Kerro') return false;
  const raw = game.image || game.img || '';
  if (!/^https?:\/\//i.test(raw)) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host === 'kerro.me' || host.endsWith('.kerro.me');
  } catch { return false; }
}).slice(0, BATCH_SIZE);

await fs.mkdir(TARGET_DIR, { recursive: true });
let cursor = 0, downloaded = 0, failed = 0;
const usedNames = new Set();

async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= pending.length) return;
    const game = pending[index];
    try {
      const raw = game.image || game.img;
      const result = await downloadImage(raw);
      let filename = slug(game.name || game.id) + '.' + result.ext;
      if (usedNames.has(filename)) filename = slug(game.name || game.id) + '-' + slug(game.id) + '.' + result.ext;
      usedNames.add(filename);
      await fs.writeFile(path.join(TARGET_DIR, filename), result.data);
      game.image = './assets/games/' + filename;
      delete game.img;
      downloaded++;
      console.log('IMAGE ' + game.name + ' -> ' + filename);
    } catch (error) {
      failed++;
      console.warn('IMAGE FAILED ' + (game.name || game.id) + ': ' + error.message);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, () => worker()));
await fs.writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
console.log('Image-only batch complete: ' + downloaded + ' downloaded, ' + failed + ' failed, ' + pending.length + ' attempted. No game files were downloaded.');
