/* REYHAN ABELARD — portfolio runtime (vanilla, no dependencies) */
(() => {
const D = window.DATA, P = D.photos;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(hover: none)').matches;
const pad2 = n => String(n).padStart(2, '0'), pad3 = n => String(n).padStart(3, '0');
const ratio = n => P[n].w / P[n].h;
const caseBySlug = Object.fromEntries(D.cases.map(c => [c.slug, c]));
const SPEC = D.cases.filter(c => c.type === 'specialty'), EXP = D.cases.filter(c => c.type === 'experience');
const isImg = it => typeof it === 'string';
const caseImgs = c => c.chapters.flatMap(ch => ch.items.filter(isImg));
const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} } };

/* ---------- image factory ---------- */
/* cache-buster for photos re-cropped in the admin */
const vq = n => (P[n] && P[n].v ? `?v=${P[n].v}` : '');
function ph(n, { sizes = '50vw', cls = '', eager = false, ar = true } = {}) {
  const p = P[n], d = el('div', 'ph ' + cls);
  d.style.backgroundImage = `url(data:image/webp;base64,${p.q})`;
  d.style.backgroundColor = p.c;
  if (ar) d.style.aspectRatio = `${p.w} / ${p.h}`;
  d.dataset.n = n;
  const i = new Image();
  i.alt = p.cap || 'Reyhan Abelard';
  i.decoding = 'async'; i.draggable = false; if (!eager) i.loading = 'lazy';
  i.sizes = sizes;
  i.srcset = `media/${n}-600.webp${vq(n)} 600w, media/${n}-1200.webp${vq(n)} 1200w, media/${n}-2200.webp${vq(n)} 2200w`;
  i.src = `media/${n}-1200.webp${vq(n)}`;
  const ok = () => { i.classList.add('ok'); d.classList.add('ok'); };
  if (i.complete && i.naturalWidth) ok(); else i.addEventListener('load', ok, { once: true });
  d.appendChild(i);
  return d;
}
const src = (n, s = 1200) => `media/${n}-${s}.webp${vq(n)}`;
/* poster tile for video items (same look as .ph) */
/* hero-grade image: 1200 / 2200 / 3200 (HD) WebP, sized to how 'cover' actually crops it */
function heroImg(n, high) {
  const p = P[n], i = new Image(), r = p.w / p.h;
  i.alt = p.cap || 'Reyhan Abelard'; i.decoding = 'async'; i.draggable = false;
  if (high) i.fetchPriority = 'high';
  i.sizes = `max(100vw, ${Math.round(r * 100)}vh)`;
  i.srcset = `media/${n}-1200.webp${vq(n)} 1200w, media/${n}-2200.webp${vq(n)} 2200w` + (p.hd ? `, media/${n}-3200.webp${vq(n)} 3200w` : '');
  i.src = `media/${n}-2200.webp${vq(n)}`;
  return i;
}
function imgReady(i) {
  return new Promise(res => {
    const fin = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(res);
    if (i.complete && i.naturalWidth) fin(); else { i.addEventListener('load', fin, { once: true }); i.addEventListener('error', res, { once: true }); }
  });
}
function vph(poster, cls = '') { const d = el('div', 'ph ok ' + cls); const i = new Image(); i.src = poster; i.alt = ''; i.draggable = false; i.className = 'ok'; d.appendChild(i); return d; }
const thumb = (it, o) => isImg(it) ? ph(it, o) : vph(it.p);

/* ---------- smooth scroll (frame-rate independent, unified with frame loop) ---------- */
const frame = [];
let lastY = -1, lastW = 0, lastNow = performance.now();
const S = {
  y: scrollY, t: scrollY, on: false, locked: false, subs: [],
  max() { return Math.max(0, document.documentElement.scrollHeight - innerHeight); },
  to(y, inst) {
    this.t = clamp(y, 0, this.max());
    if (inst || RM) { this.y = this.t; this.on = false; scrollTo(0, this.t); forceFrame(); }
    else { this.on = true; }
  }
};
if (!TOUCH && !RM) {
  addEventListener('wheel', e => {
    if (S.locked || e.ctrlKey) return;
    let t = e.target; // allow genuinely scrollable native containers
    while (t && t !== document.body) {
      if (t.dataset && t.dataset.native != null) {
        const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
        const canX = t.scrollWidth > t.clientWidth + 2;
        const canY = t.scrollHeight > t.clientHeight + 2;
        if ((horiz && canX) || (!horiz && canY)) return;
      }
      t = t.parentNode;
    }
    e.preventDefault();
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const dy = e.deltaMode === 1 ? raw * 38 : e.deltaMode === 2 ? raw * innerHeight * 0.85 : raw;
    if (!S.on) S.y = S.t = scrollY;
    S.t = clamp(S.t + dy, 0, S.max());
    S.on = true;
  }, { passive: false });
  addEventListener('scroll', () => {
    if (!S.on && Math.abs(scrollY - S.y) > 2) { S.y = S.t = scrollY; }
  }, { passive: true });
}
addEventListener('resize', () => { S.t = S.y = clamp(scrollY, 0, S.max()); forceFrame(); });

