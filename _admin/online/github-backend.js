/* Portfolio Studio — ONLINE backend.
   Runs the same /api/* the local server.js offers, but inside the browser, on top of the GitHub repo.
   Every change becomes a commit on GitHub; Vercel then redeploys the site by itself (±1 minute).
   Loaded before admin.js on /login. Nothing here runs on the local CMS. */
(() => {
  'use strict';

  const realFetch = window.fetch.bind(window);
  const KEY = 'ra_cms_session';
  const P = {
    data: 'site/assets/data.js',
    media: 'site/media/',
    video: 'site/video/',
    trash: '_admin/trash-online/',
    trashIdx: '_admin/trash-online/index.json',
    precrop: '_admin/precrop-online/',
  };
  const MAX_FILE = 95 * 1024 * 1024; // GitHub refuses files over 100 MB

  let cfg = null; // { token, repo, branch, api }
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });

  const S = {
    head: null,
    tree: new Map(),      // path -> { sha, size }   (what the repo will contain after the next commit)
    remote: new Set(),    // paths that exist in the last pushed commit
    local: new Map(),     // path -> Blob            (files created in this session, for instant previews)
    urls: new Map(),      // path -> objectURL
    data: null,
    trash: [],
    pending: new Map(),   // path -> sha | null(delete)
    msgs: [],
    timer: null,
    flushing: null,
    backups: null,
    backupsAt: 0,
    backupMap: new Map(), // name -> commit sha
  };

  /* ---------------- GitHub REST ---------------- */
  const api = () => (cfg && cfg.api) || 'https://api.github.com';
  async function gh(path, opts = {}) {
    const r = await realFetch(api() + path, {
      ...opts,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${cfg.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body && typeof opts.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
    });
    if (!r.ok) {
      let m = '';
      try { m = (await r.json()).message || ''; } catch {}
      const e = new Error(`GitHub ${r.status}${m ? ': ' + m : ''}`);
      e.status = r.status;
      throw e;
    }
    return r;
  }
  const ghJson = async (path, opts) => (await gh(path, opts)).json();
  const R = () => `/repos/${cfg.repo}`;

  /* ---------------- helpers ---------------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  const fail = (status, error) => reply({ ok: false, error }, status);
  const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const validId = (id) => /^[a-z0-9_-]+$/i.test(String(id || ''));
  const base = (p) => String(p || '').split('/').pop();
  const MIME = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', json: 'application/json', js: 'application/javascript' };
  const mimeOf = (p) => MIME[(p.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
  function safeSlug(str) {
    return String(str || 'video').toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'video';
  }
  function b64ToBlob(b64, type) {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type });
  }
  function blobToB64(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
  }
  const textToBlob = (t) => new Blob([t], { type: 'application/javascript' });

  /* ---------------- repo state ---------------- */
  async function readBlob(path) {
    if (S.local.has(path)) return S.local.get(path);
    const t = S.tree.get(path);
    if (!t) throw new Error(`File tidak ada di repo: ${path}`);
    const r = await gh(`${R()}/git/blobs/${t.sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
    const ct = r.headers.get('Content-Type') || '';
    if (ct.includes('json')) {
      const j = await r.json();
      if (j && j.content) return b64ToBlob(j.content.replace(/\n/g, ''), mimeOf(path));
    }
    const buf = await r.arrayBuffer();
    return new Blob([buf], { type: mimeOf(path) });
  }
  const readText = async (path) => (await readBlob(path)).text();
  function parseData(raw) {
    let s = String(raw).trim();
    if (s.startsWith('window.DATA=')) s = s.slice('window.DATA='.length);
    if (s.endsWith(';')) s = s.slice(0, -1);
    return JSON.parse(s);
  }

  async function loadRepo() {
    const ref = await ghJson(`${R()}/git/ref/heads/${cfg.branch}`);
    const commit = await ghJson(`${R()}/git/commits/${ref.object.sha}`);
    const tree = await ghJson(`${R()}/git/trees/${commit.tree.sha}?recursive=1`);
    S.head = ref.object.sha;
    S.tree.clear(); S.remote.clear();
    for (const t of tree.tree) if (t.type === 'blob') { S.tree.set(t.path, { sha: t.sha, size: t.size || 0 }); S.remote.add(t.path); }
    S.data = parseData(await readText(P.data));
    S.trash = S.tree.has(P.trashIdx) ? JSON.parse(await readText(P.trashIdx)) : [];
  }

  async function putFile(path, content) {
    const blob = content instanceof Blob ? content : b64ToBlob(content, mimeOf(path));
    if (blob.size > MAX_FILE) throw new Error(`File terlalu besar (${(blob.size / 1048576).toFixed(0)} MB). GitHub hanya menerima file di bawah 100 MB — kompres dulu.`);
    const b64 = typeof content === 'string' ? content : await blobToB64(blob);
    const r = await ghJson(`${R()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: b64, encoding: 'base64' }) });
    S.pending.set(path, r.sha);
    S.tree.set(path, { sha: r.sha, size: blob.size });
    S.local.set(path, blob);
    if (S.urls.has(path)) { URL.revokeObjectURL(S.urls.get(path)); S.urls.delete(path); }
    return r.sha;
  }
  function delFile(path) {
    if (!S.tree.has(path) && !S.pending.has(path)) return false;
    S.tree.delete(path); S.local.delete(path);
    if (S.remote.has(path)) S.pending.set(path, null); else S.pending.delete(path);
    return true;
  }
  function copyFile(from, to) {
    const t = S.tree.get(from);
    if (!t) return false;
    S.tree.set(to, { ...t });
    S.pending.set(to, t.sha);
    if (S.local.has(from)) S.local.set(to, S.local.get(from));
    return true;
  }
  const moveFile = (from, to) => (copyFile(from, to) ? (delFile(from), true) : false);
  const exists = (path) => S.tree.has(path);

  async function writeData(data) {
    if (Array.isArray(data.cases)) {
      let no = 1;
      for (const c of data.cases) {
        if (!Array.isArray(c.chapters)) c.chapters = [];
        c.count = c.chapters.reduce((s, ch) => s + (Array.isArray(ch.items) ? ch.items.length : 0), 0);
        if (c.type === 'specialty') c.no = String(no++).padStart(2, '0'); else delete c.no;
      }
    }
    S.data = data;
    await putFile(P.data, textToBlob('window.DATA=' + JSON.stringify(data) + ';'));
  }
  async function writeTrash() {
    await putFile(P.trashIdx, new Blob([JSON.stringify(S.trash, null, 2)], { type: 'application/json' }));
  }

  /* ---------------- commit queue: changes are batched into one commit ---------------- */
  function schedule(msg) {
    if (msg) S.msgs.push(msg);
    clearTimeout(S.timer);
    S.timer = setTimeout(() => flush().catch(() => {}), 2500);
    status('pending');
  }
  async function flush() {
    clearTimeout(S.timer);
    while (S.flushing) await S.flushing.catch(() => {});
    if (!S.pending.size) return;
    const entries = [...S.pending];
    const msgs = S.msgs.splice(0);
    S.pending = new Map();
    S.flushing = (async () => {
      status('saving');
      let lastErr;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const ref = await ghJson(`${R()}/git/ref/heads/${cfg.branch}`);
          const parent = await ghJson(`${R()}/git/commits/${ref.object.sha}`);
          const tree = await ghJson(`${R()}/git/trees`, {
            method: 'POST',
            body: JSON.stringify({ base_tree: parent.tree.sha, tree: entries.map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })) }),
          });
          const uniq = [...new Set(msgs)];
          const message = `admin online: ${uniq.slice(0, 4).join(', ') || 'update konten'}${uniq.length > 4 ? ` (+${uniq.length - 4})` : ''}`;
          const commit = await ghJson(`${R()}/git/commits`, { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [ref.object.sha] }) });
          await gh(`${R()}/git/refs/heads/${cfg.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
          S.head = commit.sha;
          for (const [p, sha] of entries) { if (sha) S.remote.add(p); else S.remote.delete(p); }
          S.backupsAt = 0;
          status(S.pending.size ? 'pending' : 'saved');
          return;
        } catch (e) {
          lastErr = e;
          await sleep(900 * (attempt + 1));
        }
      }
      // put the entries back so nothing is lost; next change (or Retry) will try again
      for (const [p, sha] of entries) if (!S.pending.has(p)) S.pending.set(p, sha);
      S.msgs.unshift(...msgs);
      status('error', lastErr && lastErr.message);
      throw lastErr;
    })();
    try { await S.flushing; } finally { S.flushing = null; }
  }

  /* ---------------- status pill ---------------- */
  let pill;
  function status(kind, msg) {
    if (!pill) return;
    pill.dataset.k = kind;
    const t = {
      pending: 'Menunggu dikirim ke GitHub…',
      saving: 'Menyimpan ke GitHub…',
      saved: 'Tersimpan di GitHub · web live update ±1 menit',
      error: `Gagal menyimpan ke GitHub${msg ? ` (${msg})` : ''} · klik untuk coba lagi`,
      idle: `Online · ${cfg ? cfg.repo : ''}`,
    }[kind] || '';
    pill.querySelector('span').textContent = t;
  }
  addEventListener('beforeunload', (e) => {
    if (S.pending.size || S.flushing) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------------- data helpers mirroring server.js ---------------- */
  function listVideos() {
    const files = [...S.tree.keys()].filter((p) => p.startsWith(P.video) && !p.slice(P.video.length).includes('/')).map(base);
    return files.filter((f) => /\.(mp4|webm|mov)$/i.test(f)).sort().map((f) => {
      const b = f.replace(/\.[^.]+$/, '').toLowerCase();
      const poster = files.find((x) => x.toLowerCase() === `${b}.jpg` || x.toLowerCase() === `${b}.webp`);
      return { file: f, v: `video/${f}`, p: poster ? `video/${poster}` : '', size: (S.tree.get(P.video + f) || {}).size || 0 };
    });
  }
  async function listBackups() {
    if (S.backups && Date.now() - S.backupsAt < 30000) return S.backups;
    try {
      const commits = await ghJson(`${R()}/commits?path=${encodeURIComponent(P.data)}&sha=${encodeURIComponent(cfg.branch)}&per_page=25`);
      const size = (S.tree.get(P.data) || {}).size || 0;
      S.backupMap.clear();
      S.backups = commits.slice(1).map((c) => {
        const when = c.commit.committer.date;
        const name = `data-${when.replace(/[:.]/g, '-')}-${c.sha.slice(0, 7)}.js`;
        S.backupMap.set(name, c.sha);
        return { name, size, mtime: when, msg: c.commit.message };
      });
      S.backupsAt = Date.now();
    } catch { S.backups = S.backups || []; }
    return S.backups;
  }

  async function trashPhotosByIds(ids) {
    const idSet = new Set(ids);
    const data = S.data;
    let moved = 0;
    for (const id of idSet) {
      const rec = data.photos[id];
      if (!rec) continue;
      const files = [];
      for (const size of [600, 1200, 2200, 3200]) {
        const fn = `${id}-${size}.webp`;
        if (moveFile(P.media + fn, P.trash + 'media/' + fn)) files.push(fn);
      }
      S.trash.unshift({ trashId: `tr-${Date.now()}-${randHex(3)}`, kind: 'photo', id, photo: rec, files, trashedAt: new Date().toISOString() });
      delete data.photos[id];
      moved++;
    }
    if (Array.isArray(data.hero)) data.hero = data.hero.filter((x) => !(typeof x === 'string' && idSet.has(x)));
    for (const cs of data.cases || []) {
      if (idSet.has(cs.cover)) cs.cover = '';
      if (Array.isArray(cs.home)) cs.home = cs.home.filter((x) => !(typeof x === 'string' && idSet.has(x)));
      for (const ch of cs.chapters || []) if (Array.isArray(ch.items)) ch.items = ch.items.filter((x) => !(typeof x === 'string' && idSet.has(x)));
      if (!cs.cover) {
        const first = (cs.chapters || []).flatMap((ch) => ch.items || []).find((it) => typeof it === 'string');
        if (first) cs.cover = first;
      }
    }
    await writeTrash();
    await writeData(data);
    schedule(`hapus ${moved} foto`);
    return moved;
  }

  async function trashVideoByFile(file) {
    const f = base(file), b = f.replace(/\.[^.]+$/, ''), poster = `${b}.jpg`;
    const hv = moveFile(P.video + f, P.trash + 'video/' + f);
    const hp = moveFile(P.video + poster, P.trash + 'video/' + poster);
    if (hv || hp) {
      S.trash.unshift({ trashId: `tr-${Date.now()}-${randHex(3)}`, kind: 'video', file: f, poster: hp ? poster : '', trashedAt: new Date().toISOString() });
      await writeTrash();
    }
    const vPath = `video/${f}`, pPath = `video/${poster}`, data = S.data;
    if (Array.isArray(data.hero)) data.hero = data.hero.filter((x) => !(x && typeof x === 'object' && x.v === vPath));
    for (const cs of data.cases || []) {
      if (cs.cover === pPath) cs.cover = '';
      if (cs.film && cs.film.v === vPath) delete cs.film;
      if (Array.isArray(cs.home)) cs.home = cs.home.filter((x) => !(x && typeof x === 'object' && x.v === vPath));
      for (const ch of cs.chapters || []) if (Array.isArray(ch.items)) ch.items = ch.items.filter((x) => !(x && typeof x === 'object' && x.v === vPath));
    }
    await writeData(data);
    schedule(`hapus video ${f}`);
  }

  function purgeTrashEntry(e) {
    if (e.kind === 'photo') (e.files || []).forEach((fn) => delFile(P.trash + 'media/' + base(fn)));
    else {
      if (e.file) delFile(P.trash + 'video/' + base(e.file));
      if (e.poster) delFile(P.trash + 'video/' + base(e.poster));
    }
  }

  /* ---------------- the /api router ---------------- */
  async function bodyOf(opts) {
    const b = opts && opts.body;
    if (b == null) return null;
    if (typeof b === 'string') { try { return JSON.parse(b); } catch { return b; } }
    return b;
  }

  async function handle(u, opts = {}) {
    await ready;
    const m = String(opts.method || 'GET').toUpperCase();
    const p = u.pathname;
    const q = u.searchParams;

    if (m === 'GET' && p === '/api/data') {
      return reply({ ok: true, data: clone(S.data), videos: listVideos(), backups: await listBackups(), trash: clone(S.trash) });
    }

    if (m === 'PUT' && p === '/api/data') {
      const payload = await bodyOf(opts);
      if (!payload || typeof payload !== 'object' || !payload.photos || !Array.isArray(payload.cases)) return fail(400, 'Invalid data structure');
      await writeData(payload);
      schedule('update konten');
      return reply({ ok: true, data: clone(S.data), backups: await listBackups() });
    }

    if (m === 'POST' && p === '/api/media/photo') {
      const b = await bodyOf(opts);
      if (!b || !b.w || !b.h || !b.webp600 || !b.webp1200 || !b.webp2200) return fail(400, 'Missing image payload fields');
      let id;
      do { id = randHex(5); } while (S.data.photos[id]);
      await Promise.all([
        putFile(`${P.media}${id}-600.webp`, b.webp600),
        putFile(`${P.media}${id}-1200.webp`, b.webp1200),
        putFile(`${P.media}${id}-2200.webp`, b.webp2200),
      ]);
      const rec = { w: Math.round(+b.w), h: Math.round(+b.h), q: String(b.q || ''), c: String(b.c || '#1a1a1a'), x: String(b.x || ''), cap: String(b.cap || '') };
      S.data.photos[id] = rec;
      await writeData(S.data);
      schedule('upload foto');
      return reply({ ok: true, id, photo: clone(rec) });
    }

    if (m === 'POST' && p === '/api/media/photo-orig') {
      // Full-res originals stay on the local computer only (too big for the repo). The HD WebP is enough for the site.
      const id = q.get('id') || '';
      if (!S.data.photos[id]) return fail(404, 'Photo record not found');
      return reply({ ok: true, id, orig: '', photo: clone(S.data.photos[id]) });
    }

    if (m === 'POST' && p === '/api/media/photo-hd') {
      const b = await bodyOf(opts);
      const id = String((b && b.id) || '');
      if (!validId(id) || !b.webp3200) return fail(400, 'Invalid HD payload');
      if (!S.data.photos[id]) return fail(404, 'Photo record not found');
      await putFile(`${P.media}${id}-3200.webp`, b.webp3200);
      S.data.photos[id].hd = 1;
      await writeData(S.data);
      schedule('foto hero HD');
      return reply({ ok: true, id, photo: clone(S.data.photos[id]) });
    }

    if (m === 'GET' && p === '/api/media/crop-source') {
      const id = q.get('id') || '';
      const rec = S.data.photos[id];
      if (!validId(id) || !rec) return fail(404, 'Photo record not found');
      const cands = [`${P.precrop}${id}-3200.webp`, `${P.precrop}${id}-2200.webp`];
      if (!rec.crop) cands.push(`${P.media}${id}-3200.webp`, `${P.media}${id}-2200.webp`);
      else cands.push(`${P.media}${id}-3200.webp`, `${P.media}${id}-2200.webp`);
      const hit = cands.find(exists);
      if (!hit) return fail(404, 'Source file not found');
      const blob = await readBlob(hit);
      return new Response(blob, { status: 200, headers: { 'Content-Type': mimeOf(hit) } });
    }

    if (m === 'POST' && p === '/api/media/photo-crop') {
      const b = await bodyOf(opts);
      const id = String((b && b.id) || '');
      if (!validId(id) || !b.webp600 || !b.webp1200 || !b.webp2200) return fail(400, 'Invalid crop payload');
      const rec = S.data.photos[id];
      if (!rec) return fail(404, 'Photo record not found');
      if (!rec.pre) {
        for (const size of [600, 1200, 2200, 3200]) {
          const from = `${P.media}${id}-${size}.webp`, to = `${P.precrop}${id}-${size}.webp`;
          if (exists(from) && !exists(to)) copyFile(from, to);
        }
        rec.pre = { w: rec.w, h: rec.h, q: rec.q, c: rec.c };
      }
      const jobs = [
        putFile(`${P.media}${id}-600.webp`, b.webp600),
        putFile(`${P.media}${id}-1200.webp`, b.webp1200),
        putFile(`${P.media}${id}-2200.webp`, b.webp2200),
      ];
      if (b.webp3200) jobs.push(putFile(`${P.media}${id}-3200.webp`, b.webp3200));
      await Promise.all(jobs);
      rec.w = Math.round(+b.w); rec.h = Math.round(+b.h);
      if (b.q) rec.q = String(b.q);
      if (b.c) rec.c = String(b.c);
      rec.crop = b.crop || null;
      rec.v = Date.now();
      await writeData(S.data);
      schedule('crop foto');
      return reply({ ok: true, id, photo: clone(rec) });
    }

    if (m === 'POST' && p === '/api/media/photo-uncrop') {
      const b = await bodyOf(opts);
      const id = String((b && b.id) || '');
      const rec = S.data.photos[id];
      if (!rec || !rec.pre) return fail(400, 'Foto ini belum pernah di-crop');
      let restored = 0;
      for (const size of [600, 1200, 2200, 3200]) {
        const from = `${P.precrop}${id}-${size}.webp`;
        if (exists(from)) { copyFile(from, `${P.media}${id}-${size}.webp`); restored++; }
      }
      if (!restored) return fail(400, 'File asli sebelum crop hanya ada di komputer lokal. Reset crop lewat admin lokal.');
      Object.assign(rec, rec.pre);
      delete rec.pre; delete rec.crop;
      rec.v = Date.now();
      await writeData(S.data);
      schedule('reset crop');
      return reply({ ok: true, id, photo: clone(rec) });
    }

    if (m === 'DELETE' && p.startsWith('/api/media/photo/')) {
      const id = decodeURIComponent(p.slice('/api/media/photo/'.length));
      if (!validId(id)) return fail(400, 'Invalid photo ID');
      await trashPhotosByIds([id]);
      return reply({ ok: true, data: clone(S.data), trash: clone(S.trash), backups: await listBackups() });
    }

    if (m === 'POST' && p === '/api/media/delete-photos') {
      const b = await bodyOf(opts);
      const ids = (Array.isArray(b && b.ids) ? b.ids : []).filter(validId);
      if (!ids.length) return fail(400, 'No valid photo IDs');
      const n = await trashPhotosByIds(ids);
      return reply({ ok: true, deleted: n, data: clone(S.data), trash: clone(S.trash), backups: await listBackups() });
    }

    if (m === 'POST' && p === '/api/media/video') {
      const blob = opts.body;
      if (!(blob instanceof Blob)) return fail(400, 'Video kosong');
      if (blob.size > MAX_FILE) return fail(413, `Video ${(blob.size / 1048576).toFixed(0)} MB terlalu besar. GitHub hanya menerima file di bawah 100 MB — kompres dulu (mis. H.264 1080p).`);
      const name = q.get('name') || 'video.mp4';
      const ext = ((name.match(/\.[^.]+$/) || ['.mp4'])[0].toLowerCase()).replace(/[^.a-z0-9]/g, '') || '.mp4';
      const b0 = safeSlug(name);
      let fin = b0 + ext, i = 2;
      while (exists(P.video + fin)) fin = `${b0}-${i++}${ext}`;
      await putFile(P.video + fin, blob);
      schedule(`upload video ${fin}`);
      return reply({ ok: true, file: fin, v: `video/${fin}`, posterBase: fin.replace(/\.[^.]+$/, '') });
    }

    if (m === 'POST' && p === '/api/media/poster') {
      const blob = opts.body;
      const file = `${safeSlug(q.get('base') || 'poster')}.jpg`;
      await putFile(P.video + file, blob instanceof Blob ? blob : new Blob([blob], { type: 'image/jpeg' }));
      schedule('poster video');
      return reply({ ok: true, p: `video/${file}` });
    }

    if (m === 'DELETE' && p.startsWith('/api/media/video/')) {
      await trashVideoByFile(decodeURIComponent(p.slice('/api/media/video/'.length)));
      return reply({ ok: true, data: clone(S.data), videos: listVideos(), trash: clone(S.trash), backups: await listBackups() });
    }

    if (m === 'POST' && p === '/api/trash/restore') {
      const { trashId } = (await bodyOf(opts)) || {};
      const idx = S.trash.findIndex((t) => t.trashId === trashId);
      if (idx < 0) return fail(404, 'Trash item not found');
      const e = S.trash[idx];
      if (e.kind === 'photo') {
        (e.files || []).forEach((fn) => moveFile(P.trash + 'media/' + base(fn), P.media + base(fn)));
        if (e.id && e.photo) { S.data.photos[e.id] = e.photo; await writeData(S.data); }
      } else {
        if (e.file) moveFile(P.trash + 'video/' + base(e.file), P.video + base(e.file));
        if (e.poster) moveFile(P.trash + 'video/' + base(e.poster), P.video + base(e.poster));
      }
      S.trash.splice(idx, 1);
      await writeTrash();
      schedule('pulihkan dari sampah');
      return reply({ ok: true, data: clone(S.data), videos: listVideos(), trash: clone(S.trash), backups: await listBackups() });
    }

    if (m === 'DELETE' && p === '/api/trash') {
      const n = S.trash.length;
      S.trash.forEach(purgeTrashEntry);
      S.trash = [];
      await writeTrash();
      schedule('kosongkan sampah');
      return reply({ ok: true, deleted: n, trash: [] });
    }

    if (m === 'DELETE' && p.startsWith('/api/trash/')) {
      const trashId = decodeURIComponent(p.slice('/api/trash/'.length));
      const idx = S.trash.findIndex((t) => t.trashId === trashId);
      if (idx < 0) return fail(404, 'Trash item not found');
      purgeTrashEntry(S.trash[idx]);
      S.trash.splice(idx, 1);
      await writeTrash();
      schedule('hapus permanen');
      return reply({ ok: true, trash: clone(S.trash) });
    }

    if (m === 'DELETE' && (p === '/api/backups' || p.startsWith('/api/backups/'))) {
      return fail(400, 'Versi online diambil dari riwayat GitHub dan tidak bisa dihapus dari sini.');
    }

    if (m === 'POST' && p === '/api/backups/restore') {
      const { name } = (await bodyOf(opts)) || {};
      await listBackups();
      const sha = S.backupMap.get(String(name || ''));
      if (!sha) return fail(404, 'Backup not found');
      const r = await gh(`${R()}/contents/${P.data.split('/').map(encodeURIComponent).join('/')}?ref=${sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
      const old = parseData(await r.text());
      await writeData(old);
      schedule(`pulihkan versi ${sha.slice(0, 7)}`);
      return reply({ ok: true, data: clone(S.data), backups: await listBackups() });
    }

    return fail(404, 'API endpoint not found');
  }

  window.fetch = (input, opts = {}) => {
    const url = typeof input === 'string' ? input : input && input.url;
    let u;
    try { u = new URL(url, location.href); } catch { return realFetch(input, opts); }
    if (u.origin === location.origin && u.pathname.startsWith('/api/') && u.pathname !== '/api/login') {
      return handle(u, opts).catch((e) => fail(500, e.message || String(e)));
    }
    return realFetch(input, opts);
  };

  /* ---------------- previews for files not deployed yet (or kept only in the repo) ---------------- */
  async function objectUrl(path) {
    if (S.urls.has(path)) return S.urls.get(path);
    const url = URL.createObjectURL(await readBlob(path));
    S.urls.set(path, url);
    return url;
  }
  document.addEventListener('error', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLSourceElement)) return;
    if (el.dataset.ghTried) return;
    const raw = el.getAttribute('src') || '';
    let u;
    try { u = new URL(raw, location.href); } catch { return; }
    if (u.origin !== location.origin) return;
    const pn = decodeURIComponent(u.pathname);
    if (pn.startsWith('/api/') && pn !== '/api/login') {
      // <img src="/api/..."> (crop tool) is not a fetch: answer it from the in-browser API
      el.dataset.ghTried = '1';
      handle(u, {}).then((r) => (r.ok ? r.blob() : null)).then((bl) => { if (bl) el.src = URL.createObjectURL(bl); }).catch(() => {});
      return;
    }
    let path = null;
    if (pn.startsWith('/media/') || pn.startsWith('/video/')) path = 'site' + pn;
    else if (pn.startsWith('/admin/trash/')) path = P.trash + pn.slice('/admin/trash/'.length);
    if (!path || !S.tree.has(path)) return;
    el.dataset.ghTried = '1';
    objectUrl(path).then((url) => { el.src = url; }).catch(() => {});
  }, true);

  /* ---------------- login ---------------- */
  function mountUi() {
    const css = document.createElement('style');
    css.textContent = `
      .gh-login{position:fixed;inset:0;z-index:5000;background:#0b0b0d;display:grid;place-items:center;font-family:"Inter Tight",system-ui,sans-serif;color:#f4f4f5}
      .gh-login form{width:min(360px,90vw);display:flex;flex-direction:column;gap:12px}
      .gh-login h1{font-size:22px;font-weight:600;margin:0 0 4px;letter-spacing:-.01em}
      .gh-login p{margin:0 0 8px;color:#8b8b93;font-size:13px;line-height:1.5}
      .gh-login input{background:#141417;border:1px solid #2a2a30;border-radius:8px;padding:12px 14px;color:#fff;font:inherit;font-size:15px;outline:none}
      .gh-login input:focus{border-color:#f4f4f5}
      .gh-login button{background:#f4f4f5;color:#0b0b0d;border:0;border-radius:8px;padding:12px;font:inherit;font-weight:600;cursor:pointer}
      .gh-login button[disabled]{opacity:.5;cursor:wait}
      .gh-login .err{color:#f87171;font-size:13px;min-height:1.2em}
      .gh-pill{position:fixed;right:16px;bottom:16px;z-index:1500;display:flex;align-items:center;gap:8px;background:#141417;border:1px solid #2a2a30;border-radius:999px;padding:7px 12px;font:12px "JetBrains Mono",ui-monospace,monospace;color:#a1a1aa;cursor:default;max-width:min(560px,90vw)}
      .gh-pill i{width:7px;height:7px;border-radius:50%;background:#71717a;flex:none}
      .gh-pill[data-k=pending] i{background:#fbbf24}.gh-pill[data-k=saving] i{background:#fbbf24;animation:ghp 1s infinite}
      .gh-pill[data-k=saved] i{background:#4ade80}.gh-pill[data-k=error]{color:#fca5a5;cursor:pointer}.gh-pill[data-k=error] i{background:#f87171}
      @keyframes ghp{50%{opacity:.3}}
      .gh-out{margin-top:8px}`;
    document.head.appendChild(css);

    pill = document.createElement('div');
    pill.className = 'gh-pill'; pill.dataset.k = 'idle'; pill.innerHTML = '<i></i><span></span>';
    pill.onclick = () => { if (pill.dataset.k === 'error') flush().catch(() => {}); };
    document.body.appendChild(pill);

    const foot = document.querySelector('.sidebar-footer');
    if (foot) {
      const out = document.createElement('button');
      out.className = 'btn btn-ghost btn-full gh-out';
      out.textContent = 'Keluar';
      out.onclick = async () => {
        if (S.pending.size) { try { await flush(); } catch { if (!confirm('Ada perubahan yang belum terkirim ke GitHub. Tetap keluar?')) return; } }
        sessionStorage.removeItem(KEY); location.reload();
      };
      foot.appendChild(out);
    }
  }

  function showLogin(msg = '') {
    const box = document.createElement('div');
    box.className = 'gh-login';
    box.innerHTML = `
      <form autocomplete="on">
        <h1>Portfolio Studio</h1>
        <p>Masuk untuk mengelola foto & video. Setiap perubahan langsung tersimpan ke GitHub dan web ter-update otomatis.</p>
        <input type="password" name="password" placeholder="Password admin" autocomplete="current-password" required autofocus>
        <button type="submit">Masuk</button>
        <div class="err">${msg}</div>
      </form>`;
    document.body.appendChild(box);
    const form = box.querySelector('form'), btn = box.querySelector('button'), err = box.querySelector('.err');
    form.onsubmit = async (e) => {
      e.preventDefault();
      btn.disabled = true; err.textContent = '';
      try {
        const r = await realFetch('/api/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: form.password.value }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || 'Login gagal');
        cfg = { token: j.token, repo: j.repo, branch: j.branch || 'main', api: j.api };
        btn.textContent = 'Memuat data dari GitHub…';
        await loadRepo();
        sessionStorage.setItem(KEY, JSON.stringify(cfg));
        box.remove();
        status('idle');
        resolveReady();
      } catch (ex) {
        cfg = null;
        err.textContent = ex.message || String(ex);
        btn.disabled = false; btn.textContent = 'Masuk';
      }
    };
  }

  async function boot() {
    mountUi();
    const saved = sessionStorage.getItem(KEY);
    if (saved) {
      try {
        cfg = JSON.parse(saved);
        await loadRepo();
        status('idle');
        resolveReady();
        return;
      } catch (e) {
        sessionStorage.removeItem(KEY); cfg = null;
        return showLogin(e.status === 401 ? 'Sesi berakhir, silakan masuk lagi.' : '');
      }
    }
    showLogin();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__ghBackend = { flush, state: S };
})();
