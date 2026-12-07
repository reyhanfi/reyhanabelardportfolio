/* Lightweight JPEG EXIF reader for Portfolio Studio */
(() => {
  const MODEL_MAP = {
    'ILCE-7M4': 'Sony α7 IV',
    'ILCE-7M3': 'Sony α7 III',
    'ILCE-7M2': 'Sony α7 II',
    'ILCE-6400': 'Sony α6400',
    'ILCE-6600': 'Sony α6600',
    'ZV-E10': 'Sony ZV-E10',
    'DC-S5': 'Lumix S5',
    'DC-S5M2': 'Lumix S5 II',
  };

  function getString(view, start, length) {
    let out = '';
    for (let i = 0; i < length; i++) {
      const code = view.getUint8(start + i);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out.trim();
  }

  function readRational(view, offset, little) {
    const num = view.getUint32(offset, little);
    const den = view.getUint32(offset + 4, little);
    return den ? num / den : null;
  }

  function readIFD(view, tiffStart, dirStart, little) {
    const out = {};
    if (dirStart + 2 > view.byteLength) return out;
    const entries = view.getUint16(dirStart, little);
    for (let i = 0; i < entries; i++) {
      const entry = dirStart + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const count = view.getUint32(entry + 4, little);
      const valOffset = entry + 8;

      if (type === 2) {
        // ASCII
        const strOff = count > 4 ? tiffStart + view.getUint32(valOffset, little) : valOffset;
        if (strOff + count <= view.byteLength) {
          out[tag] = getString(view, strOff, count);
        }
      } else if (type === 3 && count === 1) {
        // SHORT
        out[tag] = view.getUint16(valOffset, little);
      } else if (type === 4 && count === 1) {
        // LONG
        out[tag] = view.getUint32(valOffset, little);
      } else if (type === 5 && count === 1) {
        // RATIONAL
        const off = tiffStart + view.getUint32(valOffset, little);
        if (off + 8 <= view.byteLength) {
          out[tag] = readRational(view, off, little);
        }
      }
    }
    return out;
  }

  function parseExifTags(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break;
      const marker = view.getUint8(offset + 1);
      if (marker === 0xe1) {
        // APP1
        if (getString(view, offset + 4, 4) !== 'Exif') return null;
        const tiffStart = offset + 10;
        const little = view.getUint16(tiffStart, false) === 0x4949;
        const firstIFD = view.getUint32(tiffStart + 4, little);
        const ifd0 = readIFD(view, tiffStart, tiffStart + firstIFD, little);
        const exifPtr = ifd0[0x8769];
        const exif = exifPtr ? readIFD(view, tiffStart, tiffStart + exifPtr, little) : {};
        return {
          make: ifd0[0x010f] || '',
          model: ifd0[0x0110] || '',
          exposure: exif[0x829a] || null,
          fnumber: exif[0x829d] || null,
          iso: exif[0x8827] || null,
          focal: exif[0x920a] || null,
        };
      }
      if (marker === 0xda || marker === 0xd9) break;
      const size = view.getUint16(offset + 2, false);
      if (size < 2) break;
      offset += 2 + size;
    }
    return null;
  }

  function formatExposure(t) {
    if (!t || t <= 0) return '';
    if (t >= 1) return `${Number(t.toFixed(1))}s`;
    const inv = Math.round(1 / t);
    return `1/${inv}s`;
  }

  function formatExifString(tags) {
    if (!tags) return '';
    const parts = [];
    let cam = (tags.model || '').trim();
    if (MODEL_MAP[cam]) {
      cam = MODEL_MAP[cam];
    } else if (cam && tags.make) {
      const mk = tags.make.trim().split(/\s+/)[0];
      if (!cam.toLowerCase().startsWith(mk.toLowerCase()) && !/^ILCE-/i.test(cam)) {
        cam = `${mk} ${cam}`;
      }
    }
    if (cam) parts.push(cam);
    if (tags.focal) parts.push(`${Math.round(tags.focal)}mm`);
    if (tags.fnumber) {
      const f = Number.isInteger(tags.fnumber) ? tags.fnumber : Number(tags.fnumber.toFixed(1));
      parts.push(`ƒ/${f}`);
    }
    const sh = formatExposure(tags.exposure);
    if (sh) parts.push(sh);
    if (tags.iso) parts.push(`ISO ${tags.iso}`);
    return parts.join(' · ');
  }

  window.parseExifString = function parseExifString(arrayBuffer) {
    try {
      return formatExifString(parseExifTags(arrayBuffer));
    } catch {
      return '';
    }
  };
})();