/* nav hides on scroll down, returns on scroll up */
let navY = 0;
function updateNav(y) {
  const nav = document.querySelector('.nav'); if (!nav) return;
  const hide = y > navY + 2 && y > 160;
  const show = y < navY - 2 || y <= 160;
  if (hide || show) { nav.classList.toggle('hide', hide); document.body.classList.toggle('nav-hidden', hide); }
  navY = y;
}

/* unified frame loop: smooth scroll + scroll-linked effects in 1 synced pass */
(function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  if (S.on) {
    const k = 1 - Math.exp(-11.5 * dt);
    S.y += (S.t - S.y) * k;
    if (Math.abs(S.t - S.y) < 0.35) { S.y = S.t; S.on = false; }
    scrollTo(0, Math.round(S.y));
  }
  const y = S.on ? S.y : scrollY, vh = innerHeight;
  if (Math.abs(y - lastY) > 0.05 || innerWidth !== lastW) {
    updateNav(y);
    frame.forEach(f => f(y, vh));
    lastY = y; lastW = innerWidth;
  }
  requestAnimationFrame(loop);
})(lastNow);
const forceFrame = () => { lastY = -1; };

/* ---------- reveal observer ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
const reveal = root => $$('.fade,.clip,.line-mask,[data-reveal]', root).forEach(x => io.observe(x));

/* ---------- chrome: grain, cursor, curtain, clock ---------- */
document.body.insertAdjacentHTML('beforeend', `<div class="grain"></div><div class="vignette"></div><div class="cursor"><div class="dot"></div><div class="lbl"></div></div><div class="curtain"><span class="mono">Reyhan Abelard — Photo &amp; Film</span></div>`);
const cur = $('.cursor'), lbl = $('.cursor .lbl');
let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
(function cl() { cx = lerp(cx, mx, .22); cy = lerp(cy, my, .22); cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(cl); })();
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-cursor]');
  if (t) { lbl.textContent = t.dataset.cursor; cur.classList.add('is-label'); } else cur.classList.remove('is-label');
});
document.addEventListener('mouseleave', () => cur.classList.add('is-hidden'));
document.addEventListener('mouseenter', () => cur.classList.remove('is-hidden'));

const curtain = $('.curtain');
function curtainUp() { requestAnimationFrame(() => curtain.classList.add('up')); }
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return;
  const h = a.getAttribute('href');
  if (a.target === '_blank' || h.startsWith('#') || h.startsWith('http') || h.startsWith('mailto') || e.metaKey || e.ctrlKey) {
    if (h.startsWith('#') && h.length > 1) { const t = $(h); if (t) { e.preventDefault(); S.to(t.getBoundingClientRect().top + scrollY); } }
    return;
  }
  e.preventDefault();
  curtain.classList.remove('up'); curtain.classList.add('down');
  setTimeout(() => location.href = h, RM ? 0 : 650);
});
addEventListener('pageshow', e => { if (e.persisted) { curtain.classList.remove('down'); curtainUp(); } });

function clock() {
  const t = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  $$('[data-clock]').forEach(c => c.textContent = t);
}
setInterval(clock, 1000); clock();

/* ---------- hover floater (preview following cursor) ---------- */
let floaterGen = 0;
function floater(listEl, getIds) {
  if (TOUCH) return;
  const f = el('div', 'floater', '<div class="box"></div>'); document.body.appendChild(f);
  const box = $('.box', f); let timer, fx = 0, fy = 0, cur = null;
  (function mv() { fx = lerp(fx, mx, .12); fy = lerp(fy, my, .12); f.style.left = fx + 'px'; f.style.top = fy + 'px'; requestAnimationFrame(mv); })();
  // one persistent set of images per row: built once, kept decoded, reused on every hover
  const sets = new Map();
  const build = a => {
    if (sets.has(a)) return sets.get(a);
    const g = el('div', 'fset');
    const nodes = getIds(a).filter(Boolean).map(n => { const d = thumb(n, { sizes: '380px', eager: true, ar: false }); g.appendChild(d); return d; });
    nodes.forEach(d => { const i = $('img', d); if (i && i.decode) i.decode().catch(() => {}); });
    box.appendChild(g); const s = { g, nodes }; sets.set(a, s); return s;
  };
  const rows = $$('a', listEl);
  // warm every row before the cursor gets there: when the list comes near the viewport (or on first hover of the list)
  let warmed = false;
  const warm = () => {
    if (warmed) return; warmed = true;
    const idle = window.requestIdleCallback || (cb => setTimeout(cb, 60));
    let i = 0; (function next() { if (i < rows.length) { build(rows[i++]); idle(next); } })();
  };
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { warm(); o.disconnect(); } }, { rootMargin: '900px 0px' }).observe(listEl);
  listEl.addEventListener('mouseenter', warm);
  rows.forEach(a => {
    a.addEventListener('mouseenter', () => {
      const s = build(a); clearInterval(timer);
      if (!s.nodes.length) return;
      if (cur && cur !== s) cur.g.classList.remove('cur');
      cur = s; s.g.classList.add('cur');
      // each new photo fades in on top of the previous one (no dip to black), then the old one is put away
      let z = 1, k = 0; const g = ++floaterGen;
      s.nodes.forEach((d, j) => { d.classList.toggle('on', j === 0); d.style.zIndex = j === 0 ? z : 0; });
      if (s.nodes.length > 1) timer = setInterval(() => {
        const prev = s.nodes[k]; k = (k + 1) % s.nodes.length; const next = s.nodes[k];
        next.style.zIndex = ++z; next.classList.add('on');
        setTimeout(() => { if (g === floaterGen && prev !== s.nodes[k]) prev.classList.remove('on'); }, 700);
      }, 1100);
      f.classList.add('on');
    });
    a.addEventListener('mouseleave', () => { clearInterval(timer); f.classList.remove('on'); });
  });
}

