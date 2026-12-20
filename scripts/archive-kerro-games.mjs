import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, 'Games');
const BATCH_SIZE = Math.max(1, Math.min(100, Number(process.env.BATCH_SIZE || 100)));
const CONCURRENCY = Math.max(1, Math.min(8, Number(process.env.CONCURRENCY || 6)));
const MAX_GAME_BYTES = 30 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const UA = 'Snowballz-Game-Archive/1.0 (authorized catalog import)';
const catalog = JSON.parse(await fs.readFile(path.join(ROOT, 'games.json'), 'utf8'));
const games = Array.isArray(catalog.games) ? catalog.games : [];

const slug = value => String(value || 'game').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'game';
const safePath = value => value.split('/').filter(Boolean).filter(p => p !== '.' && p !== '..').map(p => p.replace(/[<>:"|?*\x00-\x1f]/g, '_')).join('/');
const relUrl = (fromFile, toFile) => {
  let rel = path.relative(path.dirname(fromFile), toFile).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
};
function outputPath(url, pageUrl, folder) {
  const u = new URL(url);
  const page = new URL(pageUrl);
  let tail;
  const base = page.pathname.endsWith('/') ? page.pathname : page.pathname.slice(0, page.pathname.lastIndexOf('/') + 1);
  if (u.origin === page.origin && u.pathname.startsWith(base)) tail = u.pathname.slice(base.length);
  else tail = '__external__/' + u.host + u.pathname;
  if (!tail || tail.endsWith('/')) tail += 'index.html';
  if (u.search) tail = tail.replace(/(\.[^./]+)?$/, (_, ext = '') => '_' + crypto.createHash('sha1').update(u.search).digest('hex').slice(0, 8) + ext);
  return path.join(folder, safePath(tail));
}
function isFetchable(raw) {
  return !!raw && !/^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(raw.trim());
}
async function fetchBuffer(url) {
  const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
  if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + url);
  const len = Number(response.headers.get('content-length') || 0);
  if (len > MAX_FILE_BYTES) throw new Error('File too large (' + len + ' bytes): ' + url);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_FILE_BYTES) throw new Error('File too large (' + data.length + ' bytes): ' + url);
  return { data, type: response.headers.get('content-type') || '' };
}
async function archiveCover(game, folderName) {
  const raw = game.image || game.img;
  if (!raw) { delete game.img; return; }

  const imageName = slug(game.name || game.id);
  const targetDir = path.join(ROOT, 'assets', 'games');
  await fs.mkdir(targetDir, { recursive: true });

  if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
    const localPath = path.resolve(ROOT, raw.startsWith('./') ? raw.slice(2) : raw);
    if (raw.startsWith('./Games/') && localPath.startsWith(GAMES_DIR + path.sep)) {
      try {
        const ext = path.extname(localPath) || '.png';
        const filename = imageName + ext;
        await fs.copyFile(localPath, path.join(targetDir, filename));
        game.image = './assets/games/' + filename;
      } catch (error) {
        console.warn('  local cover move skipped for ' + (game.name || game.id) + ': ' + error.message);
      }
    }
    delete game.img;
    return;
  }

  let parsed;
  try { parsed = new URL(raw); } catch { delete game.img; return; }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'kerro.me' && !host.endsWith('.kerro.me')) { delete game.img; return; }

  try {
    const result = await fetchBuffer(raw);
    if (!result.type.startsWith('image/')) throw new Error('Cover URL did not return an image');
    const extFromType = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'})[result.type.split(';')[0]] || '';
    const extFromUrl = path.extname(parsed.pathname).slice(1).toLowerCase();
    const ext = /^(jpg|jpeg|png|webp|gif|avif)$/.test(extFromUrl) ? extFromUrl : (extFromType || 'png');
    const filename = imageName + '.' + ext;
    await fs.writeFile(path.join(targetDir, filename), result.data);
    game.image = './assets/games/' + filename;
  } catch (error) {
    console.warn('  cover skipped for ' + (game.name || game.id) + ': ' + error.message);
    delete game.image;
  }
  delete game.img;
}
async function archiveGame(game) {
  const folderName = slug(game.name || game.id).split('-').filter(Boolean).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('-');
  const folder = path.join(GAMES_DIR, folderName);
  const entryUrl = game.url || game.remoteUrl;
  if (!entryUrl) throw new Error('No source URL');
  const htmlData = await fetchBuffer(entryUrl);
  const html = htmlData.data.toString('utf8');
  if (!/<html[\s>]/i.test(html) && !/<!doctype html/i.test(html)) throw new Error('Source did not return an HTML page');
  await fs.mkdir(folder, { recursive: true });
  let totalBytes = htmlData.data.length;
  const saved = new Map();
  const queue = [];
  const attrPattern = /\b(src|href|poster|data-src|data-url)\s*=\s*(["'])(.*?)\2/gi;
  const rewritten = html.replace(attrPattern, (whole, attr, quote, raw, offset, source) => {
    if (attr.toLowerCase() === 'href') {
      const before = source.slice(0, offset).toLowerCase();
      if (before.lastIndexOf('<link') < before.lastIndexOf('<a')) return whole;
    }
    if (!isFetchable(raw)) return whole;
    let absolute;
    try { absolute = new URL(raw, entryUrl).href; } catch { return whole; }
    if (!/^https?:/i.test(absolute)) return whole;
    queue.push(absolute);
    const dest = outputPath(absolute, entryUrl, folder);
    return attr + '=' + quote + relUrl(path.join(folder, 'index.html'), dest) + quote;
  });
  const seen = new Set();
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url) || saved.has(url)) continue;
    seen.add(url);
    try {
      const result = await fetchBuffer(url);
      totalBytes += result.data.length;
      if (totalBytes > MAX_GAME_BYTES) throw new Error('Game exceeded ' + MAX_GAME_BYTES + ' byte archive limit');
      const dest = outputPath(url, entryUrl, folder);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      let body = result.data;
      if (/text\/css/i.test(result.type) || /\.css(?:[?#]|$)/i.test(url)) {
        let css = body.toString('utf8');
        css = css.replace(/url\(\s*(["']?)(.*?)\1\s*\)/gi, (whole, q, raw) => {
          if (!isFetchable(raw)) return whole;
          let absolute;
          try { absolute = new URL(raw, url).href; } catch { return whole; }
          if (!/^https?:/i.test(absolute)) return whole;
          queue.push(absolute);
          return 'url("' + relUrl(dest, outputPath(absolute, entryUrl, folder)) + '")';
        });
        body = Buffer.from(css);
      }
      await fs.writeFile(dest, body);
      saved.set(url, dest);
    } catch (error) {
      console.warn('  asset skipped: ' + error.message);
    }
  }
  await fs.writeFile(path.join(folder, 'index.html'), rewritten);
  await fs.writeFile(path.join(folder, 'SOURCE.txt'), 'Game: ' + (game.name || game.id) + '\nOriginal page: ' + entryUrl + '\nCatalog credit: Kerro — https://kerro.me/library/\nDownloaded by Snowballz automated importer. Some games may still require external services or dynamically loaded assets.\n');
  game.remoteUrl = entryUrl;
  game.url = './Games/' + encodeURIComponent(folderName) + '/index.html';
  game.file = folderName;
  game.localDownloaded = true;
  game.localFileCount = saved.size + 2;
  game.localBytes = totalBytes;
  game.localImportedAt = new Date().toISOString();
  delete game.localImportError;
  return { files: saved.size + 2, bytes: totalBytes };
}

const pending = games.filter(g => g && g.source === 'Kerro' && (g.url || g.remoteUrl) && !g.localDownloaded);
const batch = pending.slice(0, BATCH_SIZE);
if (!batch.length) console.log('No pending Kerro games remain.');
let ok = 0, failed = 0;
let nextIndex = 0;
async function worker() {
  while (true) {
    const index = nextIndex++;
    if (index >= batch.length) return;
    const game = batch[index];
    try {
      const result = await archiveGame(game);
      ok++;
      console.log('IMPORTED ' + game.name + ': ' + result.files + ' files, ' + result.bytes + ' bytes');
    } catch (error) {
      failed++;
      game.localImportError = String(error.message || error).slice(0, 500);
      console.error('FAILED ' + game.name + ': ' + game.localImportError);
    }
  }
}
console.log('Archiving ' + batch.length + ' games with ' + Math.min(CONCURRENCY, batch.length) + ' concurrent workers.');
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batch.length) }, () => worker()));
// Localize covers for every already archived Kerro game before writing the catalog.
for (const game of games.filter(g => g && g.source === 'Kerro' && g.localDownloaded)) {
  const folderName = slug(game.file || game.name || game.id).split('-').filter(Boolean).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('-');
  await archiveCover(game, folderName);
  delete game.remoteUrl;
}
await fs.writeFile(path.join(ROOT, 'games.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log('Batch complete: ' + ok + ' imported, ' + failed + ' failed, ' + (pending.length - batch.length) + ' pending before this run.');
