/* REYHAN ABELARD — Local Portfolio CMS Server (Zero-dependency Node.js) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SITE_DIR = path.join(ROOT, 'site');
const ADMIN_DIR = __dirname;
const DATA_FILE = path.join(SITE_DIR, 'assets', 'data.js');
const MEDIA_DIR = path.join(SITE_DIR, 'media');
const VIDEO_DIR = path.join(SITE_DIR, 'video');
// Full-res originals stay local (not deployed). The site uses <id>-3200.webp for Hero HD.
const ORIG_DIR = path.join(ADMIN_DIR, 'originals');
// Untouched copies of a photo's WebP sizes from before its first crop (for Reset crop)
const PRECROP_DIR = path.join(ADMIN_DIR, 'precrop');
const BACKUP_DIR = path.join(ADMIN_DIR, 'backups');
const TRASH_DIR = path.join(ADMIN_DIR, 'trash');
const TRASH_MEDIA_DIR = path.join(TRASH_DIR, 'media');
const TRASH_VIDEO_DIR = path.join(TRASH_DIR, 'video');
const TRASH_INDEX = path.join(TRASH_DIR, 'index.json');

const PORT = Number(process.env.PORT || 4321);
const HOST = '127.0.0.1';

fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(VIDEO_DIR, { recursive: true });
fs.mkdirSync(ORIG_DIR, { recursive: true });
fs.mkdirSync(PRECROP_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.mkdirSync(TRASH_MEDIA_DIR, { recursive: true });
fs.mkdirSync(TRASH_VIDEO_DIR, { recursive: true });

function readTrash() {
  try {
    if (!fs.existsSync(TRASH_INDEX)) return [];
    const parsed = JSON.parse(fs.readFileSync(TRASH_INDEX, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTrash(items) {
  const tmp = TRASH_INDEX + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmp, TRASH_INDEX);
}

function moveFileSafe(src, dst) {
  if (!fs.existsSync(src)) return false;
  try {
    fs.renameSync(src, dst);
  } catch {
    fs.copyFileSync(src, dst);
    fs.unlinkSync(src);
  }
  return true;
}

function trashPhotosByIds(ids) {
  const idSet = new Set(ids);
  const data = readData();
  const trash = readTrash();
  let movedCount = 0;

  for (const id of idSet) {
    const rec = data.photos[id];
    if (!rec) continue;
    const files = [];
    for (const size of [600, 1200, 2200, 3200]) {
      const fn = `${id}-${size}.webp`;
      if (moveFileSafe(path.join(MEDIA_DIR, fn), path.join(TRASH_MEDIA_DIR, fn))) files.push(fn);
    }
    if (rec.orig) {
      const ofn = path.basename(rec.orig);
      const ofrom = fs.existsSync(path.join(ORIG_DIR, ofn)) ? path.join(ORIG_DIR, ofn) : path.join(MEDIA_DIR, ofn);
      if (moveFileSafe(ofrom, path.join(TRASH_MEDIA_DIR, ofn))) files.push(ofn);
    }
    trash.unshift({
      trashId: `tr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      kind: 'photo',
      id,
      photo: rec,
      files,
      trashedAt: new Date().toISOString(),
    });
    delete data.photos[id];
    movedCount++;
  }

  if (Array.isArray(data.hero)) {
    data.hero = data.hero.filter((x) => !(typeof x === 'string' && idSet.has(x)));
  }
  for (const cs of data.cases || []) {
    if (idSet.has(cs.cover)) cs.cover = '';
    if (Array.isArray(cs.home)) cs.home = cs.home.filter((x) => !idSet.has(x));
    for (const ch of cs.chapters || []) {
      if (Array.isArray(ch.items)) ch.items = ch.items.filter((x) => !(typeof x === 'string' && idSet.has(x)));
    }
    if (!cs.cover) {
      const firstImg = (cs.chapters || []).flatMap((ch) => ch.items || []).find((it) => typeof it === 'string');
      if (firstImg) cs.cover = firstImg;
    }
  }
  writeTrash(trash);
  writeData(data);
  return { movedCount, data: readData(), trash };
}

function trashVideoByFile(file) {
  const safeFile = path.basename(file);
  const base = safeFile.replace(/\.[^.]+$/, '');
  const posterName = `${base}.jpg`;
  const hasVid = moveFileSafe(path.join(VIDEO_DIR, safeFile), path.join(TRASH_VIDEO_DIR, safeFile));
  const hasPoster = moveFileSafe(path.join(VIDEO_DIR, posterName), path.join(TRASH_VIDEO_DIR, posterName));

  const trash = readTrash();
  if (hasVid || hasPoster) {
    trash.unshift({
      trashId: `tr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      kind: 'video',
      file: safeFile,
      poster: hasPoster ? posterName : '',
      trashedAt: new Date().toISOString(),
    });
    writeTrash(trash);
  }

  const vPath = `video/${safeFile}`;
  const pPath = `video/${posterName}`;
  const data = readData();
  if (Array.isArray(data.hero)) {
    data.hero = data.hero.filter((x) => !(x && typeof x === 'object' && x.v === vPath));
  }
  for (const cs of data.cases || []) {
    if (cs.cover === pPath) cs.cover = '';
    if (cs.film && cs.film.v === vPath) delete cs.film;
    for (const ch of cs.chapters || []) {
      if (Array.isArray(ch.items)) {
        ch.items = ch.items.filter((x) => !(x && typeof x === 'object' && x.v === vPath));
      }
    }
  }
  writeData(data);
  return { data: readData(), videos: listVideos(), trash };
}

function purgeTrashEntry(entry) {
  if (entry.kind === 'photo') {
    for (const fn of entry.files || []) {
      const fp = path.join(TRASH_MEDIA_DIR, path.basename(fn));
      if (fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch {} }
    }
  } else if (entry.kind === 'video') {
    if (entry.file) {
      const vp = path.join(TRASH_VIDEO_DIR, path.basename(entry.file));
      if (fs.existsSync(vp)) { try { fs.unlinkSync(vp); } catch {} }
    }
    if (entry.poster) {
      const pp = path.join(TRASH_VIDEO_DIR, path.basename(entry.poster));
      if (fs.existsSync(pp)) { try { fs.unlinkSync(pp); } catch {} }
    }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { ok: false, error: message });
}

function readData() {
  const raw = fs.readFileSync(DATA_FILE, 'utf8').trim();
  const prefix = 'window.DATA=';
  let jsonStr = raw;
  if (jsonStr.startsWith(prefix)) {
    jsonStr = jsonStr.slice(prefix.length);
  }
  if (jsonStr.endsWith(';')) {
    jsonStr = jsonStr.slice(0, -1);
  }
  return JSON.parse(jsonStr);
}

function createBackup() {
  if (!fs.existsSync(DATA_FILE)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `data-${stamp}.js`;
  fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, name));
  // Keep only the latest 20 backups
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith('data-') && f.endsWith('.js'))
    .sort();
  while (files.length > 20) {
    const old = files.shift();
    try { fs.unlinkSync(path.join(BACKUP_DIR, old)); } catch {}
  }
  return name;
}

function writeData(data) {
  // Normalize counts on cases
  if (Array.isArray(data.cases)) {
    let specNo = 1;
    for (const c of data.cases) {
      if (!Array.isArray(c.chapters)) c.chapters = [];
      c.count = c.chapters.reduce((sum, ch) => sum + (Array.isArray(ch.items) ? ch.items.length : 0), 0);
      if (c.type === 'specialty') {
        c.no = String(specNo++).padStart(2, '0');
      } else {
        delete c.no;
      }
    }
  }
  createBackup();
  const out = 'window.DATA=' + JSON.stringify(data) + ';';
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, out, 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function readBody(req, maxBytes = 250 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function safeSlug(str) {
  return String(str || 'video')
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'video';
}

function serveFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  if (stat.isDirectory()) {
    return serveFile(req, res, path.join(filePath, 'index.html'));
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      if (start >= stat.size || end >= stat.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Type': contentType,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
}

function listVideos() {
  const files = fs.readdirSync(VIDEO_DIR);
  const videos = files
    .filter((f) => /\.(mp4|webm|mov)$/i.test(f))
    .sort()
    .map((f) => {
      const base = f.replace(/\.[^.]+$/, '');
      const posterFile = files.find((x) => x.toLowerCase() === `${base.toLowerCase()}.jpg` || x.toLowerCase() === `${base.toLowerCase()}.webp`);
      const stat = fs.statSync(path.join(VIDEO_DIR, f));
      return {
        file: f,
        v: `video/${f}`,
        p: posterFile ? `video/${posterFile}` : '',
        size: stat.size,
      };
    });
  return videos;
}

function listBackups() {
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith('data-') && f.endsWith('.js'))
    .sort()
    .reverse()
    .map((name) => {
      const st = fs.statSync(path.join(BACKUP_DIR, name));
      return { name, size: st.size, mtime: st.mtime.toISOString() };
    });
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  // GET /api/data
  if (req.method === 'GET' && pathname === '/api/data') {
    const data = readData();
    return sendJson(res, 200, { ok: true, data, videos: listVideos(), backups: listBackups(), trash: readTrash() });
  }

  // PUT /api/data
  if (req.method === 'PUT' && pathname === '/api/data') {
    const buf = await readBody(req, 50 * 1024 * 1024);
    const payload = JSON.parse(buf.toString('utf8'));
    if (!payload || typeof payload !== 'object' || !payload.photos || !Array.isArray(payload.cases)) {
      return sendError(res, 400, 'Invalid data structure');
    }
    writeData(payload);
    return sendJson(res, 200, { ok: true, data: readData(), backups: listBackups() });
  }

  // POST /api/media/photo  (JSON with base64 webp sizes + metadata)
  if (req.method === 'POST' && pathname === '/api/media/photo') {
    const buf = await readBody(req, 60 * 1024 * 1024);
    const body = JSON.parse(buf.toString('utf8'));
    const { w, h, q, c, x, cap, webp600, webp1200, webp2200 } = body;
    if (!w || !h || !webp600 || !webp1200 || !webp2200) {
      return sendError(res, 400, 'Missing image payload fields');
    }
    const data = readData();
    let id;
    do {
      id = crypto.randomBytes(5).toString('hex');
    } while (data.photos[id]);

    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-600.webp`), Buffer.from(webp600, 'base64'));
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-1200.webp`), Buffer.from(webp1200, 'base64'));
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-2200.webp`), Buffer.from(webp2200, 'base64'));

    const record = {
      w: Math.round(Number(w)),
      h: Math.round(Number(h)),
      q: String(q || ''),
      c: String(c || '#1a1a1a'),
      x: String(x || ''),
      cap: String(cap || ''),
    };
    data.photos[id] = record;
    writeData(data);

    return sendJson(res, 200, { ok: true, id, photo: record });
  }

  // POST /api/media/photo-orig?id=<id>&ext=<ext> (stores untouched original full-res photo for Hero HD)
  if (req.method === 'POST' && pathname === '/api/media/photo-orig') {
    const id = urlObj.searchParams.get('id') || '';
    const extRaw = (urlObj.searchParams.get('ext') || '.jpg').toLowerCase();
    const ext = /^\.[a-z0-9]{2,5}$/.test(extRaw) ? extRaw : '.jpg';
    if (!/^[a-z0-9_-]+$/i.test(id)) return sendError(res, 400, 'Invalid photo ID');
    const data = readData();
    if (!data.photos[id]) return sendError(res, 404, 'Photo record not found');
    const origBuf = await readBody(req, 120 * 1024 * 1024);
    const filename = `${id}-orig${ext}`;
    fs.writeFileSync(path.join(ORIG_DIR, filename), origBuf);
    data.photos[id].orig = filename;
    writeData(data);
    return sendJson(res, 200, { ok: true, id, orig: filename, photo: data.photos[id] });
  }

  // POST /api/media/photo-hd  (JSON {id, webp3200}) -> <id>-3200.webp used by the Hero
  if (req.method === 'POST' && pathname === '/api/media/photo-hd') {
    const body = JSON.parse((await readBody(req, 40 * 1024 * 1024)).toString('utf8'));
    const id = String(body.id || '');
    if (!/^[a-z0-9_-]+$/i.test(id) || !body.webp3200) return sendError(res, 400, 'Invalid HD payload');
    const data = readData();
    if (!data.photos[id]) return sendError(res, 404, 'Photo record not found');
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-3200.webp`), Buffer.from(body.webp3200, 'base64'));
    data.photos[id].hd = 1;
    writeData(data);
    return sendJson(res, 200, { ok: true, id, photo: data.photos[id] });
  }

  // GET /api/media/crop-source?id=<id> -> best uncropped source (original > pre-crop 2200 > current 2200)
  if (req.method === 'GET' && pathname === '/api/media/crop-source') {
    const id = urlObj.searchParams.get('id') || '';
    if (!/^[a-z0-9_-]+$/i.test(id)) return sendError(res, 400, 'Invalid photo ID');
    const rec = readData().photos[id];
    if (!rec) return sendError(res, 404, 'Photo record not found');
    const cands = [];
    if (rec.orig) cands.push(path.join(ORIG_DIR, path.basename(rec.orig)), path.join(MEDIA_DIR, path.basename(rec.orig)));
    cands.push(path.join(PRECROP_DIR, `${id}-3200.webp`), path.join(PRECROP_DIR, `${id}-2200.webp`), path.join(MEDIA_DIR, `${id}-3200.webp`), path.join(MEDIA_DIR, `${id}-2200.webp`));
    const hit = rec.crop ? cands.find((f) => fs.existsSync(f) && !f.startsWith(MEDIA_DIR + path.sep + id + '-')) || cands.find((f) => fs.existsSync(f)) : cands.find((f) => fs.existsSync(f));
    if (!hit) return sendError(res, 404, 'Source file not found');
    return serveFile(req, res, hit);
  }

  // POST /api/media/photo-crop  (JSON {id,w,h,q,c,crop,webp600,webp1200,webp2200[,webp3200]})
  if (req.method === 'POST' && pathname === '/api/media/photo-crop') {
    const body = JSON.parse((await readBody(req, 120 * 1024 * 1024)).toString('utf8'));
    const id = String(body.id || '');
    if (!/^[a-z0-9_-]+$/i.test(id) || !body.webp600 || !body.webp1200 || !body.webp2200) return sendError(res, 400, 'Invalid crop payload');
    const data = readData();
    const rec = data.photos[id];
    if (!rec) return sendError(res, 404, 'Photo record not found');
    if (!rec.pre) {
      // first crop: keep the untouched files + metadata so the crop can be undone
      for (const size of [600, 1200, 2200, 3200]) {
        const from = path.join(MEDIA_DIR, `${id}-${size}.webp`), to = path.join(PRECROP_DIR, `${id}-${size}.webp`);
        if (fs.existsSync(from) && !fs.existsSync(to)) fs.copyFileSync(from, to);
      }
      rec.pre = { w: rec.w, h: rec.h, q: rec.q, c: rec.c };
    }
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-600.webp`), Buffer.from(body.webp600, 'base64'));
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-1200.webp`), Buffer.from(body.webp1200, 'base64'));
    fs.writeFileSync(path.join(MEDIA_DIR, `${id}-2200.webp`), Buffer.from(body.webp2200, 'base64'));
    if (body.webp3200) fs.writeFileSync(path.join(MEDIA_DIR, `${id}-3200.webp`), Buffer.from(body.webp3200, 'base64'));
    rec.w = Math.round(Number(body.w)); rec.h = Math.round(Number(body.h));
    if (body.q) rec.q = String(body.q);
    if (body.c) rec.c = String(body.c);
    rec.crop = body.crop || null;
    rec.v = Date.now();
    writeData(data);
    return sendJson(res, 200, { ok: true, id, photo: data.photos[id] });
  }

  // POST /api/media/photo-uncrop  (JSON {id}) -> restore the pre-crop files
  if (req.method === 'POST' && pathname === '/api/media/photo-uncrop') {
    const body = JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8'));
    const id = String(body.id || '');
    const data = readData();
    const rec = data.photos[id];
    if (!rec || !rec.pre) return sendError(res, 400, 'Foto ini belum pernah di-crop');
    for (const size of [600, 1200, 2200, 3200]) {
      const from = path.join(PRECROP_DIR, `${id}-${size}.webp`);
      if (fs.existsSync(from)) fs.copyFileSync(from, path.join(MEDIA_DIR, `${id}-${size}.webp`));
    }
    Object.assign(rec, rec.pre);
    delete rec.pre; delete rec.crop;
    rec.v = Date.now();
    writeData(data);
    return sendJson(res, 200, { ok: true, id, photo: data.photos[id] });
  }

  // DELETE /api/media/photo/:id  -> move to Trash (Backup & Restore)
  if (req.method === 'DELETE' && pathname.startsWith('/api/media/photo/')) {
    const id = pathname.slice('/api/media/photo/'.length);
    if (!/^[a-z0-9_-]+$/i.test(id)) return sendError(res, 400, 'Invalid photo ID');
    const result = trashPhotosByIds([id]);
    return sendJson(res, 200, { ok: true, data: result.data, trash: result.trash, backups: listBackups() });
  }

  // POST /api/media/video  (raw video body; filename/ratio/label in query params)
  if (req.method === 'POST' && pathname === '/api/media/video') {
    const origName = urlObj.searchParams.get('name') || 'video.mp4';
    const ext = (path.extname(origName).toLowerCase() || '.mp4').replace(/[^.a-z0-9]/g, '') || '.mp4';
    let base = safeSlug(origName);
    let finalName = base + ext;
    let idx = 2;
    while (fs.existsSync(path.join(VIDEO_DIR, finalName))) {
      finalName = `${base}-${idx++}${ext}`;
    }
    const videoBuf = await readBody(req, 500 * 1024 * 1024);
    fs.writeFileSync(path.join(VIDEO_DIR, finalName), videoBuf);
    const posterBase = finalName.replace(/\.[^.]+$/, '');
    return sendJson(res, 200, {
      ok: true,
      file: finalName,
      v: `video/${finalName}`,
      posterBase,
    });
  }

  // POST /api/media/poster (raw jpeg/webp poster for a video)
  if (req.method === 'POST' && pathname === '/api/media/poster') {
    const base = safeSlug(urlObj.searchParams.get('base') || 'poster');
    const buf = await readBody(req, 20 * 1024 * 1024);
    const file = `${base}.jpg`;
    fs.writeFileSync(path.join(VIDEO_DIR, file), buf);
    return sendJson(res, 200, { ok: true, p: `video/${file}` });
  }

  // POST /api/media/delete-photos -> batch move to Trash (Backup & Restore)
  if (req.method === 'POST' && pathname === '/api/media/delete-photos') {
    const buf = await readBody(req, 5 * 1024 * 1024);
    const body = JSON.parse(buf.toString('utf8'));
    const ids = (Array.isArray(body.ids) ? body.ids : []).filter((id) => typeof id === 'string' && /^[a-z0-9_-]+$/i.test(id));
    if (!ids.length) return sendError(res, 400, 'No valid photo IDs');
    const result = trashPhotosByIds(ids);
    return sendJson(res, 200, { ok: true, deleted: result.movedCount, data: result.data, trash: result.trash, backups: listBackups() });
  }

  // DELETE /api/media/video/:file -> move to Trash (Backup & Restore)
  if (req.method === 'DELETE' && pathname.startsWith('/api/media/video/')) {
    const file = path.basename(decodeURIComponent(pathname.slice('/api/media/video/'.length)));
    const result = trashVideoByFile(file);
    return sendJson(res, 200, { ok: true, data: result.data, videos: result.videos, trash: result.trash, backups: listBackups() });
  }

  // POST /api/trash/restore -> restore a trashed photo or video back to Library
  if (req.method === 'POST' && pathname === '/api/trash/restore') {
    const buf = await readBody(req, 1024 * 1024);
    const { trashId } = JSON.parse(buf.toString('utf8'));
    const trash = readTrash();
    const idx = trash.findIndex((t) => t.trashId === trashId);
    if (idx < 0) return sendError(res, 404, 'Trash item not found');
    const entry = trash[idx];
    const data = readData();

    if (entry.kind === 'photo') {
      for (const fn of entry.files || []) {
        const bn = path.basename(fn);
        moveFileSafe(path.join(TRASH_MEDIA_DIR, bn), path.join(/-orig\./.test(bn) ? ORIG_DIR : MEDIA_DIR, bn));
      }
      if (entry.id && entry.photo) {
        data.photos[entry.id] = entry.photo;
        writeData(data);
      }
    } else if (entry.kind === 'video') {
      if (entry.file) {
        moveFileSafe(path.join(TRASH_VIDEO_DIR, path.basename(entry.file)), path.join(VIDEO_DIR, path.basename(entry.file)));
      }
      if (entry.poster) {
        moveFileSafe(path.join(TRASH_VIDEO_DIR, path.basename(entry.poster)), path.join(VIDEO_DIR, path.basename(entry.poster)));
      }
    }

    trash.splice(idx, 1);
    writeTrash(trash);
    return sendJson(res, 200, { ok: true, data: readData(), videos: listVideos(), trash, backups: listBackups() });
  }

  // DELETE /api/trash/:trashId -> permanently delete one item from Trash
  if (req.method === 'DELETE' && pathname.startsWith('/api/trash/')) {
    const trashId = decodeURIComponent(pathname.slice('/api/trash/'.length));
    const trash = readTrash();
    const idx = trash.findIndex((t) => t.trashId === trashId);
    if (idx < 0) return sendError(res, 404, 'Trash item not found');
    purgeTrashEntry(trash[idx]);
    trash.splice(idx, 1);
    writeTrash(trash);
    return sendJson(res, 200, { ok: true, trash });
  }

  // DELETE /api/trash -> permanently delete ALL items in Trash
  if (req.method === 'DELETE' && pathname === '/api/trash') {
    const trash = readTrash();
    const count = trash.length;
    for (const entry of trash) purgeTrashEntry(entry);
    writeTrash([]);
    return sendJson(res, 200, { ok: true, deleted: count, trash: [] });
  }

  // DELETE /api/backups (delete all backups)
  if (req.method === 'DELETE' && pathname === '/api/backups') {
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('data-') && f.endsWith('.js'));
    let deleted = 0;
    for (const f of files) {
      try { fs.unlinkSync(path.join(BACKUP_DIR, f)); deleted++; } catch {}
    }
    return sendJson(res, 200, { ok: true, deleted, backups: listBackups() });
  }

  // DELETE /api/backups/:name (delete single backup)
  if (req.method === 'DELETE' && pathname.startsWith('/api/backups/')) {
    const safe = path.basename(decodeURIComponent(pathname.slice('/api/backups/'.length)));
    const target = path.join(BACKUP_DIR, safe);
    if (!safe.startsWith('data-') || !fs.existsSync(target)) {
      return sendError(res, 404, 'Backup not found');
    }
    fs.unlinkSync(target);
    return sendJson(res, 200, { ok: true, backups: listBackups() });
  }

  // POST /api/backups/restore
  if (req.method === 'POST' && pathname === '/api/backups/restore') {
    const buf = await readBody(req, 1024 * 1024);
    const { name } = JSON.parse(buf.toString('utf8'));
    const safe = path.basename(String(name || ''));
    const src = path.join(BACKUP_DIR, safe);
    if (!safe.startsWith('data-') || !fs.existsSync(src)) {
      return sendError(res, 404, 'Backup not found');
    }
    createBackup();
    fs.copyFileSync(src, DATA_FILE);
    return sendJson(res, 200, { ok: true, data: readData(), backups: listBackups() });
  }

  return sendError(res, 404, 'API endpoint not found');
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, urlObj);
    }

    if (pathname === '/admin' || pathname === '/admin/') {
      return serveFile(req, res, path.join(ADMIN_DIR, 'index.html'));
    }

    if (pathname.startsWith('/admin/')) {
      const rel = pathname.slice('/admin/'.length);
      const target = path.resolve(ADMIN_DIR, rel);
      if (!target.startsWith(ADMIN_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      return serveFile(req, res, target);
    }

    // Serve static portfolio site at /
    const relSite = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = path.resolve(SITE_DIR, relSite);
    if (!target.startsWith(SITE_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    return serveFile(req, res, target);
  } catch (err) {
    console.error('[CMS Error]', err);
    if (!res.headersSent) {
      sendError(res, 500, err.message || 'Internal Server Error');
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ================================================');
  console.log('   REYHAN ABELARD — PORTFOLIO STUDIO (CMS LOKAL)');
  console.log('  ================================================');
  console.log(`   Admin Panel : http://${HOST}:${PORT}/admin`);
  console.log(`   Live Site   : http://${HOST}:${PORT}/`);
  console.log('   Tekan Ctrl+C untuk mematikan server.');
  console.log('  ================================================');
  console.log('');
});