/* ---------- viewer (lightbox) ---------- */
const V = (() => {
  const v = el('div', 'viewer', `
    <div class="top"><span class="mono count"></span><span class="mono mute ttl"></span><button class="close" data-cursor="Close">Close <span>✕</span></button></div>
    <div class="stage"><div class="imgbox"><div class="lq"></div><img alt=""></div></div>
    <button class="nav-l" data-cursor="Prev" aria-label="Previous"></button><button class="nav-r" data-cursor="Next" aria-label="Next"></button>
    <div class="info"><span class="mono cap"></span><span class="mono mute ex"></span></div>
    <div class="film" data-native></div>`);
  document.body.appendChild(v);
  const img = $('.stage img', v), lq = $('.lq', v), film = $('.film', v), box = $('.imgbox', v);
  let list = [], i = 0, title = '';
  function thumbs() {
    film.innerHTML = '';
    list.forEach((n, k) => { const b = el('button'); b.innerHTML = `<img src="${src(n, 600)}" alt="" loading="lazy">`; b.onclick = () => show(k); film.appendChild(b); });
  }
  function show(k, flipFrom) {
    i = (k + list.length) % list.length; const n = list[i], p = P[n];
    $('.count', v).textContent = `${pad3(i + 1)} / ${pad3(list.length)}`;
    $('.ttl', v).textContent = title;
    $('.cap', v).textContent = p.cap || 'Reyhan Abelard';
    $('.ex', v).textContent = p.x || '';
    lq.style.backgroundImage = `url(data:image/webp;base64,${p.q})`; lq.classList.remove('hide');
    img.classList.remove('vimg-enter'); void img.offsetWidth;
    img.onload = () => lq.classList.add('hide');
    img.src = src(n, 2200); fit(n);
    if (!flipFrom) img.classList.add('vimg-enter');
    $$('button', film).forEach((b, j) => b.classList.toggle('on', j === i));
    const b = film.children[i]; if (b) film.scrollTo({ left: b.offsetLeft - film.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' });
    // preload neighbours
    [1, -1].forEach(d => { const x = new Image(); x.src = src(list[(i + d + list.length) % list.length], 2200); });
  }
  function fit(n) {
    const ar = ratio(n), maxW = innerWidth - 48 - (innerWidth > 760 ? 120 : 0), maxH = innerHeight - 192;
    let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
    img.style.width = w + 'px'; img.style.height = h + 'px'; return { w, h };
  }
  addEventListener('resize', () => { if (v.classList.contains('open')) fit(list[i]); });
  function open(ids, k, from, t) {
    list = ids; title = t || ''; thumbs(); v.classList.add('open'); S.locked = true; document.documentElement.style.overflow = 'hidden';
    show(k, !!from);
    if (from && !RM) {
      const r = from.getBoundingClientRect(), n = list[k], ar = ratio(n);
      const { w, h } = fit(n);
      const tx = (innerWidth - w) / 2, ty = 64 + (innerHeight - 192 - h) / 2;
      const c = el('img', 'flip'); c.src = (from.querySelector('img') || {}).currentSrc || src(n, 600);
      Object.assign(c.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      document.body.appendChild(c); box.style.opacity = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(c.style, { left: tx + 'px', top: ty + 'px', width: w + 'px', height: h + 'px' })));
      setTimeout(() => { box.style.opacity = 1; c.style.opacity = 0; setTimeout(() => c.remove(), 300); }, 780);
    }
  }
  function close() { v.classList.remove('open'); S.locked = false; document.documentElement.style.overflow = ''; S.t = S.y = scrollY; }
  $('.close', v).onclick = close; $('.nav-l', v).onclick = () => show(i - 1); $('.nav-r', v).onclick = () => show(i + 1);
  addEventListener('keydown', e => { if (!v.classList.contains('open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
  let tx0 = 0; v.addEventListener('touchstart', e => tx0 = e.touches[0].clientX, { passive: true });
  v.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - tx0; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); });
  return { open };
})();

/* ---------- memory keeper ----------
   Long catalogs: photos far outside the screen give their pixels back to the browser and are
   re-attached (same file, same quality, from cache) well before they scroll into view again. */
const keeper = new IntersectionObserver(es => es.forEach(e => {
  const d = e.target, i = d.querySelector('img'); if (!i) return;
  if (e.isIntersecting) {
    if (i.dataset.ss == null) return;
    const ok = () => { i.classList.add('ok'); d.classList.add('ok'); };
    i.addEventListener('load', ok, { once: true });
    i.sizes = i.dataset.sz; if (i.dataset.ss) i.srcset = i.dataset.ss; i.src = i.dataset.s;
    delete i.dataset.ss; delete i.dataset.s; delete i.dataset.sz;
    if (i.complete && i.naturalWidth) ok();
  } else if (i.dataset.ss == null && i.getAttribute('src') && i.complete) {
    i.dataset.ss = i.getAttribute('srcset') || ''; i.dataset.s = i.getAttribute('src'); i.dataset.sz = i.sizes;
    i.removeAttribute('srcset'); i.removeAttribute('src');
    i.classList.remove('ok'); d.classList.remove('ok');
  }
}), { rootMargin: '250% 250% 250% 250%' });
const keep = (nodes) => { if (nodes.length > 24) nodes.forEach(n => keeper.observe(n)); };

/* ---------- film modal ---------- */
function filmModal(o) {
  o = o || { src: D.film.src, poster: D.film.poster, title: `${D.film.title} — ${D.film.sub}` };
  let m = $('.filmbox');
  if (!m) {
    m = el('div', 'filmbox', `<span class="t mono"></span><button class="x mono" data-cursor="Close">Close ✕</button><video controls playsinline preload="none"></video>`);
    document.body.appendChild(m);
    $('.x', m).onclick = () => { $('video', m).pause(); m.classList.remove('open'); S.locked = false; document.documentElement.style.overflow = ''; };
    addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) $('.x', m).click(); });
  }
  $('.t', m).textContent = o.title; const vd = $('video', m);
  if (vd.getAttribute('src') !== o.src) { vd.poster = o.poster; vd.src = o.src; }
  m.classList.add('open'); S.locked = true; document.documentElement.style.overflow = 'hidden';
  vd.currentTime = 0; vd.play().catch(() => {});
}
const vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }), { threshold: .2 });

