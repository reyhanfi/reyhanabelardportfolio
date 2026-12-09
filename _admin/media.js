/* Client-side WebP generator, LQIP, dominant color, and video poster uploader */
(() => {
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${type}`));
      }, type, quality);
    });
  }

  async function renderResizedWebP(bitmap, maxSide, quality) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    return blobToBase64(blob);
  }

  function extractDominantColor(bitmap) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch {
        return await createImageBitmap(file);
      }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  async function uploadPhotoFile(file, caption = '', { saveOriginal = false } = {}) {
    const buf = await file.arrayBuffer();
    const exif = window.parseExifString ? window.parseExifString(buf) : '';
    const bitmap = await decodeImage(file);
    try {
      const w = bitmap.width || bitmap.naturalWidth;
      const h = bitmap.height || bitmap.naturalHeight;
      const [webp2200, webp1200, webp600, q] = await Promise.all([
        renderResizedWebP(bitmap, 2200, 0.82),
        renderResizedWebP(bitmap, 1200, 0.80),
        renderResizedWebP(bitmap, 600, 0.74),
        renderResizedWebP(bitmap, 24, 0.42),
      ]);
      const c = extractDominantColor(bitmap);

      const res = await fetch('/api/media/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ w, h, q, c, x: exif, cap: caption, webp600, webp1200, webp2200 }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Upload photo failed');

      if (saveOriginal) {
        // Hero HD: 3200px WebP for the website (originals stay local in _admin/originals)
        try {
          const webp3200 = await renderResizedWebP(bitmap, 3200, 0.8);
          const hRes = await fetch('/api/media/photo-hd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: json.id, webp3200 }),
          });
          const hJson = await hRes.json();
          if (hJson.ok && hJson.photo) json.photo = hJson.photo;
        } catch (err) { console.warn('Hero HD encode failed', err); }

        const m = /\.[a-z0-9]{2,5}$/i.exec(file.name || '');
        const ext = m ? m[0].toLowerCase() : '.jpg';
        const oRes = await fetch(`/api/media/photo-orig?id=${encodeURIComponent(json.id)}&ext=${encodeURIComponent(ext)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file,
        });
        const oJson = await oRes.json();
        if (oJson.ok && oJson.photo) {
          json.photo = oJson.photo;
        }
      }
      return json;
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close();
    }
  }

  function extractVideoInfoAndPoster(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = url;

      let settled = false;
      const finish = (info) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(info);
      };

      const timeout = setTimeout(() => finish({ r: 1.7778, duration: 0, posterBlob: null }), 8000);

      video.onloadedmetadata = () => {
        const w = video.videoWidth || 1920;
        const h = video.videoHeight || 1080;
        const r = Number((w / h).toFixed(4));
        const duration = video.duration || 0;
        const seekTo = duration > 1.2 ? Math.min(1, duration * 0.2) : 0.1;

        video.onseeked = async () => {
          clearTimeout(timeout);
          try {
            const scale = Math.min(1, 1280 / Math.max(w, h));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(w * scale));
            canvas.height = Math.max(1, Math.round(h * scale));
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            const posterBlob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
            finish({ r, duration, posterBlob });
          } catch {
            finish({ r, duration, posterBlob: null });
          }
        };
        try {
          video.currentTime = seekTo;
        } catch {
          clearTimeout(timeout);
          finish({ r, duration, posterBlob: null });
        }
      };

      video.onerror = () => {
        clearTimeout(timeout);
        finish({ r: 1.7778, duration: 0, posterBlob: null });
      };
    });
  }

  function formatDuration(sec) {
    if (!sec || !Number.isFinite(sec)) return '';
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function uploadVideoFile(file, label = '', customPosterFile = null) {
    const info = await extractVideoInfoAndPoster(file);
    const vRes = await fetch(`/api/media/video?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    const vJson = await vRes.json();
    if (!vJson.ok) throw new Error(vJson.error || 'Upload video failed');

    let posterPath = '';
    let posterBlob = info.posterBlob;
    if (customPosterFile) {
      const bmp = await decodeImage(customPosterFile);
      const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      posterBlob = await canvasToBlob(c, 'image/jpeg', 0.86);
      if (typeof bmp.close === 'function') bmp.close();
    }

    if (posterBlob) {
      const pRes = await fetch(`/api/media/poster?base=${encodeURIComponent(vJson.posterBase)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: posterBlob,
      });
      const pJson = await pRes.json();
      if (pJson.ok) posterPath = pJson.p;
    }

    const baseLabel = label || file.name.replace(/\.[^.]+$/, '');
    const dur = formatDuration(info.duration);
    return {
      v: vJson.v,
      p: posterPath,
      r: info.r,
      l: dur && !label ? `${baseLabel} · ${dur}` : baseLabel,
    };
  }

  /* Crop: rect is normalized (0..1) against the uncropped source served by /api/media/crop-source */
  async function cropPhotoFile(id, rect, { hd = false } = {}) {
    const r = await fetch(`/api/media/crop-source?id=${encodeURIComponent(id)}&t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('Sumber foto untuk crop tidak ditemukan');
    const bitmap = await decodeImage(await r.blob());
    try {
      const W = bitmap.width || bitmap.naturalWidth, H = bitmap.height || bitmap.naturalHeight;
      const sx = Math.max(0, Math.round(rect.x * W)), sy = Math.max(0, Math.round(rect.y * H));
      const sw = Math.max(1, Math.min(W - sx, Math.round(rect.w * W))), sh = Math.max(1, Math.min(H - sy, Math.round(rect.h * H)));
      const canvas = document.createElement('canvas');
      canvas.width = sw; canvas.height = sh;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
      const jobs = [
        renderResizedWebP(canvas, 2200, 0.82),
        renderResizedWebP(canvas, 1200, 0.80),
        renderResizedWebP(canvas, 600, 0.74),
        renderResizedWebP(canvas, 24, 0.42),
      ];
      if (hd) jobs.push(renderResizedWebP(canvas, 3200, 0.8));
      const [webp2200, webp1200, webp600, q, webp3200] = await Promise.all(jobs);
      const c = extractDominantColor(canvas);
      const res = await fetch('/api/media/photo-crop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, w: sw, h: sh, q, c, crop: rect, webp600, webp1200, webp2200, webp3200 }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Crop gagal disimpan');
      return json.photo;
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close();
    }
  }

  async function uncropPhotoFile(id) {
    const res = await fetch('/api/media/photo-uncrop', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Reset crop gagal');
    return json.photo;
  }

  window.MediaTools = { uploadPhotoFile, uploadVideoFile, formatDuration, cropPhotoFile, uncropPhotoFile };
})();
