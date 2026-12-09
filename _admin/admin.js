/* REYHAN ABELARD — Portfolio Studio Admin Panel */
(() => {
  'use strict';

  const state = {
    data: null,
    videos: [],
    backups: [],
    trash: [],
    view: 'hero', // hero | specialty | experience | case | media | backups
    activeSlug: null,
    caseTab: 'chapters', // chapters | details
    mediaTab: 'photos', // photos | videos
    backupTab: 'trash', // trash | snapshots
    mediaFilter: 'all', // all | unused
    mediaSearch: '',
    mediaSelectMode: false,
    mediaSelected: new Set(),
    dirty: false,
    saving: false,
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function isImg(item) {
    return typeof item === 'string';
  }

  function photoUrl(id, size = 600) {
    const p = state.data && state.data.photos && state.data.photos[id];
    return `/media/${id}-${size}.webp${p && p.v ? `?v=${p.v}` : ''}`;
  }

  function coverUrl(cover) {
    if (!cover) return '';
    if (cover.includes('/') || cover.includes('.')) return '/' + cover.replace(/^\/+/, '');
    return photoUrl(cover, 600);
  }

  function toast(msg, type = 'ok') {
    const stack = $('#toast-stack');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function setProgress(visible, text = '', pct = 0) {
    const bar = $('#progress-bar');
    bar.hidden = !visible;
    if (visible) {
      $('#progress-text').textContent = text;
      $('#progress-fill').style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
  }

  function markDirty(flag = true) {
    state.dirty = flag;
    const el = $('#save-state');
    el.classList.toggle('dirty', flag);
    $('.text', el).textContent = flag ? 'Ada perubahan belum disimpan' : 'Semua tersimpan';
  }

  function updateBadges() {
    if (!state.data) return;
    $('#badge-hero').textContent = (state.data.hero || []).length;
    $('#badge-spec').textContent = (state.data.cases || []).filter((c) => c.type === 'specialty').length;
    $('#badge-exp').textContent = (state.data.cases || []).filter((c) => c.type === 'experience').length;
    $('#badge-media').textContent = Object.keys(state.data.photos || {}).length + state.videos.length;
    $('#badge-backups').textContent = state.trash.length + state.backups.length;
  }

  function photoUsageMap() {
    const map = {};
    const add = (id, label) => {
      if (!id || typeof id !== 'string') return;
      (map[id] = map[id] || []).push(label);
    };
    (state.data.hero || []).forEach((id) => add(id, 'Hero'));
    (state.data.cases || []).forEach((cs) => {
      if (cs.cover && !cs.cover.includes('/')) add(cs.cover, `${cs.title} (Cover)`);
      (cs.chapters || []).forEach((ch) => {
        (ch.items || []).forEach((it) => {
          if (isImg(it)) add(it, `${cs.title} / ${ch.name}`);
        });
      });
    });
    return map;
  }

  /* ---------- API ---------- */
  async function loadAll() {
    const res = await fetch('/api/data', { cache: 'no-store' });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Gagal memuat data');
    state.data = json.data;
    state.videos = json.videos || [];
    state.backups = json.backups || [];
    state.trash = json.trash || [];
    markDirty(false);
    updateBadges();
    render();
  }

  async function saveData(silent = false) {
    if (!state.data || state.saving) return;
    state.saving = true;
    const btn = $('#btn-save');
    btn.disabled = true;
    try {
      const res = await fetch('/api/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.data),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Gagal menyimpan');
      state.data = json.data;
      state.backups = json.backups || state.backups;
      markDirty(false);
      updateBadges();
      if (!silent) toast('Perubahan disimpan ke site/assets/data.js');
      render();
    } catch (err) {
      toast(err.message || 'Gagal menyimpan', 'err');
    } finally {
      state.saving = false;
      btn.disabled = false;
    }
  }

  async function trashPhoto(id) {
    const usage = photoUsageMap();
    const uses = usage[id] || [];
    const warn = uses.length ? `\nFoto ini sedang dipakai di: ${uses.join(', ')}.` : '';
    if (!confirm(`Pindahkan foto ${id} ke Sampah (Backup & Restore)?${warn}`)) return false;
    if (state.dirty) await saveData(true);
    const res = await fetch(`/api/media/photo/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json();
    if (!json.ok) {
      toast(json.error || 'Gagal memindahkan foto', 'err');
      return false;
    }
    state.data = json.data;
    state.trash = json.trash || state.trash;
    state.backups = json.backups || state.backups;
    state.mediaSelected.delete(id);
    markDirty(false);
    updateBadges();
    render();
    toast(`Foto ${id} dipindahkan ke Backup & Restore`);
    return true;
  }

  async function trashPhotosBatch(ids, label = '') {
    if (!ids.length) return false;
    if (!confirm(`Pindahkan ${ids.length} foto${label ? ` (${label})` : ''} ke Sampah (Backup & Restore)?\nAnda masih bisa memulihkannya atau menghapus permanen dari menu Backup & Restore.`)) return false;
    if (state.dirty) await saveData(true);
    const res = await fetch('/api/media/delete-photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast(json.error || 'Gagal memindahkan foto', 'err');
      return false;
    }
    state.data = json.data;
    state.trash = json.trash || state.trash;
    state.backups = json.backups || state.backups;
    state.mediaSelected.clear();
    state.mediaSelectMode = false;
    markDirty(false);
    updateBadges();
    render();
    toast(`${json.deleted} foto dipindahkan ke Backup & Restore`);
    return true;
  }

  async function trashVideo(vPathOrFile) {
    const file = String(vPathOrFile || '').split('/').pop();
    if (!file) return false;
    if (!confirm(`Pindahkan video "${file}" ke Sampah (Backup & Restore)?\nReferensi di Hero & Chapter akan dilepas.`)) return false;
    if (state.dirty) await saveData(true);
    const res = await fetch(`/api/media/video/${encodeURIComponent(file)}`, { method: 'DELETE' });
    const json = await res.json();
    if (!json.ok) {
      toast(json.error || 'Gagal memindahkan video', 'err');
      return false;
    }
    state.data = json.data;
    state.videos = json.videos || [];
    state.trash = json.trash || state.trash;
    state.backups = json.backups || state.backups;
    markDirty(false);
    updateBadges();
    render();
    toast(`Video ${file} dipindahkan ke Backup & Restore`);
    return true;
  }

  /* ---------- Modal helpers ---------- */
  function openModal({ title, bodyHtml, footHtml, onMount }) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-foot').innerHTML = footHtml || '';
    $('#modal-backdrop').hidden = false;
    if (onMount) onMount($('#modal-body'), $('#modal-foot'));
  }

  function closeModal() {
    $('#modal').classList.remove('modal-crop');
    if (window.__cropCleanup) { window.__cropCleanup(); window.__cropCleanup = null; }
    $('#modal-backdrop').hidden = true;
    $('#modal-body').innerHTML = '';
    $('#modal-foot').innerHTML = '';
  }

  $('#modal-close').onclick = closeModal;
  $('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('#modal-backdrop')) closeModal();
  });

  /* ---------- Drag-and-drop reorder helper ---------- */
  function bindGridDrag(container, items, onReorder) {
    let dragIdx = null;
    $$('.media-card[data-idx]', container).forEach((card) => {
      card.draggable = true;
      card.addEventListener('dragstart', (e) => {
        dragIdx = Number(card.dataset.idx);
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        $$('.drag-over', container).forEach((x) => x.classList.remove('drag-over'));
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-over');
        const toIdx = Number(card.dataset.idx);
        if (dragIdx === null || dragIdx === toIdx) return;
        const [moved] = items.splice(dragIdx, 1);
        items.splice(toIdx, 0, moved);
        onReorder();
      });
    });
  }

  /* ---------- Chapter editor drag & drop ----------
     - drag a card: reorder inside a chapter or move it to another chapter
     - drop photo/video files from the computer onto a chapter: upload into it (at the drop position)
     - drag the ⠿ handle: reorder chapters */
  function bindChapterDnD(box, cs) {
    let drag = null; // { kind: 'item', ci, ii } | { kind: 'chapter', ci }
    const MARKS = ['ins-before', 'ins-after', 'drop-target', 'file-over', 'chap-ins-before', 'chap-ins-after'];
    const clearMarks = () => MARKS.forEach((m) => $$('.' + m, box).forEach((x) => x.classList.remove(m)));
    const hasFiles = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
    const commit = () => { markDirty(true); render(); };

    // nearest card to the pointer -> insert before / after it
    function slotIn(grid, e) {
      const cards = $$('.media-card[data-idx]', grid);
      if (!cards.length) return { idx: 0, card: null, after: false };
      let best = null, bd = Infinity;
      cards.forEach((c) => {
        const r = c.getBoundingClientRect();
        const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
        const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
        const d = dx + dy * 3;
        if (d < bd) { bd = d; best = c; }
      });
      const r = best.getBoundingClientRect();
      const after = e.clientX > r.left + r.width / 2;
      return { idx: Number(best.dataset.idx) + (after ? 1 : 0), card: best, after };
    }

    $$('.media-card img', box).forEach((im) => { im.draggable = false; });

    $$('[data-cgrid]', box).forEach((grid) => {
      const ci = Number(grid.dataset.cgrid);
      $$('.media-card[data-idx]', grid).forEach((card) => {
        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
          if (e.target.closest('button, input, label')) { e.preventDefault(); return; }
          drag = { kind: 'item', ci, ii: Number(card.dataset.idx) };
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', `ra-item:${ci},${drag.ii}`);
          const th = $('.media-thumb', card);
          if (th) e.dataTransfer.setDragImage(th, th.offsetWidth / 2, th.offsetHeight / 2);
          requestAnimationFrame(() => card.classList.add('dragging'));
          box.classList.add('is-dragging');
        });
        card.addEventListener('dragend', () => {
          card.classList.remove('dragging'); box.classList.remove('is-dragging');
          clearMarks(); drag = null;
        });
      });
    });

    $$('[data-chandle]', box).forEach((h) => {
      h.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        const ci = Number(h.dataset.chandle);
        drag = { kind: 'chapter', ci };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `ra-chapter:${ci}`);
        const card = h.closest('.chapter-card');
        e.dataTransfer.setDragImage(card, 40, 30);
        requestAnimationFrame(() => card.classList.add('dragging'));
      });
      h.addEventListener('dragend', () => {
        const card = h.closest('.chapter-card'); card && card.classList.remove('dragging');
        clearMarks(); drag = null;
      });
    });

    $$('.chapter-card[data-ci]', box).forEach((chap) => {
      const tci = Number(chap.dataset.ci);
      const grid = $('[data-cgrid]', chap);
      chap.addEventListener('dragover', (e) => {
        const files = hasFiles(e);
        if (!files && !drag) return;
        e.preventDefault();
        clearMarks();
        if (files) {
          e.dataTransfer.dropEffect = 'copy';
          chap.classList.add('file-over');
          const s = slotIn(grid, e);
          if (s.card) s.card.classList.add(s.after ? 'ins-after' : 'ins-before');
          return;
        }
        e.dataTransfer.dropEffect = 'move';
        if (drag.kind === 'chapter') {
          if (drag.ci === tci) return;
          const r = chap.getBoundingClientRect();
          chap.classList.add(e.clientY < r.top + r.height / 2 ? 'chap-ins-before' : 'chap-ins-after');
          return;
        }
        const s = slotIn(grid, e);
        if (s.card) s.card.classList.add(s.after ? 'ins-after' : 'ins-before');
        else grid.classList.add('drop-target');
      });
      chap.addEventListener('dragleave', (e) => {
        if (!chap.contains(e.relatedTarget)) MARKS.forEach((m) => { chap.classList.remove(m); $$('.' + m, chap).forEach((x) => x.classList.remove(m)); });
      });
      chap.addEventListener('drop', async (e) => {
        const files = hasFiles(e);
        if (!files && !drag) return;
        e.preventDefault();
        const s = slotIn(grid, e);
        clearMarks();

        if (files) {
          const ch = cs.chapters[tci];
          const list = [...e.dataTransfer.files];
          const imgs = list.filter((f) => f.type.startsWith('image/'));
          const vids = list.filter((f) => f.type.startsWith('video/'));
          if (!imgs.length && !vids.length) return toast('Hanya file foto atau video yang bisa diupload', 'err');
          let at = Math.min(s.idx, ch.items.length);
          if (imgs.length) {
            await handlePhotoUpload(imgs, `${cs.title} — ${ch.name}`, (id) => {
              ch.items.splice(at++, 0, id);
              if (!cs.cover) cs.cover = id;
            });
          }
          for (let k = 0; k < vids.length; k++) {
            const f = vids[k];
            setProgress(true, `Mengupload video ${f.name} (${k + 1} / ${vids.length})...`, ((k + 0.4) / vids.length) * 100);
            try {
              const item = await window.MediaTools.uploadVideoFile(f, '', null);
              ch.items.splice(at++, 0, item);
              if (!cs.cover && item.p) cs.cover = item.p;
            } catch (err) {
              toast(err.message || `Gagal upload ${f.name}`, 'err');
            }
          }
          if (vids.length) {
            try {
              const dataRes = await fetch('/api/data', { cache: 'no-store' }).then((r) => r.json());
              if (dataRes.ok) state.videos = dataRes.videos || [];
            } catch {}
            await saveData(true);
            setProgress(false);
            toast(`${vids.length} video diupload ke "${ch.name}"`);
          }
          render();
          return;
        }

        if (drag.kind === 'chapter') {
          const from = drag.ci;
          if (from === tci) return;
          const r = chap.getBoundingClientRect();
          let to = tci + (e.clientY < r.top + r.height / 2 ? 0 : 1);
          const [moved] = cs.chapters.splice(from, 1);
          if (from < to) to--;
          cs.chapters.splice(to, 0, moved);
          drag = null;
          return commit();
        }

        const { ci, ii } = drag;
        let to = s.idx;
        if (ci === tci && (to === ii || to === ii + 1)) { drag = null; return; }
        const [moved] = cs.chapters[ci].items.splice(ii, 1);
        if (ci === tci && to > ii) to--;
        cs.chapters[tci].items.splice(Math.min(to, cs.chapters[tci].items.length), 0, moved);
        if (ci !== tci) toast(`Dipindah ke "${cs.chapters[tci].name}"`);
        drag = null;
        commit();
      });
    });
  }

  /* ---------- Photo & Video Upload flows ---------- */
  async function handlePhotoUpload(files, defaultCaption, onEachId, opts = {}) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    let done = 0;
    setProgress(true, `Memproses foto 1 / ${list.length}...`, 5);
    try {
      for (const file of list) {
        setProgress(true, `Memproses ${file.name} (${done + 1} / ${list.length})...`, ((done + 0.3) / list.length) * 100);
        const res = await window.MediaTools.uploadPhotoFile(file, defaultCaption || '', opts);
        state.data.photos[res.id] = res.photo;
        if (onEachId) onEachId(res.id);
        done++;
        setProgress(true, `Selesai ${done} / ${list.length}`, (done / list.length) * 100);
      }
      await saveData(true);
      toast(`${done} foto berhasil diupload${opts.saveOriginal ? ' (resolusi asli HD tersimpan)' : ' & dikonversi ke WebP'}`);
    } catch (err) {
      toast(err.message || 'Gagal upload foto', 'err');
    } finally {
      setProgress(false);
    }
  }

  function openVideoUploadModal(onUploaded) {
    openModal({
      title: 'Upload Video Baru',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full">
            <label>File Video (MP4 / WebM / MOV)</label>
            <input type="file" id="vid-file" class="input" accept="video/*">
          </div>
          <div class="form-group">
            <label>Label Video (opsional, contoh: Live film · 03:26)</label>
            <input type="text" id="vid-label" class="input" placeholder="Otomatis dari nama file + durasi">
          </div>
          <div class="form-group">
            <label>Custom Poster JPG/PNG (opsional — otomatis capture frame jika kosong)</label>
            <input type="file" id="vid-poster" class="input" accept="image/*">
          </div>
        </div>
      `,
      footHtml: `
        <button class="btn btn-ghost" id="m-cancel">Batal</button>
        <button class="btn btn-primary" id="m-upload">Upload Video</button>
      `,
      onMount(body, foot) {
        $('#m-cancel', foot).onclick = closeModal;
        $('#m-upload', foot).onclick = async () => {
          const file = $('#vid-file', body).files[0];
          if (!file) return toast('Pilih file video dulu', 'err');
          const label = $('#vid-label', body).value.trim();
          const poster = $('#vid-poster', body).files[0] || null;
          closeModal();
          setProgress(true, `Mengupload video ${file.name}...`, 35);
          try {
            const item = await window.MediaTools.uploadVideoFile(file, label, poster);
            const dataRes = await fetch('/api/data', { cache: 'no-store' }).then((r) => r.json());
            if (dataRes.ok) state.videos = dataRes.videos || [];
            if (onUploaded) onUploaded(item);
            await saveData(true);
            toast('Video berhasil diupload & poster dibuat otomatis');
          } catch (err) {
            toast(err.message || 'Gagal upload video', 'err');
          } finally {
            setProgress(false);
          }
        };
      },
    });
  }

  /* ---------- Media Picker Modal ---------- */
  function openMediaPicker({ title = 'Pilih Media dari Library', multi = true, allowVideo = false, onSelect }) {
    const selectedPhotos = new Set();
    const selectedVideos = new Map();
    let mode = 'photos';
    let query = '';

    openModal({
      title,
      bodyHtml: `
        <div class="toolbar">
          <div class="toolbar-left">
            ${allowVideo ? `<button class="btn btn-sm btn-primary" data-pm="photos">Foto</button><button class="btn btn-sm btn-ghost" data-pm="videos">Video</button>` : ''}
            <input type="search" id="picker-search" class="input" style="width:240px" placeholder="Cari caption / ID...">
          </div>
          <div class="muted mono" id="picker-count">0 dipilih</div>
        </div>
        <div class="media-grid" id="picker-grid"></div>
      `,
      footHtml: `
        <button class="btn btn-ghost" id="p-cancel">Batal</button>
        <button class="btn btn-primary" id="p-ok">Tambahkan</button>
      `,
      onMount(body, foot) {
        const grid = $('#picker-grid', body);
        const countEl = $('#picker-count', body);

        function updateCount() {
          countEl.textContent = `${selectedPhotos.size + selectedVideos.size} dipilih`;
        }

        function draw() {
          const q = query.toLowerCase();
          if (mode === 'photos') {
            const ids = Object.keys(state.data.photos || {}).reverse().filter((id) => {
              const p = state.data.photos[id];
              return !q || id.includes(q) || (p.cap || '').toLowerCase().includes(q) || (p.x || '').toLowerCase().includes(q);
            });
            grid.innerHTML = ids.map((id) => {
              const p = state.data.photos[id];
              const sel = selectedPhotos.has(id);
              return `
                <div class="media-card ${sel ? 'selected' : ''}" data-pid="${id}" style="cursor:pointer">
                  <div class="media-thumb">
                    <img src="${photoUrl(id, 600)}" loading="lazy" alt="">
                    ${sel ? '<span class="media-pill cover">✓</span>' : ''}
                  </div>
                  <div class="media-body">
                    <div class="media-cap" title="${esc(p.cap)}">${esc(p.cap || id)}</div>
                    <div class="media-sub mono">${id} · ${p.w}×${p.h}</div>
                  </div>
                </div>
              `;
            }).join('') || '<div class="empty">Tidak ada foto cocok</div>';

            $$('[data-pid]', grid).forEach((card) => {
              card.onclick = () => {
                const id = card.dataset.pid;
                if (!multi) {
                  selectedPhotos.clear();
                  selectedVideos.clear();
                  selectedPhotos.add(id);
                } else {
                  if (selectedPhotos.has(id)) selectedPhotos.delete(id);
                  else selectedPhotos.add(id);
                }
                updateCount();
                draw();
              };
            });
          } else {
            const vids = state.videos.filter((v) => !q || v.file.toLowerCase().includes(q));
            grid.innerHTML = vids.map((v) => {
              const sel = selectedVideos.has(v.v);
              return `
                <div class="media-card ${sel ? 'selected' : ''}" data-vid="${esc(v.v)}" style="cursor:pointer">
                  <div class="media-thumb">
                    ${v.p ? `<img src="/${esc(v.p)}" loading="lazy" alt="">` : ''}
                    <span class="media-pill video">VIDEO</span>
                    ${sel ? '<span class="media-pill cover">✓</span>' : ''}
                  </div>
                  <div class="media-body">
                    <div class="media-cap">${esc(v.file)}</div>
                    <div class="media-sub mono">${(v.size / (1024 * 1024)).toFixed(1)} MB</div>
                  </div>
                </div>
              `;
            }).join('') || '<div class="empty">Belum ada video di folder site/video/</div>';

            $$('[data-vid]', grid).forEach((card) => {
              card.onclick = () => {
                const vPath = card.dataset.vid;
                const vObj = state.videos.find((x) => x.v === vPath);
                if (!multi) {
                  selectedPhotos.clear();
                  selectedVideos.clear();
                  selectedVideos.set(vPath, { v: vObj.v, p: vObj.p, r: 1.7778, l: vObj.file.replace(/\.[^.]+$/, '') });
                } else if (selectedVideos.has(vPath)) {
                  selectedVideos.delete(vPath);
                } else {
                  selectedVideos.set(vPath, { v: vObj.v, p: vObj.p, r: 1.7778, l: vObj.file.replace(/\.[^.]+$/, '') });
                }
                updateCount();
                draw();
              };
            });
          }
        }

        $$('[data-pm]', body).forEach((b) => {
          b.onclick = () => {
            mode = b.dataset.pm;
            $$('[data-pm]', body).forEach((x) => {
              x.classList.toggle('btn-primary', x.dataset.pm === mode);
              x.classList.toggle('btn-ghost', x.dataset.pm !== mode);
            });
            draw();
          };
        });

        $('#picker-search', body).oninput = (e) => { query = e.target.value; draw(); };
        $('#p-cancel', foot).onclick = closeModal;
        $('#p-ok', foot).onclick = () => {
          const picked = [...selectedPhotos, ...selectedVideos.values()];
          closeModal();
          if (picked.length && onSelect) onSelect(picked);
        };
        draw();
      },
    });
  }

  /* ---------- Edit Photo / Video Meta Modal ---------- */
  function openEditPhotoModal(id) {
    const p = state.data.photos[id];
    if (!p) return;
    openModal({
      title: `Edit Metadata Foto · ${id}`,
      bodyHtml: `
        <div style="display:grid;grid-template-columns:220px 1fr;gap:16px;align-items:start">
          <img src="${photoUrl(id, 600)}" style="width:100%;border-radius:8px;display:block" alt="">
          <div class="form-grid" style="grid-template-columns:1fr">
            <div class="form-group">
              <label>Caption (tampil di Hero &amp; Lightbox)</label>
              <input type="text" id="ep-cap" class="input" value="${esc(p.cap || '')}">
            </div>
            <div class="form-group">
              <label>EXIF Info</label>
              <input type="text" id="ep-exif" class="input mono" value="${esc(p.x || '')}">
            </div>
            <div class="muted mono" style="font-size:11px">Dimensi: ${p.w} × ${p.h}${p.crop ? ' (sudah di-crop)' : ''} · Dominant: ${p.c}</div>
            <div><button class="btn btn-sm" type="button" data-crop="${esc(id)}">✂ Crop foto</button></div>
          </div>
        </div>
      `,
      footHtml: `
        <button class="btn btn-ghost" id="ep-cancel">Batal</button>
        <button class="btn btn-primary" id="ep-save">Simpan</button>
      `,
      onMount(body, foot) {
        $('#ep-cancel', foot).onclick = closeModal;
        $('#ep-save', foot).onclick = () => {
          p.cap = $('#ep-cap', body).value.trim();
          p.x = $('#ep-exif', body).value.trim();
          markDirty(true);
          closeModal();
          render();
          toast('Metadata foto diperbarui (klik Simpan Perubahan untuk publish)');
        };
      },
    });
  }

  /* ---------- Crop tool ---------- */
  const CROP_RATIOS = [
    ['Bebas', null], ['Asli', 'orig'], ['3:2', 3 / 2], ['2:3', 2 / 3], ['4:3', 4 / 3], ['3:4', 3 / 4],
    ['4:5', 4 / 5], ['1:1', 1], ['16:9', 16 / 9], ['9:16', 9 / 16], ['2.39:1', 2.39],
  ];
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-crop]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    openCropModal(b.dataset.crop);
  }, true);

  function openCropModal(id) {
    const p = state.data.photos[id];
    if (!p) return;
    openModal({
      title: `Crop Foto · ${id}`,
      bodyHtml: `
        <div class="crop-ui">
          <div class="crop-ratios">${CROP_RATIOS.map(([l], i) => `<button class="chip-btn${i === 0 ? ' on' : ''}" data-cr="${i}">${l}</button>`).join('')}</div>
          <div class="crop-stage-wrap">
            <div class="crop-stage"><div class="crop-frame">
              <img class="crop-img" alt="" draggable="false">
              <div class="crop-box" hidden>
                <i class="crop-grid"></i>
                ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => `<span class="crop-h ${d}" data-h="${d}"></span>`).join('')}
              </div>
            </div></div>
            <div class="crop-loading mono">Memuat foto resolusi penuh…</div>
          </div>
          <div class="crop-info mono"><span class="crop-size"></span><span class="crop-warn"></span></div>
        </div>`,
      footHtml: `
        ${p.crop ? '<button class="btn btn-ghost" id="cr-reset" style="margin-right:auto">↺ Kembalikan ke foto asli</button>' : ''}
        <button class="btn btn-ghost" id="cr-full">Pilih semua</button>
        <button class="btn btn-ghost" id="cr-cancel">Batal</button>
        <button class="btn btn-primary" id="cr-save" disabled>Simpan Crop</button>`,
      onMount(body, foot) {
        $('#modal').classList.add('modal-crop');
        const stage = $('.crop-frame', body), img = $('.crop-img', body), box = $('.crop-box', body);
        const sizeEl = $('.crop-size', body), warnEl = $('.crop-warn', body);
        let W = 0, H = 0;                                   // natural size of the source
        let n = p.crop ? { ...p.crop } : { x: 0, y: 0, w: 1, h: 1 }; // normalized crop rect
        let R = null;                                       // locked ratio (px w / px h) or null
        const MIN = 24;

        const dims = () => ({ SW: stage.clientWidth, SH: stage.clientHeight });
        function draw() {
          box.style.left = n.x * 100 + '%'; box.style.top = n.y * 100 + '%';
          box.style.width = n.w * 100 + '%'; box.style.height = n.h * 100 + '%';
          const pw = Math.round(n.w * W), phh = Math.round(n.h * H);
          sizeEl.textContent = `${pw} × ${phh} px · rasio ${(pw / phh).toFixed(3)}`;
          warnEl.textContent = pw < 1600 && phh < 1600 ? '  ·  hasil kecil, bisa kurang tajam di layar besar' : '';
        }
        function fitRatio(r) {
          if (!r) return;
          const { SW, SH } = dims();
          const cx = (n.x + n.w / 2) * SW, cy = (n.y + n.h / 2) * SH;
          let w = Math.min(SW, SH * r), h = w / r;
          let x = Math.min(Math.max(cx - w / 2, 0), SW - w), y = Math.min(Math.max(cy - h / 2, 0), SH - h);
          n = { x: x / SW, y: y / SH, w: w / SW, h: h / SH };
        }

        // pointer interaction in stage pixels
        let act = null;
        function toPx(e) { const r = stage.getBoundingClientRect(); return { x: Math.min(Math.max(e.clientX - r.left, 0), r.width), y: Math.min(Math.max(e.clientY - r.top, 0), r.height) }; }
        function resize(s, dir, pt, anchor) {
          const { SW, SH } = dims();
          let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
          if (dir.includes('w')) x1 = Math.min(pt.x, x2 - MIN);
          if (dir.includes('e')) x2 = Math.max(pt.x, x1 + MIN);
          if (dir.includes('n')) y1 = Math.min(pt.y, y2 - MIN);
          if (dir.includes('s')) y2 = Math.max(pt.y, y1 + MIN);
          x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(SW, x2); y2 = Math.min(SH, y2);
          if (R) {
            let w = x2 - x1, h = y2 - y1;
            const corner = dir.length === 2;
            if (corner) {
              const ax = dir.includes('w') ? s.x + s.w : s.x, ay = dir.includes('n') ? s.y + s.h : s.y;
              if (w / h > R) w = h * R; else h = w / R;
              const maxW = dir.includes('w') ? ax : SW - ax, maxH = dir.includes('n') ? ay : SH - ay;
              w = Math.min(w, maxW, maxH * R); h = w / R;
              x1 = dir.includes('w') ? ax - w : ax; y1 = dir.includes('n') ? ay - h : ay;
            } else if (dir === 'e' || dir === 'w') {
              const cy = s.y + s.h / 2;
              const ax = dir === 'w' ? s.x + s.w : s.x, maxW = dir === 'w' ? ax : SW - ax;
              w = Math.min(w, maxW, 2 * Math.min(cy, SH - cy) * R); h = w / R;
              x1 = dir === 'w' ? ax - w : ax; y1 = cy - h / 2;
            } else {
              const cx = s.x + s.w / 2;
              const ay = dir === 'n' ? s.y + s.h : s.y, maxH = dir === 'n' ? ay : SH - ay;
              h = Math.min(h, maxH, 2 * Math.min(cx, SW - cx) / R); w = h * R;
              y1 = dir === 'n' ? ay - h : ay; x1 = cx - w / 2;
            }
            x2 = x1 + w; y2 = y1 + h;
          }
          n = { x: x1 / SW, y: y1 / SH, w: (x2 - x1) / SW, h: (y2 - y1) / SH };
        }
        function down(e) {
          if (!W || e.button > 0) return;
          e.preventDefault();
          const { SW, SH } = dims(), pt = toPx(e);
          const s = { x: n.x * SW, y: n.y * SH, w: n.w * SW, h: n.h * SH };
          const h = e.target.closest('[data-h]');
          if (h) act = { kind: 'resize', dir: h.dataset.h, s };
          else if (e.target.closest('.crop-box')) act = { kind: 'move', s, p0: pt };
          else act = { kind: 'new', p0: pt };
          stage.setPointerCapture(e.pointerId);
          stage.classList.add('active');
        }
        function move(e) {
          if (!act) return;
          const { SW, SH } = dims(), pt = toPx(e);
          if (act.kind === 'move') {
            const x = Math.min(Math.max(act.s.x + pt.x - act.p0.x, 0), SW - act.s.w);
            const y = Math.min(Math.max(act.s.y + pt.y - act.p0.y, 0), SH - act.s.h);
            n = { x: x / SW, y: y / SH, w: n.w, h: n.h };
          } else if (act.kind === 'resize') {
            resize(act.s, act.dir, pt);
          } else {
            if (Math.abs(pt.x - act.p0.x) < 4 && Math.abs(pt.y - act.p0.y) < 4) return;
            const dir = (pt.y < act.p0.y ? 'n' : 's') + (pt.x < act.p0.x ? 'w' : 'e');
            resize({ x: act.p0.x, y: act.p0.y, w: 0, h: 0 }, dir, pt);
          }
          draw();
        }
        function up() { act = null; stage.classList.remove('active'); }
        stage.addEventListener('pointerdown', down);
        stage.addEventListener('pointermove', move);
        stage.addEventListener('pointerup', up);
        stage.addEventListener('pointercancel', up);
        const onResize = () => draw();
        addEventListener('resize', onResize);
        const onKey = (e) => { if (e.key === 'Enter' && !$('#cr-save', foot).disabled) $('#cr-save', foot).click(); };
        addEventListener('keydown', onKey);
        window.__cropCleanup = () => { removeEventListener('resize', onResize); removeEventListener('keydown', onKey); };

        $$('[data-cr]', body).forEach((b) => {
          b.onclick = () => {
            $$('[data-cr]', body).forEach((x) => x.classList.toggle('on', x === b));
            const v = CROP_RATIOS[Number(b.dataset.cr)][1];
            R = v === 'orig' ? W / H : v;
            fitRatio(R); draw();
          };
        });
        $('#cr-full', foot).onclick = () => { R = null; $$('[data-cr]', body).forEach((x, i) => x.classList.toggle('on', i === 0)); n = { x: 0, y: 0, w: 1, h: 1 }; draw(); };
        $('#cr-cancel', foot).onclick = closeModal;

        img.onload = () => {
          W = img.naturalWidth; H = img.naturalHeight;
          $('.crop-loading', body).remove();
          box.hidden = false; $('#cr-save', foot).disabled = false;
          draw();
        };
        img.onerror = () => { $('.crop-loading', body).textContent = 'Gagal memuat foto sumber.'; };
        img.src = `/api/media/crop-source?id=${encodeURIComponent(id)}&t=${Date.now()}`;

        $('#cr-save', foot).onclick = async () => {
          const full = n.x < 0.001 && n.y < 0.001 && n.w > 0.999 && n.h > 0.999;
          if (full && !p.crop) { closeModal(); return; }
          const rect = { x: +n.x.toFixed(5), y: +n.y.toFixed(5), w: +n.w.toFixed(5), h: +n.h.toFixed(5) };
          closeModal();
          setProgress(true, 'Memotong foto & membuat ulang WebP…', 40);
          try {
            const photo = await window.MediaTools.cropPhotoFile(id, rect, { hd: !!p.hd });
            state.data.photos[id] = photo;
            toast('Foto berhasil di-crop. Semua tempat yang memakai foto ini ikut berubah.');
          } catch (err) {
            toast(err.message || 'Crop gagal', 'err');
          } finally {
            setProgress(false);
            render();
          }
        };
        const rs = $('#cr-reset', foot);
        if (rs) rs.onclick = async () => {
          closeModal();
          setProgress(true, 'Mengembalikan foto asli…', 50);
          try {
            state.data.photos[id] = await window.MediaTools.uncropPhotoFile(id);
            toast('Crop dibatalkan, foto kembali seperti semula');
          } catch (err) {
            toast(err.message || 'Reset gagal', 'err');
          } finally {
            setProgress(false);
            render();
          }
        };
      },
    });
  }

  function openEditVideoItemModal(item) {
    openModal({
      title: 'Edit Item Video',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full">
            <label>Label Video (contoh: Live film · 03:26)</label>
            <input type="text" id="ev-l" class="input" value="${esc(item.l || '')}">
          </div>
          <div class="form-group">
            <label>Aspect Ratio (contoh: 1.7778 untuk 16:9, 2.387 untuk 2.39:1)</label>
            <input type="number" step="0.0001" id="ev-r" class="input mono" value="${esc(item.r || 1.7778)}">
          </div>
          <div class="form-group">
            <label>Path Poster</label>
            <input type="text" id="ev-p" class="input mono" value="${esc(item.p || '')}">
          </div>
          <div class="form-group full">
            <label>Path Video</label>
            <input type="text" id="ev-v" class="input mono" value="${esc(item.v || '')}">
          </div>
        </div>
      `,
      footHtml: `
        <button class="btn btn-ghost" id="ev-cancel">Batal</button>
        <button class="btn btn-primary" id="ev-save">Simpan</button>
      `,
      onMount(body, foot) {
        $('#ev-cancel', foot).onclick = closeModal;
        $('#ev-save', foot).onclick = () => {
          item.l = $('#ev-l', body).value.trim();
          item.r = Number($('#ev-r', body).value) || 1.7778;
          item.p = $('#ev-p', body).value.trim();
          item.v = $('#ev-v', body).value.trim();
          markDirty(true);
          closeModal();
          render();
        };
      },
    });
  }

  /* ---------- New Case Modal ---------- */
  function openNewCaseModal(type) {
    openModal({
      title: type === 'specialty' ? 'Tambah Specialty Baru' : 'Tambah Experience Baru',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label>Judul</label>
            <input type="text" id="nc-title" class="input" placeholder="${type === 'specialty' ? 'Contoh: Street' : 'Contoh: CONCERT 2026'}">
          </div>
          <div class="form-group">
            <label>Slug URL (work.html?p=...)</label>
            <input type="text" id="nc-slug" class="input mono" placeholder="otomatis-dari-judul">
          </div>
          <div class="form-group">
            <label>Kicker</label>
            <input type="text" id="nc-kicker" class="input" placeholder="Subjudul singkat">
          </div>
          <div class="form-group">
            <label>Tagline / Line</label>
            <input type="text" id="nc-line" class="input" placeholder="Satu kalimat deskripsi singkat">
          </div>
          <div class="form-group full">
            <label>Intro</label>
            <textarea id="nc-intro" class="textarea" placeholder="Cerita singkat tentang kategori/proyek ini..."></textarea>
          </div>
        </div>
      `,
      footHtml: `
        <button class="btn btn-ghost" id="nc-cancel">Batal</button>
        <button class="btn btn-primary" id="nc-create">Buat &amp; Kelola</button>
      `,
      onMount(body, foot) {
        const titleEl = $('#nc-title', body);
        const slugEl = $('#nc-slug', body);
        let manualSlug = false;
        slugEl.oninput = () => { manualSlug = true; };
        titleEl.oninput = () => { if (!manualSlug) slugEl.value = slugify(titleEl.value); };

        $('#nc-cancel', foot).onclick = closeModal;
        $('#nc-create', foot).onclick = () => {
          const title = titleEl.value.trim();
          const slug = slugify(slugEl.value || title);
          if (!title || !slug) return toast('Judul dan slug wajib diisi', 'err');
          if (state.data.cases.some((c) => c.slug === slug)) return toast('Slug sudah dipakai case lain', 'err');
          const newCase = {
            slug,
            type,
            title,
            kicker: $('#nc-kicker', body).value.trim() || title,
            line: $('#nc-line', body).value.trim() || '',
            intro: $('#nc-intro', body).value.trim() || '',
            facts: [
              ['Year', String(new Date().getFullYear())],
              ['Work', type === 'specialty' ? `${title} photography` : 'Event documentation'],
              ['Role', 'Photographer'],
              ['Place', 'Yogyakarta'],
            ],
            cover: '',
            chapters: [{ name: title, items: [] }],
            count: 0,
          };
          if (type === 'specialty') newCase.home = [];
          state.data.cases.push(newCase);
          markDirty(true);
          updateBadges();
          closeModal();
          state.activeSlug = slug;
          state.view = 'case';
          state.caseTab = 'chapters';
          render();
          toast(`"${title}" dibuat — silakan tambahkan foto/video`);
        };
      },
    });
  }

  /* =========================================================
     VIEWS
     ========================================================= */

  function renderHero(main) {
    const hero = state.data.hero || (state.data.hero = []);
    main.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Hero Slideshow &amp; Preloader</h1>
          <p>Foto tampil full-screen dengan animasi zoom &amp; resolusi asli HD, dan mendukung Video. Drag kartu untuk mengatur urutan.</p>
        </div>
        <div class="head-actions">
          <label class="btn btn-primary">
            + Upload Foto HD (Asli)
            <input type="file" id="hero-upload" accept="image/*" multiple hidden>
          </label>
          <button class="btn" id="hero-upload-vid">+ Upload Video</button>
          <button class="btn" id="hero-pick">+ Pilih dari Library</button>
        </div>
      </div>

      <div class="media-grid" id="hero-grid">
        ${hero.map((it, idx) => {
          if (isImg(it)) {
            const p = state.data.photos[it] || {};
            return `
              <div class="media-card" data-idx="${idx}">
                <div class="media-thumb">
                  <img src="${photoUrl(it, 600)}" alt="">
                  <span class="media-pill mono">#${String(idx + 1).padStart(2, '0')}</span>
                  ${p.orig ? '<span class="media-pill cover">ORIG HD</span>' : ''}
                </div>
                <div class="media-body">
                  <div class="media-cap" title="${esc(p.cap)}">${esc(p.cap || it)}</div>
                  <div class="media-sub mono">${p.w || ''}×${p.h || ''} ${p.orig ? '· Original' : '· 2200w'}</div>
                  <div class="media-actions">
                    <button class="icon-btn" data-move="${idx},-1" title="Geser kiri">←</button>
                    <button class="icon-btn" data-move="${idx},1" title="Geser kanan">→</button>
                    <button class="icon-btn" data-crop="${it}" title="Crop foto">✂</button>
                    <button class="icon-btn" data-edit="${it}" title="Edit caption/EXIF">✎</button>
                    <button class="icon-btn" data-rm="${idx}" title="Lepas dari Hero (file tetap di Library)">✕</button>
                    <button class="icon-btn danger" data-pdel-photo="${it}" title="Pindah ke Sampah (Backup & Restore)">🗑</button>
                  </div>
                </div>
              </div>
            `;
          }
          return `
            <div class="media-card" data-idx="${idx}">
              <div class="media-thumb">
                ${it.p ? `<img src="/${esc(it.p)}" alt="">` : ''}
                <span class="media-pill mono">#${String(idx + 1).padStart(2, '0')}</span>
                <span class="media-pill video" style="left:auto;right:6px">VIDEO</span>
              </div>
              <div class="media-body">
                <div class="media-cap" title="${esc(it.l)}">${esc(it.l || it.v)}</div>
                <div class="media-sub mono">${esc(it.v)}</div>
                <div class="media-actions">
                  <button class="icon-btn" data-move="${idx},-1" title="Geser kiri">←</button>
                  <button class="icon-btn" data-move="${idx},1" title="Geser kanan">→</button>
                  <button class="icon-btn" data-vedit="${idx}" title="Edit label/ratio video">✎</button>
                  <button class="icon-btn" data-rm="${idx}" title="Lepas dari Hero (file tetap di Library)">✕</button>
                  <button class="icon-btn danger" data-pdel-vid="${esc(it.v)}" title="Pindah ke Sampah (Backup & Restore)">🗑</button>
                </div>
              </div>
            </div>
          `;
        }).join('') || '<div class="empty">Belum ada foto atau video Hero. Upload atau pilih dari Library.</div>'}
      </div>
    `;

    $('#hero-upload', main).onchange = async (e) => {
      await handlePhotoUpload(e.target.files, 'Hero', (id) => hero.push(id), { saveOriginal: true });
      render();
    };
    $('#hero-upload-vid', main).onclick = () => {
      openVideoUploadModal((item) => {
        hero.push(item);
      });
    };
    $('#hero-pick', main).onclick = () => {
      openMediaPicker({
        title: 'Pilih Foto atau Video untuk Hero Slideshow',
        multi: true,
        allowVideo: true,
        onSelect(picked) {
          picked.forEach((it) => {
            if (isImg(it)) {
              if (!hero.includes(it)) hero.push(it);
            } else {
              if (!hero.some((x) => !isImg(x) && x.v === it.v)) hero.push(it);
            }
          });
          markDirty(true);
          updateBadges();
          render();
        },
      });
    };

    const grid = $('#hero-grid', main);
    bindGridDrag(grid, hero, () => { markDirty(true); render(); });
    $$('[data-move]', grid).forEach((b) => {
      b.onclick = () => {
        const [i, d] = b.dataset.move.split(',').map(Number);
        const j = i + d;
        if (j < 0 || j >= hero.length) return;
        [hero[i], hero[j]] = [hero[j], hero[i]];
        markDirty(true);
        render();
      };
    });
    $$('[data-edit]', grid).forEach((b) => { b.onclick = () => openEditPhotoModal(b.dataset.edit); });
    $$('[data-vedit]', grid).forEach((b) => { b.onclick = () => openEditVideoItemModal(hero[Number(b.dataset.vedit)]); });
    $$('[data-rm]', grid).forEach((b) => {
      b.onclick = () => {
        hero.splice(Number(b.dataset.rm), 1);
        markDirty(true);
        updateBadges();
        render();
      };
    });
    $$('[data-pdel-photo]', grid).forEach((b) => { b.onclick = () => trashPhoto(b.dataset.pdelPhoto); });
    $$('[data-pdel-vid]', grid).forEach((b) => { b.onclick = () => trashVideo(b.dataset.pdelVid); });
  }

  function renderCaseList(main, type) {
    const isSpec = type === 'specialty';
    const list = state.data.cases.filter((c) => c.type === type);

    main.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${isSpec ? '(A) Specialty' : '(B) Experience'}</h1>
          <p>${isSpec ? 'Kategori karya di bagian pertama beranda (Events, Stage, Sports, Portrait, Postcards, Film).' : 'Daftar proyek di bagian kedua beranda (PIONIR, PORSENIGAMA, Gamaband, Farmasi Cup, dll).'}</p>
        </div>
        <div class="head-actions">
          <button class="btn btn-primary" id="btn-add-case">+ Tambah ${isSpec ? 'Specialty' : 'Experience'}</button>
        </div>
      </div>

      <div class="case-list">
        ${list.map((c, idx) => {
          const thumb = coverUrl(c.cover);
          const count = (c.chapters || []).reduce((s, ch) => s + (ch.items || []).length, 0);
          return `
            <div class="case-row">
              <div class="case-thumb">${thumb ? `<img src="${esc(thumb)}" alt="">` : 'No cover'}</div>
              <div class="case-info">
                <div class="case-title-line">
                  <span class="mono muted">${String(idx + 1).padStart(2, '0')}</span>
                  <span class="case-title">${esc(c.title)}</span>
                  <span class="badge mono">${count} item · ${(c.chapters || []).length} chapter</span>
                </div>
                <div class="case-meta">${esc(c.kicker || '')}${c.line ? ' — ' + esc(c.line) : ''}</div>
              </div>
              <div class="case-actions">
                <button class="icon-btn" data-mv="${c.slug},-1" title="Naik">↑</button>
                <button class="icon-btn" data-mv="${c.slug},1" title="Turun">↓</button>
                <a class="btn btn-sm btn-ghost" href="/work.html?p=${encodeURIComponent(c.slug)}" target="_blank">Preview ↗</a>
                <button class="btn btn-sm btn-primary" data-open="${esc(c.slug)}">Kelola</button>
              </div>
            </div>
          `;
        }).join('') || '<div class="empty">Belum ada item. Klik tombol Tambah di kanan atas.</div>'}
      </div>
    `;

    $('#btn-add-case', main).onclick = () => openNewCaseModal(type);
    $$('[data-open]', main).forEach((b) => {
      b.onclick = () => {
        state.activeSlug = b.dataset.open;
        state.view = 'case';
        state.caseTab = 'chapters';
        render();
      };
    });
    $$('[data-mv]', main).forEach((b) => {
      b.onclick = () => {
        const [slug, dirStr] = b.dataset.mv.split(',');
        const dir = Number(dirStr);
        const sameIndices = state.data.cases
          .map((c, i) => (c.type === type ? i : -1))
          .filter((i) => i >= 0);
        const pos = sameIndices.findIndex((i) => state.data.cases[i].slug === slug);
        const targetPos = pos + dir;
        if (targetPos < 0 || targetPos >= sameIndices.length) return;
        const a = sameIndices[pos], bIdx = sameIndices[targetPos];
        [state.data.cases[a], state.data.cases[bIdx]] = [state.data.cases[bIdx], state.data.cases[a]];
        markDirty(true);
        render();
      };
    });
  }

  function renderCaseEditor(main) {
    const cs = state.data.cases.find((c) => c.slug === state.activeSlug);
    if (!cs) {
      state.view = 'specialty';
      return render();
    }

    main.innerHTML = `
      <div class="page-head">
        <div>
          <div style="margin-bottom:8px">
            <button class="btn btn-sm btn-ghost" id="back-to-list">← Kembali ke ${cs.type === 'specialty' ? 'Specialty' : 'Experience'}</button>
          </div>
          <h1>${esc(cs.title)}</h1>
          <p class="mono">work.html?p=${esc(cs.slug)} · ${cs.type.toUpperCase()}</p>
        </div>
        <div class="head-actions">
          <a class="btn btn-ghost" href="/work.html?p=${encodeURIComponent(cs.slug)}" target="_blank">Buka Halaman ↗</a>
          <button class="btn btn-danger" id="btn-delete-case">Hapus ${cs.type === 'specialty' ? 'Specialty' : 'Experience'}</button>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.caseTab === 'chapters' ? 'active' : ''}" data-ctab="chapters">Chapters &amp; Media (${(cs.chapters || []).length})</button>
        <button class="tab-btn ${state.caseTab === 'details' ? 'active' : ''}" data-ctab="details">Detail, Cover &amp; Facts</button>
      </div>

      <div id="case-tab-content"></div>
    `;

    $('#back-to-list', main).onclick = () => {
      state.view = cs.type;
      render();
    };
    $('#btn-delete-case', main).onclick = () => {
      if (!confirm(`Yakin ingin menghapus "${cs.title}"? (Foto di Media Library tetap aman)`)) return;
      const prevType = cs.type;
      state.data.cases = state.data.cases.filter((x) => x.slug !== cs.slug);
      markDirty(true);
      updateBadges();
      state.view = prevType;
      render();
      toast(`"${cs.title}" dihapus`);
    };
    $$('[data-ctab]', main).forEach((b) => {
      b.onclick = () => {
        state.caseTab = b.dataset.ctab;
        render();
      };
    });

    const box = $('#case-tab-content', main);
    if (state.caseTab === 'chapters') renderCaseChapters(box, cs);
    else renderCaseDetails(box, cs);
  }

  function renderCaseDetails(box, cs) {
    cs.facts = cs.facts || [];
    const thumb = coverUrl(cs.cover);

    box.innerHTML = `
      <div class="card">
        <div class="form-grid">
          <div class="form-group">
            <label>Judul</label>
            <input type="text" id="cd-title" class="input" value="${esc(cs.title)}">
          </div>
          <div class="form-group">
            <label>Slug URL</label>
            <input type="text" id="cd-slug" class="input mono" value="${esc(cs.slug)}">
          </div>
          <div class="form-group">
            <label>Tipe Bagian</label>
            <select id="cd-type" class="select">
              <option value="specialty" ${cs.type === 'specialty' ? 'selected' : ''}>(A) Specialty</option>
              <option value="experience" ${cs.type === 'experience' ? 'selected' : ''}>(B) Experience</option>
            </select>
          </div>
          <div class="form-group">
            <label>Kicker</label>
            <input type="text" id="cd-kicker" class="input" value="${esc(cs.kicker || '')}">
          </div>
          <div class="form-group full">
            <label>Tagline / Line (tampil di daftar Specialty)</label>
            <input type="text" id="cd-line" class="input" value="${esc(cs.line || '')}">
          </div>
          <div class="form-group full">
            <label>Intro / Deskripsi</label>
            <textarea id="cd-intro" class="textarea">${esc(cs.intro || '')}</textarea>
          </div>
          <div class="form-group full">
            <label>Cover Image</label>
            <div class="cover-picker">
              <div class="cover-preview">${thumb ? `<img src="${esc(thumb)}" alt="">` : 'Kosong'}</div>
              <div style="flex:1;min-width:0">
                <div class="mono muted" style="font-size:12px;margin-bottom:8px">${esc(cs.cover || 'Belum dipilih')}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button class="btn btn-sm" id="cd-pick-cover">Pilih dari Library</button>
                  ${cs.cover ? '<button class="btn btn-sm btn-ghost" id="cd-clear-cover">Hapus Cover</button>' : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="toolbar" style="margin-bottom:12px">
          <div>
            <strong>Facts / Info Bar</strong>
            <div class="muted" style="font-size:12px">Tampil di header halaman katalog (Year, Client, Work, Role, Place, Frames, dll).</div>
          </div>
          <button class="btn btn-sm" id="cd-add-fact">+ Tambah Fact</button>
        </div>
        <div class="facts-list" id="facts-list">
          ${cs.facts.map(([k, v], i) => `
            <div class="fact-row" data-fi="${i}">
              <input type="text" class="input fk" value="${esc(k)}" placeholder="Label (mis: Year)">
              <input type="text" class="input fv" value="${esc(v)}" placeholder="Isi (mis: 2026)">
              <button class="icon-btn danger" data-rmf="${i}" title="Hapus">✕</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card" id="hover-card"></div>
    `;

    $('#cd-title', box).oninput = (e) => { cs.title = e.target.value; markDirty(true); };
    $('#cd-slug', box).onchange = (e) => {
      const next = slugify(e.target.value);
      if (!next) return;
      if (next !== cs.slug && state.data.cases.some((c) => c.slug === next)) {
        toast('Slug sudah dipakai', 'err');
        e.target.value = cs.slug;
        return;
      }
      cs.slug = next;
      state.activeSlug = next;
      markDirty(true);
      render();
    };
    $('#cd-type', box).onchange = (e) => {
      cs.type = e.target.value;
      if (cs.type === 'specialty' && !Array.isArray(cs.home)) cs.home = [];
      markDirty(true);
      updateBadges();
      render();
    };
    $('#cd-kicker', box).oninput = (e) => { cs.kicker = e.target.value; markDirty(true); };
    $('#cd-line', box).oninput = (e) => { cs.line = e.target.value; markDirty(true); };
    $('#cd-intro', box).oninput = (e) => { cs.intro = e.target.value; markDirty(true); };

    $('#cd-pick-cover', box).onclick = () => {
      openMediaPicker({
        title: `Pilih Cover untuk ${cs.title}`,
        multi: false,
        allowVideo: true,
        onSelect(picked) {
          const first = picked[0];
          cs.cover = isImg(first) ? first : (first.p || '');
          markDirty(true);
          render();
        },
      });
    };
    const clearBtn = $('#cd-clear-cover', box);
    if (clearBtn) clearBtn.onclick = () => { cs.cover = ''; markDirty(true); render(); };

    $('#cd-add-fact', box).onclick = () => {
      cs.facts.push(['', '']);
      markDirty(true);
      render();
    };
    $$('.fact-row', box).forEach((row) => {
      const i = Number(row.dataset.fi);
      $('.fk', row).oninput = (e) => { cs.facts[i][0] = e.target.value; markDirty(true); };
      $('.fv', row).oninput = (e) => { cs.facts[i][1] = e.target.value; markDirty(true); };
      $('[data-rmf]', row).onclick = () => { cs.facts.splice(i, 1); markDirty(true); render(); };
    });

    renderHoverPicks($('#hover-card', box), cs);
  }

  /* ---------- Hover preview picks: chosen from the media inside this section ---------- */
  const HOVER_MAX = 8;
  function renderHoverPicks(card, cs) {
    if (!card) return;
    const key = (it) => (isImg(it) ? it : `v:${it.v}`);
    const thumbOf = (it) => (isImg(it) ? photoUrl(it, 600) : (it.p ? '/' + it.p.replace(/^\/+/, '') : ''));
    const capOf = (it) => (isImg(it) ? ((state.data.photos[it] || {}).cap || it) : (it.l || it.v));
    // every photo/video in this section, chapter by chapter (no duplicates)
    const seen = new Set();
    const groups = (cs.chapters || []).map((ch) => ({
      name: ch.name,
      items: (ch.items || []).filter((it) => { const k = key(it); if (seen.has(k)) return false; seen.add(k); return true; }),
    })).filter((g) => g.items.length);
    // keep only picks that still exist in this section
    cs.home = (Array.isArray(cs.home) ? cs.home : []).filter((it) => seen.has(key(it)));
    const picked = new Map(cs.home.map((it, i) => [key(it), i]));
    const autoList = () => {
      const all = groups.flatMap((g) => g.items);
      if (cs.type === 'experience') {
        const im = all.filter(isImg), step = Math.max(1, Math.floor(im.length / 7));
        return [cs.cover, ...im.filter((n, i) => n !== cs.cover && i % step === 0)].filter(Boolean).slice(0, HOVER_MAX);
      }
      return all.slice(0, HOVER_MAX);
    };

    card.innerHTML = `
      <div class="toolbar" style="margin-bottom:12px">
        <div>
          <strong>Foto Hover (Beranda)</strong>
          <div class="muted" style="font-size:12px">Foto yang bergantian muncul saat kursor diarahkan ke baris <b>${esc(cs.title)}</b> di halaman depan. Klik foto di bawah untuk memilih (maks ${HOVER_MAX}), drag untuk mengatur urutan.</div>
        </div>
        <div class="toolbar-left">
          <span class="badge mono">${cs.home.length ? `${cs.home.length} / ${HOVER_MAX} dipilih` : 'Otomatis'}</span>
          <button class="btn btn-sm btn-ghost" id="hv-auto" ${cs.home.length ? '' : 'disabled'}>Kembali ke otomatis</button>
        </div>
      </div>

      <div class="hv-label mono muted">${cs.home.length ? 'Urutan tampil' : 'Saat ini otomatis — yang akan tampil:'}</div>
      <div class="media-grid hv-picked" id="hv-picked">
        ${(cs.home.length ? cs.home : autoList()).map((it, i) => `
          <div class="media-card hv-card ${cs.home.length ? '' : 'is-auto'}" ${cs.home.length ? `data-idx="${i}"` : ''}>
            <div class="media-thumb">
              ${thumbOf(it) ? `<img src="${thumbOf(it)}" alt="" draggable="false">` : ''}
              <span class="media-pill mono">${String(i + 1).padStart(2, '0')}</span>
              ${isImg(it) ? '' : '<span class="media-pill video" style="left:auto;right:6px">VIDEO</span>'}
              ${cs.home.length ? `<button class="hv-x" data-hvrm="${i}" title="Hapus dari hover">✕</button>` : ''}
            </div>
          </div>`).join('') || '<div class="empty">Section ini belum punya foto. Tambahkan foto di tab Chapters &amp; Media.</div>'}
      </div>

      ${groups.length ? `<div class="hv-label mono muted" style="margin-top:18px">Pilih dari foto di section ini</div>` : ''}
      ${groups.map((g) => `
        <div class="hv-group">
          <div class="hv-gname">${esc(g.name)} <span class="mono muted">${g.items.length}</span></div>
          <div class="hv-pool">
            ${g.items.map((it) => {
              const k = key(it), on = picked.has(k);
              return `
              <button class="hv-tile ${on ? 'on' : ''}" data-hvk="${esc(k)}" title="${esc(capOf(it))}">
                ${thumbOf(it) ? `<img src="${thumbOf(it)}" alt="" loading="lazy" draggable="false">` : ''}
                ${isImg(it) ? '' : '<span class="hv-vid">▶</span>'}
                <span class="hv-num mono">${on ? picked.get(k) + 1 : ''}</span>
              </button>`;
            }).join('')}
          </div>
        </div>`).join('')}
    `;

    const commit = () => { markDirty(true); renderHoverPicks(card, cs); };
    const byKey = new Map(groups.flatMap((g) => g.items).map((it) => [key(it), it]));
    $$('[data-hvk]', card).forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.hvk;
        if (picked.has(k)) cs.home.splice(picked.get(k), 1);
        else {
          if (cs.home.length >= HOVER_MAX) return toast(`Maksimal ${HOVER_MAX} foto untuk hover`, 'err');
          cs.home.push(byKey.get(k));
        }
        commit();
      };
    });
    $$('[data-hvrm]', card).forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); cs.home.splice(Number(b.dataset.hvrm), 1); commit(); };
    });
    $('#hv-auto', card).onclick = () => { cs.home = []; commit(); };
    if (cs.home.length > 1) bindGridDrag($('#hv-picked', card), cs.home, commit);
  }

  function renderCaseChapters(box, cs) {
    cs.chapters = cs.chapters || [];

    box.innerHTML = `
      <div class="toolbar">
        <div class="muted">Drag kartu untuk mengurutkan atau memindah ke chapter lain · tarik file foto/video dari komputer ke chapter untuk upload · tarik ⠿ untuk mengurutkan chapter.</div>
        <button class="btn btn-primary" id="btn-add-chap">+ Tambah Chapter</button>
      </div>

      ${cs.chapters.map((ch, ci) => `
        <div class="chapter-card" data-ci="${ci}" data-droplabel="Lepas untuk upload ke ${esc(ch.name)}">
          <div class="chapter-head">
            <div class="chapter-name-wrap">
              <span class="chap-handle" draggable="true" data-chandle="${ci}" title="Drag untuk memindah urutan chapter">⠿</span>
              <span class="mono muted">CH ${String(ci + 1).padStart(2, '0')}</span>
              <input type="text" class="chapter-name-input" data-cname="${ci}" value="${esc(ch.name)}">
              <span class="badge mono">${(ch.items || []).length}</span>
            </div>
            <div class="chapter-tools">
              <label class="btn btn-sm btn-primary">
                + Upload Foto
                <input type="file" data-upphoto="${ci}" accept="image/*" multiple hidden>
              </label>
              <button class="btn btn-sm" data-upvid="${ci}">+ Upload Video</button>
              <button class="btn btn-sm" data-pick="${ci}">+ Dari Library</button>
              <button class="icon-btn" data-cmv="${ci},-1" title="Pindah chapter ke atas">↑</button>
              <button class="icon-btn" data-cmv="${ci},1" title="Pindah chapter ke bawah">↓</button>
              <button class="icon-btn danger" data-cdel="${ci}" title="Hapus chapter">✕</button>
            </div>
          </div>

          <div class="media-grid" data-cgrid="${ci}">
            ${(ch.items || []).map((it, ii) => {
              if (isImg(it)) {
                const p = state.data.photos[it] || {};
                const isCover = cs.cover === it;
                return `
                  <div class="media-card" data-idx="${ii}">
                    <div class="media-thumb">
                      <img src="${photoUrl(it, 600)}" loading="lazy" alt="">
                      <span class="media-pill mono">${String(ii + 1).padStart(2, '0')}</span>
                      ${isCover ? '<span class="media-pill cover">COVER</span>' : ''}
                    </div>
                    <div class="media-body">
                      <div class="media-cap" title="${esc(p.cap)}">${esc(p.cap || it)}</div>
                      <div class="media-sub mono">${esc(p.x || `${p.w || ''}×${p.h || ''}`)}</div>
                      <div class="media-actions">
                        <button class="icon-btn" data-imv="${ci},${ii},-1" title="Kiri">←</button>
                        <button class="icon-btn" data-imv="${ci},${ii},1" title="Kanan">→</button>
                        <button class="icon-btn" data-icov="${esc(it)}" title="Jadikan Cover">★</button>
                        <button class="icon-btn" data-crop="${esc(it)}" title="Crop foto">✂</button>
                        <button class="icon-btn" data-iedit="${esc(it)}" title="Edit Caption/EXIF">✎</button>
                        <button class="icon-btn" data-irm="${ci},${ii}" title="Lepas dari chapter">✕</button>
                        <button class="icon-btn danger" data-ipdel-photo="${esc(it)}" title="Pindah ke Sampah (Backup & Restore)">🗑</button>
                      </div>
                    </div>
                  </div>
                `;
              }
              const isCover = cs.cover && cs.cover === it.p;
              return `
                <div class="media-card" data-idx="${ii}">
                  <div class="media-thumb">
                    ${it.p ? `<img src="/${esc(it.p)}" loading="lazy" alt="">` : ''}
                    <span class="media-pill video">VIDEO</span>
                    ${isCover ? '<span class="media-pill cover">COVER</span>' : ''}
                  </div>
                  <div class="media-body">
                    <div class="media-cap" title="${esc(it.l)}">${esc(it.l || it.v)}</div>
                    <div class="media-sub mono">${esc(it.v)} · r=${it.r}</div>
                    <div class="media-actions">
                      <button class="icon-btn" data-imv="${ci},${ii},-1" title="Kiri">←</button>
                      <button class="icon-btn" data-imv="${ci},${ii},1" title="Kanan">→</button>
                      ${it.p ? `<button class="icon-btn" data-icov="${esc(it.p)}" title="Jadikan Poster sebagai Cover">★</button>` : ''}
                      <button class="icon-btn" data-vedit="${ci},${ii}" title="Edit Video">✎</button>
                      <button class="icon-btn" data-irm="${ci},${ii}" title="Lepas dari chapter">✕</button>
                      <button class="icon-btn danger" data-ipdel-vid="${esc(it.v)}" title="Pindah ke Sampah (Backup & Restore)">🗑</button>
                    </div>
                  </div>
                </div>
              `;
            }).join('') || '<div class="empty">Chapter masih kosong. Upload foto/video atau pilih dari Library.</div>'}
          </div>
        </div>
      `).join('') || '<div class="empty">Belum ada chapter. Klik "+ Tambah Chapter" di atas.</div>'}
    `;

    $('#btn-add-chap', box).onclick = () => {
      cs.chapters.push({ name: `Chapter ${cs.chapters.length + 1}`, items: [] });
      markDirty(true);
      render();
    };

    $$('[data-cname]', box).forEach((inp) => {
      inp.oninput = () => {
        cs.chapters[Number(inp.dataset.cname)].name = inp.value;
        markDirty(true);
      };
    });

    $$('[data-upphoto]', box).forEach((inp) => {
      inp.onchange = async (e) => {
        const ci = Number(inp.dataset.upphoto);
        const ch = cs.chapters[ci];
        await handlePhotoUpload(e.target.files, `${cs.title} — ${ch.name}`, (id) => {
          ch.items.push(id);
          if (!cs.cover) cs.cover = id;
        });
        render();
      };
    });

    $$('[data-upvid]', box).forEach((b) => {
      b.onclick = () => {
        const ci = Number(b.dataset.upvid);
        openVideoUploadModal((item) => {
          cs.chapters[ci].items.push(item);
          if (!cs.cover && item.p) cs.cover = item.p;
        });
      };
    });

    $$('[data-pick]', box).forEach((b) => {
      b.onclick = () => {
        const ci = Number(b.dataset.pick);
        openMediaPicker({
          title: `Tambah Media ke "${cs.chapters[ci].name}"`,
          multi: true,
          allowVideo: true,
          onSelect(picked) {
            picked.forEach((it) => {
              cs.chapters[ci].items.push(it);
              if (!cs.cover) cs.cover = isImg(it) ? it : (it.p || '');
            });
            markDirty(true);
            render();
          },
        });
      };
    });

    $$('[data-cmv]', box).forEach((b) => {
      b.onclick = () => {
        const [ci, d] = b.dataset.cmv.split(',').map(Number);
        const j = ci + d;
        if (j < 0 || j >= cs.chapters.length) return;
        [cs.chapters[ci], cs.chapters[j]] = [cs.chapters[j], cs.chapters[ci]];
        markDirty(true);
        render();
      };
    });

    $$('[data-cdel]', box).forEach((b) => {
      b.onclick = () => {
        const ci = Number(b.dataset.cdel);
        if (!confirm(`Hapus chapter "${cs.chapters[ci].name}"? (File foto di Library tidak ikut terhapus)`)) return;
        cs.chapters.splice(ci, 1);
        markDirty(true);
        render();
      };
    });

    bindChapterDnD(box, cs);

    $$('[data-imv]', box).forEach((b) => {
      b.onclick = () => {
        const [ci, ii, d] = b.dataset.imv.split(',').map(Number);
        const arr = cs.chapters[ci].items;
        const j = ii + d;
        if (j < 0 || j >= arr.length) return;
        [arr[ii], arr[j]] = [arr[j], arr[ii]];
        markDirty(true);
        render();
      };
    });

    $$('[data-icov]', box).forEach((b) => {
      b.onclick = () => {
        cs.cover = b.dataset.icov;
        markDirty(true);
        render();
        toast('Cover diperbarui');
      };
    });

    $$('[data-iedit]', box).forEach((b) => {
      b.onclick = () => openEditPhotoModal(b.dataset.iedit);
    });

    $$('[data-vedit]', box).forEach((b) => {
      b.onclick = () => {
        const [ci, ii] = b.dataset.vedit.split(',').map(Number);
        openEditVideoItemModal(cs.chapters[ci].items[ii]);
      };
    });

    $$('[data-irm]', box).forEach((b) => {
      b.onclick = () => {
        const [ci, ii] = b.dataset.irm.split(',').map(Number);
        cs.chapters[ci].items.splice(ii, 1);
        markDirty(true);
        render();
      };
    });
    $$('[data-ipdel-photo]', box).forEach((b) => { b.onclick = () => trashPhoto(b.dataset.ipdelPhoto); });
    $$('[data-ipdel-vid]', box).forEach((b) => { b.onclick = () => trashVideo(b.dataset.ipdelVid); });
  }

  function renderMediaLibrary(main) {
    const usage = photoUsageMap();
    const allIds = Object.keys(state.data.photos || {}).reverse();
    const q = state.mediaSearch.toLowerCase();

    const filteredIds = allIds.filter((id) => {
      const p = state.data.photos[id];
      const used = (usage[id] || []).length > 0;
      if (state.mediaFilter === 'unused' && used) return false;
      if (q && !id.includes(q) && !(p.cap || '').toLowerCase().includes(q) && !(p.x || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const unusedIds = allIds.filter((id) => !(usage[id] || []).length);

    main.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Media Library</h1>
          <p>Semua foto WebP (600 / 1200 / 2200) dan video yang tersimpan di folder <span class="mono">site/media</span> &amp; <span class="mono">site/video</span>.</p>
        </div>
        <div class="head-actions">
          <label class="btn btn-primary">
            + Upload Foto
            <input type="file" id="lib-up-photo" accept="image/*" multiple hidden>
          </label>
          <button class="btn" id="lib-up-video">+ Upload Video</button>
        </div>
      </div>

      <div class="dropzone" id="lib-drop">
        Tarik &amp; lepas (drag &amp; drop) file foto JPG/PNG/WebP ke sini untuk langsung konversi otomatis ke WebP 3 ukuran + LQIP + EXIF.
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.mediaTab === 'photos' ? 'active' : ''}" data-mtab="photos">Foto (${allIds.length})</button>
        <button class="tab-btn ${state.mediaTab === 'videos' ? 'active' : ''}" data-mtab="videos">Video (${state.videos.length})</button>
      </div>

      ${state.mediaTab === 'photos' ? `
        <div class="toolbar">
          <div class="toolbar-left">
            <button class="btn btn-sm ${state.mediaFilter === 'all' ? 'btn-primary' : 'btn-ghost'}" data-mfil="all">Semua (${allIds.length})</button>
            <button class="btn btn-sm ${state.mediaFilter === 'unused' ? 'btn-primary' : 'btn-ghost'}" data-mfil="unused">Belum dipakai (${unusedIds.length})</button>
            <input type="search" id="lib-search" class="input" style="width:220px" value="${esc(state.mediaSearch)}" placeholder="Cari caption / EXIF / ID...">
          </div>
          <div class="toolbar-left">
            <button class="btn btn-sm ${state.mediaSelectMode ? 'btn-primary' : ''}" id="lib-sel-toggle">${state.mediaSelectMode ? 'Selesai Pilih' : 'Pilih Banyak'}</button>
            ${state.mediaSelectMode && state.mediaSelected.size ? `<button class="btn btn-sm btn-danger" id="lib-del-selected">✕ Pindah ke Sampah (${state.mediaSelected.size})</button>` : ''}
            ${unusedIds.length ? `<button class="btn btn-sm btn-danger" id="lib-del-unused">✕ Bersihkan Unused (${unusedIds.length})</button>` : ''}
          </div>
        </div>
        <div class="media-grid">
          ${filteredIds.map((id) => {
            const p = state.data.photos[id];
            const uses = usage[id] || [];
            const isSel = state.mediaSelected.has(id);
            return `
              <div class="media-card ${isSel ? 'selected' : ''}" ${state.mediaSelectMode ? `data-lsel="${id}" style="cursor:pointer"` : ''}>
                <div class="media-thumb">
                  <img src="${photoUrl(id, 600)}" loading="lazy" alt="">
                  <span class="media-pill mono" title="${esc(uses.join('\n'))}">${uses.length ? `Dipakai ${uses.length}×` : 'Unused'}</span>
                  ${isSel ? '<span class="media-pill cover">✓</span>' : (p.orig ? '<span class="media-pill cover">ORIG HD</span>' : '')}
                </div>
                <div class="media-body">
                  <div class="media-cap" title="${esc(p.cap)}">${esc(p.cap || id)}</div>
                  <div class="media-sub mono">${esc(p.x || `${p.w}×${p.h}`)}</div>
                  ${state.mediaSelectMode ? '' : `
                    <div class="media-actions">
                      <button class="btn btn-sm btn-ghost" data-ledit="${id}" style="flex:1">Edit</button>
                      <button class="icon-btn" data-crop="${id}" title="Crop foto">✂</button>
                      <button class="icon-btn danger" data-ldel="${id}" title="Pindahkan ke Sampah (Backup & Restore)">✕</button>
                    </div>
                  `}
                </div>
              </div>
            `;
          }).join('') || '<div class="empty">Tidak ada foto.</div>'}
        </div>
      ` : `
        <div class="media-grid">
          ${state.videos.map((v) => `
            <div class="media-card">
              <div class="media-thumb">
                ${v.p ? `<img src="/${esc(v.p)}" loading="lazy" alt="">` : ''}
                <span class="media-pill video">VIDEO</span>
              </div>
              <div class="media-body">
                <div class="media-cap">${esc(v.file)}</div>
                <div class="media-sub mono">${(v.size / (1024 * 1024)).toFixed(1)} MB</div>
                <div class="media-actions">
                  <a class="btn btn-sm btn-ghost" href="/${esc(v.v)}" target="_blank" style="flex:1">Putar ↗</a>
                  <button class="icon-btn danger" data-vdel="${esc(v.file)}" title="Pindahkan ke Sampah (Backup & Restore)">✕</button>
                </div>
              </div>
            </div>
          `).join('') || '<div class="empty">Belum ada video.</div>'}
        </div>
      `}
    `;

    $('#lib-up-photo', main).onchange = async (e) => {
      await handlePhotoUpload(e.target.files, '');
      render();
    };
    $('#lib-up-video', main).onclick = () => openVideoUploadModal(() => render());

    const drop = $('#lib-drop', main);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      await handlePhotoUpload(e.dataTransfer.files, '');
      render();
    });

    $$('[data-mtab]', main).forEach((b) => { b.onclick = () => { state.mediaTab = b.dataset.mtab; render(); }; });
    $$('[data-mfil]', main).forEach((b) => { b.onclick = () => { state.mediaFilter = b.dataset.mfil; render(); }; });

    const searchEl = $('#lib-search', main);
    if (searchEl) {
      searchEl.oninput = (e) => {
        state.mediaSearch = e.target.value;
        render();
        const nextInput = $('#lib-search', main);
        if (nextInput) { nextInput.focus(); nextInput.selectionStart = nextInput.selectionEnd = nextInput.value.length; }
      };
    }

    const selToggle = $('#lib-sel-toggle', main);
    if (selToggle) {
      selToggle.onclick = () => {
        state.mediaSelectMode = !state.mediaSelectMode;
        if (!state.mediaSelectMode) state.mediaSelected.clear();
        render();
      };
    }
    const delSelBtn = $('#lib-del-selected', main);
    if (delSelBtn) {
      delSelBtn.onclick = () => trashPhotosBatch([...state.mediaSelected], 'terpilih');
    }
    const delUnusedBtn = $('#lib-del-unused', main);
    if (delUnusedBtn) {
      delUnusedBtn.onclick = () => trashPhotosBatch(unusedIds, 'foto unused / belum dipakai');
    }
    $$('[data-lsel]', main).forEach((card) => {
      card.onclick = () => {
        const id = card.dataset.lsel;
        if (state.mediaSelected.has(id)) state.mediaSelected.delete(id);
        else state.mediaSelected.add(id);
        render();
      };
    });

    $$('[data-ledit]', main).forEach((b) => { b.onclick = () => openEditPhotoModal(b.dataset.ledit); });
    $$('[data-ldel]', main).forEach((b) => { b.onclick = () => trashPhoto(b.dataset.ldel); });
    $$('[data-vdel]', main).forEach((b) => { b.onclick = () => trashVideo(b.dataset.vdel); });
  }

  function renderBackups(main) {
    main.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Backup &amp; Restore</h1>
          <p>Foto/video yang dihapus dari Library masuk ke <strong>Sampah Media</strong> di sini. Anda bisa memulihkannya kembali atau menghapus permanen dari harddisk.</p>
        </div>
        <div class="head-actions">
          ${state.backupTab === 'trash' && state.trash.length ? `<button class="btn btn-danger" id="btn-empty-trash">🗑 Hapus Permanen Semua (${state.trash.length})</button>` : ''}
          ${state.backupTab === 'snapshots' && state.backups.length ? `<button class="btn btn-danger" id="btn-clear-backups">🗑 Hapus Semua Backup (${state.backups.length})</button>` : ''}
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.backupTab === 'trash' ? 'active' : ''}" data-btab="trash">Sampah Media (${state.trash.length})</button>
        <button class="tab-btn ${state.backupTab === 'snapshots' ? 'active' : ''}" data-btab="snapshots">Riwayat Backup data.js (${state.backups.length})</button>
      </div>

      ${state.backupTab === 'trash' ? `
        <div class="media-grid">
          ${state.trash.map((t) => {
            if (t.kind === 'photo') {
              const thumb = (t.files || []).find((f) => f.endsWith('-600.webp')) || (t.files || [])[0];
              return `
                <div class="media-card">
                  <div class="media-thumb">
                    ${thumb ? `<img src="/admin/trash/media/${encodeURIComponent(thumb)}" loading="lazy" alt="">` : ''}
                    <span class="media-pill mono">FOTO</span>
                  </div>
                  <div class="media-body">
                    <div class="media-cap" title="${esc(t.photo?.cap)}">${esc(t.photo?.cap || t.id)}</div>
                    <div class="media-sub mono">${new Date(t.trashedAt).toLocaleString('id-ID')}</div>
                    <div class="media-actions">
                      <button class="btn btn-sm" data-trestore="${esc(t.trashId)}" style="flex:1">Pulihkan</button>
                      <button class="btn btn-sm btn-danger" data-tpurge="${esc(t.trashId)}">Hapus Permanen</button>
                    </div>
                  </div>
                </div>
              `;
            }
            return `
              <div class="media-card">
                <div class="media-thumb">
                  ${t.poster ? `<img src="/admin/trash/video/${encodeURIComponent(t.poster)}" loading="lazy" alt="">` : ''}
                  <span class="media-pill video">VIDEO</span>
                </div>
                <div class="media-body">
                  <div class="media-cap">${esc(t.file)}</div>
                  <div class="media-sub mono">${new Date(t.trashedAt).toLocaleString('id-ID')}</div>
                  <div class="media-actions">
                    <button class="btn btn-sm" data-trestore="${esc(t.trashId)}" style="flex:1">Pulihkan</button>
                    <button class="btn btn-sm btn-danger" data-tpurge="${esc(t.trashId)}">Hapus Permanen</button>
                  </div>
                </div>
              </div>
            `;
          }).join('') || '<div class="empty">Sampah Media kosong. Foto/video yang Anda silang (✕) di Media Library akan muncul di sini.</div>'}
        </div>
      ` : `
        <div class="case-list">
          ${state.backups.map((b) => `
            <div class="case-row" style="grid-template-columns:1fr auto">
              <div class="case-info">
                <div class="case-title mono" style="font-size:14px">${esc(b.name)}</div>
                <div class="case-meta">${new Date(b.mtime).toLocaleString('id-ID')} · ${(b.size / 1024).toFixed(1)} KB</div>
              </div>
              <div class="case-actions">
                <button class="btn btn-sm" data-restore="${esc(b.name)}">Pulihkan Versi Ini</button>
                <button class="icon-btn danger" data-del-bak="${esc(b.name)}" title="Hapus backup ini">🗑</button>
              </div>
            </div>
          `).join('') || '<div class="empty">Belum ada backup. Backup otomatis dibuat saat pertama kali Anda menyimpan perubahan.</div>'}
        </div>
      `}
    `;

    $$('[data-btab]', main).forEach((b) => {
      b.onclick = () => {
        state.backupTab = b.dataset.btab;
        render();
      };
    });

    const emptyTrashBtn = $('#btn-empty-trash', main);
    if (emptyTrashBtn) {
      emptyTrashBtn.onclick = async () => {
        if (!confirm(`HAPUS PERMANEN semua ${state.trash.length} item di Sampah Media dari harddisk?\nTindakan ini tidak bisa dibatalkan.`)) return;
        const res = await fetch('/api/trash', { method: 'DELETE' });
        const json = await res.json();
        if (json.ok) {
          state.trash = [];
          updateBadges();
          render();
          toast(`${json.deleted} item dihapus permanen`);
        } else {
          toast(json.error || 'Gagal mengosongkan sampah', 'err');
        }
      };
    }

    $$('[data-trestore]', main).forEach((b) => {
      b.onclick = async () => {
        const trashId = b.dataset.trestore;
        const res = await fetch('/api/trash/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trashId }),
        });
        const json = await res.json();
        if (json.ok) {
          state.data = json.data;
          state.videos = json.videos || state.videos;
          state.trash = json.trash || [];
          state.backups = json.backups || state.backups;
          updateBadges();
          render();
          toast('Media berhasil dipulihkan ke Library');
        } else {
          toast(json.error || 'Gagal memulihkan media', 'err');
        }
      };
    });

    $$('[data-tpurge]', main).forEach((b) => {
      b.onclick = async () => {
        const trashId = b.dataset.tpurge;
        if (!confirm('HAPUS PERMANEN file ini dari harddisk? Tindakan ini tidak bisa dibatalkan.')) return;
        const res = await fetch(`/api/trash/${encodeURIComponent(trashId)}`, { method: 'DELETE' });
        const json = await res.json();
        if (json.ok) {
          state.trash = json.trash || [];
          updateBadges();
          render();
          toast('File dihapus permanen dari disk');
        } else {
          toast(json.error || 'Gagal menghapus permanen', 'err');
        }
      };
    });

    const clearBtn = $('#btn-clear-backups', main);
    if (clearBtn) {
      clearBtn.onclick = async () => {
        if (!confirm(`Hapus permanen semua ${state.backups.length} file backup di _admin/backups?`)) return;
        const res = await fetch('/api/backups', { method: 'DELETE' });
        const json = await res.json();
        if (json.ok) {
          state.backups = json.backups || [];
          updateBadges();
          render();
          toast(`${json.deleted} backup dihapus`);
        } else {
          toast(json.error || 'Gagal menghapus backup', 'err');
        }
      };
    }

    $$('[data-del-bak]', main).forEach((b) => {
      b.onclick = async () => {
        const name = b.dataset.delBak;
        if (!confirm(`Hapus backup "${name}"?`)) return;
        const res = await fetch(`/api/backups/${encodeURIComponent(name)}`, { method: 'DELETE' });
        const json = await res.json();
        if (json.ok) {
          state.backups = json.backups || [];
          updateBadges();
          render();
          toast('Backup dihapus');
        } else {
          toast(json.error || 'Gagal menghapus backup', 'err');
        }
      };
    });

    $$('[data-restore]', main).forEach((b) => {
      b.onclick = async () => {
        const name = b.dataset.restore;
        if (!confirm(`Pulihkan data.js dari backup "${name}"?`)) return;
        const res = await fetch('/api/backups/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        const json = await res.json();
        if (json.ok) {
          state.data = json.data;
          state.backups = json.backups || [];
          markDirty(false);
          updateBadges();
          render();
          toast('Backup berhasil dipulihkan');
        } else {
          toast(json.error || 'Gagal memulihkan backup', 'err');
        }
      };
    });
  }

  /* ---------- Main render router ---------- */
  function render() {
    if (!state.data) return;
    $$('.nav-btn').forEach((b) => {
      const active =
        b.dataset.view === state.view ||
        (state.view === 'case' &&
          state.data.cases.find((c) => c.slug === state.activeSlug)?.type === b.dataset.view);
      b.classList.toggle('active', active);
    });

    const main = $('#main');
    if (state.view === 'hero') renderHero(main);
    else if (state.view === 'specialty') renderCaseList(main, 'specialty');
    else if (state.view === 'experience') renderCaseList(main, 'experience');
    else if (state.view === 'case') renderCaseEditor(main);
    else if (state.view === 'media') renderMediaLibrary(main);
    else if (state.view === 'backups') renderBackups(main);
  }

  /* ---------- Global events ---------- */
  $$('.nav-btn').forEach((b) => {
    b.onclick = () => {
      state.view = b.dataset.view;
      render();
    };
  });

  $('#btn-save').onclick = () => saveData(false);

  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveData(false);
    }
    if (e.key === 'Escape' && !$('#modal-backdrop').hidden) {
      closeModal();
    }
  });

  addEventListener('beforeunload', (e) => {
    if (state.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  loadAll().catch((err) => {
    $('#main').innerHTML = `<div class="empty">Gagal memuat data: ${esc(err.message)}</div>`;
  });
})();