/* ---------- split words ---------- */
function splitWords(node) {
  const walk = n => {
    [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) f.appendChild(document.createTextNode(w)); else { const s = el('span', 'w'); s.textContent = w; f.appendChild(s); } });
        n.replaceChild(f, c);
      } else if (c.nodeType === 1) walk(c);
    });
  };
  walk(node); return $$('.w', node);
}

/* ---------- horizontal pinned track ---------- */
function hpin(section, track, prog, onP, onMeasure) {
  let dist = 0, secTop = 0;
  const measure = () => {
    if (innerWidth <= 760 && section.classList.contains('strip')) { section.style.height = ''; dist = 0; secTop = section.offsetTop; onMeasure && onMeasure(); return; }
    dist = Math.max(0, track.scrollWidth - innerWidth);
    section.style.height = (dist + innerHeight) + 'px';
    secTop = section.offsetTop;
    onMeasure && onMeasure();
  };
  measure(); addEventListener('resize', measure); addEventListener('load', measure);
  frame.push((y, vh) => {
    if (!dist) { track.style.transform = ''; return; }
    const p = clamp((y - secTop) / dist, 0, 1);
    track.style.transform = `translate3d(${(-p * dist).toFixed(2)}px,0,0)`;
    if (prog) prog.style.width = (p * 100) + '%';
    onP && onP(p, dist);
  });
  return { measure, get dist() { return dist; }, top: () => secTop };
}

/* =========================================================
   HOME
   ========================================================= */
const capA = n => (P[n].cap || '').split(' — ')[0], capB = n => (P[n].cap || '').split(' — ').slice(1).join(' — ');

function home() {
  const H = D.hero;
  const heroCap = it => isImg(it) ? (P[it]?.cap || '') : (it?.l || '');
  function heroSlideNode(it, eager) {
    if (!isImg(it)) {
      const d = el('div', 'ph ok hero-vid');
      d.innerHTML = `<video muted loop playsinline preload="metadata" poster="${it.p || ''}" src="${it.v}"></video>`;
      return d;
    }
    const p = P[it], d = el('div', 'ph hero-hd');
    d.style.backgroundImage = `url(data:image/webp;base64,${p.q})`;
    d.style.backgroundColor = '#000';
    d.dataset.n = it;
    const i = heroImg(it, eager);
    const ok = () => { i.classList.add('ok'); d.classList.add('ok'); };
    if (i.complete && i.naturalWidth) ok(); else i.addEventListener('load', ok, { once: true });
    d.appendChild(i);
    return d;
  }
  // ---- hero slides
  const hero = $('.hero'), slides = H.map((it, k) => {
    const s = el('div', 'slide' + (k === 0 ? ' on' : '')); s.appendChild(heroSlideNode(it, k < 2)); hero.prepend(s); return s;
  });
  const cap = $('.hero .cap'), idx = $('.hero .idx'), bar = $('.hero .bar i');
  const soundBtn = el('button', 'sound-btn mono', 'Sound · Off');
  soundBtn.type = 'button'; soundBtn.dataset.cursor = 'Sound';
  hero.appendChild(soundBtn);
  let soundOn = false, hi = 0, ht, heroVisible = true, heroOff = false, started = false;
  function syncSoundBtn(vid) {
    if (!vid) { soundBtn.classList.remove('show', 'on'); return; }
    const active = !vid.muted && soundOn;
    soundBtn.classList.add('show');
    soundBtn.classList.toggle('on', active);
    soundBtn.textContent = active ? 'Sound · On' : 'Sound · Off';
  }
  function playHeroVideo(vid) {
    if (!vid) return;
    vid.muted = !soundOn;
    const p = vid.play();
    if (p && typeof p.then === 'function') {
      p.then(() => syncSoundBtn(vid)).catch(() => {
        // Browser blocked unmuted autoplay before user interaction — fall back to muted so video still plays
        vid.muted = true;
        vid.play().catch(() => {});
        syncSoundBtn(vid);
      });
    } else {
      syncSoundBtn(vid);
    }
  }
  soundBtn.addEventListener('click', e => {
    e.stopPropagation();
    const curVid = $('video', slides[hi]);
    if (!curVid) return;
    soundOn = curVid.muted;
    curVid.muted = !soundOn;
    if (curVid.paused) curVid.play().catch(() => {});
    syncSoundBtn(curVid);
  });
  function go(k) {
    started = true;
    const prevVid = $('video', slides[hi]); if (prevVid) { prevVid.pause(); prevVid.muted = true; }
    slides[hi].classList.remove('on'); hi = (k + slides.length) % slides.length; slides[hi].classList.add('on');
    const curVid = $('video', slides[hi]);
    let dur = 6000;
    if (curVid) {
      curVid.currentTime = 0;
      if (heroVisible) playHeroVideo(curVid); else syncSoundBtn(curVid);
      dur = curVid.duration && Number.isFinite(curVid.duration) ? Math.round(clamp(curVid.duration * 1000, 6000, 20000)) : 10000;
    } else {
      syncSoundBtn(null);
    }
    cap.style.opacity = 0; setTimeout(() => { cap.textContent = heroCap(H[hi]); cap.style.opacity = 1; }, 300);
    idx.textContent = `${pad2(hi + 1)} / ${pad2(slides.length)}`;
    bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = `width ${dur}ms linear`; bar.style.width = '100%';
    clearTimeout(ht); ht = setTimeout(() => go(hi + 1), dur);
  }
  cap.textContent = heroCap(H[0]); idx.textContent = `01 / ${pad2(slides.length)}`;
  hero.addEventListener('click', () => go(hi + 1));
  const heroName = $('.hero .name'), heroMeta = $('.hero .meta');
  frame.push(y => {
    // hero fully scrolled away: hide it (no painting of 6 HD layers) and pause the slideshow
    const off = y > innerHeight * 1.05;
    if (off !== heroOff) {
      heroOff = off; hero.classList.toggle('off', off);
      if (started) { clearTimeout(ht); if (!off) ht = setTimeout(() => go(hi + 1), 2500); }
    }
    if (off) return;
    const s = clamp(y / innerHeight, 0, 1);
    hero.style.setProperty('--p', s);
    heroName.style.transform = `translate3d(0,${-s * 10}vh,0)`; heroName.style.opacity = 1 - s * 1.6;
    heroMeta.style.opacity = 1 - s * 2;
    soundBtn.style.opacity = s > 0.4 ? 0 : '';
    slides.forEach(x => x.style.transform = `translate3d(0,${s * 25}vh,0)`);
    const nowVis = y < innerHeight * 0.85;
    if (nowVis !== heroVisible) {
      heroVisible = nowVis;
      const curVid = $('video', slides[hi]);
      if (curVid) { if (heroVisible) playHeroVideo(curVid); else curVid.pause(); }
    }
  });

  // ---- loader: plays only on first visit in session; skipped when returning from gallery / hash
  const L = $('.loader'), st = $('.loader .stack'), cnt = $('.loader .count'), fi = $('.loader .fi'), fc = $('.loader .fc');
  let introSeen = false;
  try { introSeen = !!sessionStorage.getItem('ra_intro_seen'); } catch (e) {}
  if (introSeen || location.hash) {
    if (L) L.remove();
    try { sessionStorage.setItem('ra_intro_seen', '1'); } catch (e) {}
    $('.hero').classList.add('in');
    go(0);
    curtainUp();
    if (location.hash && location.hash.length > 1) {
      requestAnimationFrame(() => {
        const target = $(location.hash);
        if (target) S.to(target.getBoundingClientRect().top + scrollY, true);
      });
    }
  } else {
    try { sessionStorage.setItem('ra_intro_seen', '1'); } catch (e) {}
    const seq = [...H.slice(1), H[0]];
    $('.loader .who .mute:last-child').textContent = ` / ${pad2(seq.length)}`;
    const nodes = seq.map((it, k) => {
      const last = k === seq.length - 1;
      let d;
      if (!isImg(it)) d = vph(it.p || '');
      else if (last) { d = el('div', 'ph'); d.style.backgroundImage = `url(data:image/webp;base64,${P[it].q})`; d.style.backgroundColor = P[it].c; const i = heroImg(it, true); i.classList.add('ok'); d.classList.add('ok'); d.appendChild(i); }
      else d = ph(it, { sizes: '300px', eager: true, ar: false });
      const r = last ? 0 : (Math.random() * 2 - 1) * 7, x = last ? 0 : (Math.random() * 2 - 1) * 9, y = last ? 0 : (Math.random() * 2 - 1) * 7;
      d.style.setProperty('--r', r.toFixed(2) + 'deg'); d.style.setProperty('--x', x.toFixed(1) + '%'); d.style.setProperty('--y', y.toFixed(1) + '%');
      d.style.zIndex = k + 1; st.appendChild(d); return d;
    });
    // 1) load + decode every hero frame (HD) and every print before anything moves
    const waitFor = [...$$('.hero .slide img'), ...$$('img', st)];
    let loaded = 0, allIn = false;
    waitFor.forEach(i => imgReady(i).then(() => loaded++));
    Promise.all(waitFor.map(imgReady)).then(() => allIn = true);
    const lbar = $('.loader .bar i');
    L.classList.add('loading');
    fi.textContent = '00'; $('.loader .who .mute:last-child').textContent = ` / ${pad2(waitFor.length)}`; fc.textContent = 'Loading frames';
    const step = RM ? 0 : 115;
    let c = 0, shown = -1, t0 = performance.now(), last = t0, phase = 0, p2 = 0;
    function show(k) {
      nodes.forEach((x, j) => { x.classList.toggle('on', j <= k); x.classList.toggle('old', j < k - 1); });
      fi.textContent = pad2(k + 1); fc.textContent = heroCap(seq[k]);
    }
    function open() {
      L.classList.add('opening');
      const top = nodes[nodes.length - 1], r = st.getBoundingClientRect();
      const sc = Math.max(innerWidth / r.width, innerHeight / r.height) * 1.002;
      top.style.transform = `translate(0,0) rotate(0deg) scale(${sc})`;
      setTimeout(() => { $('.hero').classList.add('in'); go(0); L.classList.add('out'); }, RM ? 0 : 1250);
      setTimeout(() => L.remove(), RM ? 50 : 2000);
    }
    (function tick(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const e = now - t0;
      if (phase === 0) {
        // counter follows real progress, eased so it never jumps
        const target = (allIn ? 1 : loaded / waitFor.length) * 100;
        c += (Math.min(target, 100) - c) * (1 - Math.exp(-dt * 7));
        if (allIn && c > 99.4) c = 100;
        cnt.textContent = pad3(Math.round(c)); fi.textContent = pad2(loaded);
        if (lbar) lbar.style.setProperty('--p', (c / 100).toFixed(3));
        if ((allIn && c === 100) || e > 20000) {
          phase = 1; p2 = now; cnt.textContent = '100';
          L.classList.remove('loading'); L.classList.add('printing');
          $('.loader .who .mute:last-child').textContent = ` / ${pad2(seq.length)}`;
        }
      } else {
        const k = Math.min(seq.length - 1, Math.floor((now - p2) / (step || 1)));
        if (k !== shown && !RM) { shown = k; show(k); }
        if (now - p2 > step * seq.length + 380) { if (RM) show(seq.length - 1); open(); return; }
      }
      requestAnimationFrame(tick);
    })(t0);
    curtain.style.display = 'none'; curtain.classList.add('up'); setTimeout(() => curtain.style.display = '', 2000);
  }

  // ---- specialty index
  const nl = $('#spec-list');
  SPEC.forEach(c => nl.insertAdjacentHTML('beforeend', `<a href="work.html?p=${c.slug}" data-cursor="Open" data-k="${c.slug}"><span class="mono mute">${c.no}</span><span class="t">${c.title}</span><span class="d mono mute">${c.line}</span><span class="r mono">${pad3(c.count)}</span></a>`));
  floater(nl, a => { const c = caseBySlug[a.dataset.k]; return (c.home && c.home.length ? c.home : c.chapters.flatMap(ch => ch.items)).slice(0, 8); });
  const C = s => caseBySlug[s];

  // ---- EXPERIENCE
  const ex = $('#exp-list');
  const fact = (c, k) => (c.facts.find(f => f[0] === k) || [])[1] || '';
  EXP.forEach((p, j) => ex.insertAdjacentHTML('beforeend', `<a href="work.html?p=${p.slug}" data-cursor="Open" data-k="${p.slug}"><span class="mono mute">${pad2(j + 1)}</span><span><span class="t">${p.title}</span><span class="k mono mute">${p.kicker}</span></span><span class="mono hide-s">${fact(p, 'Work')}</span><span class="mono mute hide-s">${fact(p, 'Place')}</span><span class="mono" style="text-align:right">${pad3(p.count)}</span></a>`));
  floater(ex, a => { const p = caseBySlug[a.dataset.k], im = caseImgs(p); if (p.home && p.home.length) return p.home.slice(0, 8); return [p.cover, ...im.filter((n, i) => n !== p.cover && i % Math.max(1, Math.floor(im.length / 7)) === 0)].slice(0, 8); });
  const mq = $('.marquee .mq'); const names = ['PIONIR 2026', 'PORSENIGAMA 2026', 'GAMABAND', 'FARMASI CUP 2026', 'Z-FEST', 'MINIFEST', 'FIRST GATHERING', 'DIES NATALIS GEOGRAFI'];
  mq.innerHTML = [...names, ...names].map(n => `<span>${n}</span>`).join('');

  reveal(document);
}

/* =========================================================
   WORK / CATALOG
   ========================================================= */
function work() {
  try { sessionStorage.setItem('ra_intro_seen', '1'); } catch (e) {}
  const q = new URLSearchParams(location.search);
  const cs = caseBySlug[q.get('p')] || caseBySlug[q.get('n')] || D.cases[0];
  const title = cs.title, spec = cs.type === 'specialty';
  const kicker = spec ? `Specialty ${cs.no} — ${cs.line}` : cs.kicker, intro = cs.intro, chapters = cs.chapters;
  const facts = cs.facts.slice(0, 6);
  const order = [...SPEC, ...EXP], k0 = order.indexOf(cs), nx = order[(k0 + 1) % order.length];
  const nextHref = `work.html?p=${nx.slug}`, nextTitle = nx.title;
  document.title = `${title} — Reyhan Abelard`;
  const desc = intro || `${title} — ${kicker} by Reyhan Abelard.`;
  const setMeta = (sel, val) => { const m = $(sel); if (m && val) m.setAttribute('content', val); };
  setMeta('meta[name="description"]', desc);
  setMeta('meta[property="og:title"]', `${title} — Reyhan Abelard`);
  setMeta('meta[property="og:description"]', desc);
  setMeta('meta[name="twitter:title"]', `${title} — Reyhan Abelard`);
  setMeta('meta[name="twitter:description"]', desc);
  const all = chapters.flatMap(c => c.items.filter(isImg));          // viewer list (images)
  const allM = chapters.flatMap(c => c.items);                       // every media item
  const playVid = it => filmModal({ src: it.v, poster: it.p, title: `${title} — ${it.l || ''}` });
  $('.w-head').innerHTML = `
    <div class="back"><a href="index.html#${spec ? 'specialty' : 'experience'}" class="mono" data-cursor="Back">← Index</a></div>
    <h1><span class="line-mask"><span>${title}</span></span></h1>
    <p class="intro fade"><span class="mono mute">${kicker}</span><br><br>${intro}</p>
    <div class="facts fade">${facts.map(([a, b]) => `<div><span class="mono mute">${a}</span><span>${b}</span></div>`).join('')}</div>`;
  const chips = $('.w-bar .chips');
  chapters.forEach((c, j) => chips.insertAdjacentHTML('beforeend', `<button class="chip" data-j="${j}" data-cursor="Jump">${c.name}<sup>${c.items.length}</sup></button>`));

  // ----- strip view
  const strip = $('.strip'), track = $('.strip .track');
  const chapEls = [];
  chapters.forEach((c, j) => {
    const parts = c.name.split(' — ');
    const ch = el('div', 'chapter', `<span class="mono mute">Chapter ${pad2(j + 1)}</span><h3>${parts.length > 1 ? `${parts[0]}<span class="serif">${parts.slice(1).join(' — ')}</span>` : c.name}</h3><span class="mono mute">${pad3(c.items.length)} ${c.items.every(isImg) ? 'frames' : 'clips'}</span>`);
    track.appendChild(ch); chapEls.push(ch);
    c.items.forEach(it => {
      if (!isImg(it)) {
        const f = el('figure', 'item film'); f.dataset.cursor = 'Play';
        f.style.aspectRatio = String(it.r);
        f.innerHTML = `<video muted loop playsinline preload="none" poster="${it.p}" src="${it.v}"></video><span class="play mono">▶ ${it.l || 'Play'}</span>`;
        f.onclick = () => playVid(it); track.appendChild(f); vio.observe($('video', f));
        return;
      }
      const k = all.indexOf(it), it2 = el('figure', 'item'); it2.dataset.cursor = 'View';
      it2.style.aspectRatio = String(ratio(it));
      it2.appendChild(ph(it, { sizes: `${Math.round(70 * ratio(it))}vh` })); it2.insertAdjacentHTML('beforeend', `<span class="n mono mute">${pad3(allM.indexOf(it) + 1)}</span>`);
      it2.onclick = () => V.open(all, k, it2.firstChild, title); track.appendChild(it2);
    });
  });
  track.insertAdjacentHTML('beforeend', `<div class="next"><span class="mono mute">Next</span><a href="${nextHref}" data-cursor="Open">${nextTitle} →</a></div>`);
  const hud = $('.strip .hud .cnt'), cname = $('.strip .hud .cname');
  const chipBtns = $$('.chip', chips), itemEls = $$('.item', track);
  keep($$('.item .ph', track));
  let chapXs = [], itemXs = [], lastCj = -1, lastIi = -1;
  const cacheOffsets = () => {
    chapXs = chapEls.map(c => c.offsetLeft);
    itemXs = itemEls.map(it => it.offsetLeft);
  };
  const H = hpin(strip, track, $('.strip .hud .rail i'), (p, dist) => {
    const x = p * dist + innerWidth * .4;
    let cj = 0; for (let j = 0; j < chapXs.length; j++) if (chapXs[j] <= x) cj = j;
    if (cj !== lastCj) {
      lastCj = cj;
      cname.textContent = chapters[cj] ? chapters[cj].name : '';
      chipBtns.forEach((b, j) => b.classList.toggle('on', j === cj));
    }
    let ii = 0; for (let j = 0; j < itemXs.length; j++) if (itemXs[j] <= x) ii = j;
    if (ii !== lastIi) {
      lastIi = ii;
      hud.textContent = allM.length ? `${pad3(ii + 1)} / ${pad3(allM.length)}` : '000 / 000';
    }
  }, cacheOffsets);

  // ----- grid view (justified rows)
  const grid = $('.jgrid');
  const rr = it => isImg(it) ? ratio(it) : it.r;
  function buildGrid() {
    grid.innerHTML = ''; const W = grid.clientWidth - 2 * parseFloat(getComputedStyle(grid).paddingLeft), gap = 8, target = innerWidth < 760 ? 170 : 330;
    chapters.forEach((c, j) => {
      grid.insertAdjacentHTML('beforeend', `<div class="ch" id="g${j}"><h3>${c.name}</h3><span class="mono mute">${pad3(c.items.length)}</span></div>`);
      let row = [], sum = 0;
      const flush = (last) => {
        let h = (W - gap * (row.length - 1)) / sum; if (last) h = Math.min(target * (row.length === 1 && !isImg(row[0]) ? 1.6 : 1), h);
        const r = el('div', 'row');
        row.forEach(n => {
          let d;
          if (isImg(n)) { d = ph(n, { sizes: `${Math.round(h * ratio(n))}px`, ar: false }); d.dataset.cursor = 'View'; const k = all.indexOf(n); d.onclick = () => V.open(all, k, d, title); }
          else { d = el('div', 'ph ok gv'); d.innerHTML = `<video muted loop playsinline preload="none" poster="${n.p}" src="${n.v}"></video><span class="play mono">▶ ${n.l || 'Play'}</span>`; d.dataset.cursor = 'Play'; d.onclick = () => playVid(n); vio.observe($('video', d)); }
          d.style.width = (h * rr(n)) + 'px'; d.style.height = h + 'px'; r.appendChild(d);
        });
        r.style.containIntrinsicSize = `auto ${Math.round(h)}px`;
        grid.appendChild(r); row = []; sum = 0;
      };
      c.items.forEach(n => { row.push(n); sum += rr(n); if (sum * target + gap * (row.length - 1) >= W) flush(false); });
      if (row.length) flush(true);
    });
    keep($$('.row .ph:not(.gv)', grid));
    grid.insertAdjacentHTML('beforeend', `<div class="nextp"><span class="mono mute">Next</span><a href="${nextHref}" data-cursor="Open">${nextTitle} →</a></div>`);
  }
  let gw = 0; addEventListener('resize', () => { if (view === 'grid' && Math.abs(innerWidth - gw) > 40) { gw = innerWidth; buildGrid(); } });

  // ----- view switch
  let view = store.get('view') || 'strip';
  function setView(v, init) {
    view = v; store.set('view', v);
    $$('.views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    strip.style.display = v === 'strip' ? '' : 'none'; grid.style.display = v === 'grid' ? '' : 'none';
    if (v === 'grid' && !grid.children.length) { gw = innerWidth; buildGrid(); }
    if (v === 'strip') H.measure();
    if (!init) { const top = $('.w-head').offsetTop + $('.w-head').offsetHeight; if (scrollY > top) S.to(top, true); }
    forceFrame();
  }
  $$('.views button').forEach(b => b.onclick = () => setView(b.dataset.v));
  chips.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return; const j = +b.dataset.j;
    if (view === 'strip' && H.dist) { const x = chapEls[j].offsetLeft - parseFloat(getComputedStyle(track).paddingLeft); S.to(H.top() + clamp(x, 0, H.dist)); }
    else { const t = view === 'grid' ? $('#g' + j) : chapEls[j]; S.to(t.getBoundingClientRect().top + scrollY - 70); }
  });
  setView(view === 'grid' ? 'grid' : 'strip', true);
  // keyboard nav for strip
  addEventListener('keydown', e => { if ($('.viewer.open') || $('.filmbox.open') || view !== 'strip') return; if (e.key === 'ArrowRight') S.to(S.t + innerWidth * .6); if (e.key === 'ArrowLeft') S.to(S.t - innerWidth * .6); });
  // drag to scroll strip
  if (!TOUCH) { let d = null; track.addEventListener('mousedown', e => { d = { x: e.clientX, t: S.t, m: false }; }); addEventListener('mousemove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 6) d.m = true; S.to(d.t - dx * 1.4); }); addEventListener('mouseup', () => { if (d && d.m) { const blk = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', blk, { capture: true, once: true }); setTimeout(() => removeEventListener('click', blk, { capture: true }), 80); } d = null; }); }
  reveal(document);
  curtainUp();
  setTimeout(() => $('.w-head').classList.add('in'), 200);
}

/* ---------- back to top ---------- */
(() => {
  const b = el('button', 'totop', '<span aria-hidden="true">↑</span>');
  b.type = 'button'; b.setAttribute('aria-label', 'Kembali ke atas'); b.dataset.cursor = 'Top';
  b.onclick = () => S.to(0);
  document.body.appendChild(b);
  let shown = false;
  frame.push(y => {
    const want = y > innerHeight * 1.2;
    if (want !== shown) { shown = want; b.classList.toggle('show', want); }
  });
})();

if (document.body.dataset.page === 'home') home(); else work();
})();
