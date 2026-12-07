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
const projBySlug = Object.fromEntries(D.projects.map(p => [p.slug, p]));
const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} } };

/* ---------- image factory ---------- */
function ph(n, { sizes = '50vw', cls = '', eager = false, ar = true } = {}) {
  const p = P[n], d = el('div', 'ph ' + cls);
  d.style.backgroundImage = `url(data:image/webp;base64,${p.q})`;
  d.style.backgroundColor = p.c;
  if (ar) d.style.aspectRatio = `${p.w} / ${p.h}`;
  d.dataset.n = n;
  const i = new Image();
  i.alt = `${p.ch} — ${(projBySlug[p.p] || {}).title || 'Reyhan Abelard'}`;
  i.decoding = 'async'; i.draggable = false; if (!eager) i.loading = 'lazy';
  i.sizes = sizes;
  i.srcset = `media/${p.id}-600.webp 600w, media/${p.id}-1200.webp 1200w, media/${p.id}-2200.webp 2200w`;
  i.src = `media/${p.id}-1200.webp`;
  const ok = () => { i.classList.add('ok'); d.classList.add('ok'); };
  if (i.complete && i.naturalWidth) ok(); else i.addEventListener('load', ok, { once: true });
  d.appendChild(i);
  return d;
}
const src = (n, s = 1200) => `media/${P[n].id}-${s}.webp`;

/* ---------- smooth scroll (lenis-like) ---------- */
const S = {
  y: scrollY, t: scrollY, on: false, locked: false, subs: [],
  max() { return document.documentElement.scrollHeight - innerHeight },
  to(y, inst) { this.t = clamp(y, 0, this.max()); if (inst || RM) { this.y = this.t; scrollTo(0, this.t); } else this.run(); },
  run() { if (!this.on) { this.on = true; requestAnimationFrame(this.tick); } },
  tick: () => {
    S.y = lerp(S.y, S.t, 0.085);
    if (Math.abs(S.t - S.y) < 0.4) { S.y = S.t; S.on = false; }
    scrollTo(0, S.y);
    if (S.on) requestAnimationFrame(S.tick);
  }
};
if (!TOUCH && !RM) {
  addEventListener('wheel', e => {
    if (S.locked || e.ctrlKey) return;
    let t = e.target; // allow inner horizontal scrollers
    while (t && t !== document.body) { if (t.dataset && t.dataset.native != null) return; t = t.parentNode; }
    e.preventDefault();
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, dy = e.deltaMode === 1 ? raw * 36 : raw;
    S.t = clamp(S.t + dy, 0, S.max()); S.run();
  }, { passive: false });
  addEventListener('scroll', () => { if (!S.on) { S.y = S.t = scrollY; } }, { passive: true });
}
addEventListener('resize', () => { S.t = S.y = scrollY; });

/* nav hides on scroll down, returns on scroll up */
let navY = 0;
addEventListener('scroll', () => {
  const y = scrollY, nav = document.querySelector('.nav'); if (!nav) return;
  const hide = y > navY && y > 160; nav.classList.toggle('hide', hide); document.body.classList.toggle('nav-hidden', hide); navY = y;
}, { passive: true });

/* frame loop for scroll-linked effects */
const frame = [];
let lastY = -1, lastW = 0;
(function loop() {
  const y = scrollY, vh = innerHeight;
  if (y !== lastY || innerWidth !== lastW) { frame.forEach(f => f(y, vh)); lastY = y; lastW = innerWidth; }
  requestAnimationFrame(loop);
})();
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
function floater(listEl, getIds) {
  if (TOUCH) return;
  const f = el('div', 'floater', '<div class="box"></div>'); document.body.appendChild(f);
  const box = $('.box', f); let timer, fx = 0, fy = 0, on = false;
  (function mv() { fx = lerp(fx, mx, .12); fy = lerp(fy, my, .12); f.style.left = fx + 'px'; f.style.top = fy + 'px'; requestAnimationFrame(mv); })();
  $$('a', listEl).forEach(a => {
    a.addEventListener('mouseenter', () => {
      const ids = getIds(a); box.innerHTML = ''; clearInterval(timer);
      const nodes = ids.map(n => { const d = ph(n, { sizes: '380px', eager: true, ar: false }); box.appendChild(d); return d; });
      let k = 0; nodes[0] && nodes[0].classList.add('on');
      timer = setInterval(() => { nodes[k].classList.remove('on'); k = (k + 1) % nodes.length; nodes[k].classList.add('on'); }, 520);
      f.classList.add('on'); on = true;
    });
    a.addEventListener('mouseleave', () => { clearInterval(timer); f.classList.remove('on'); on = false; });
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
    $('.cap', v).textContent = `${(projBySlug[p.p] || {}).title || 'Reyhan Abelard'} — ${p.ch}`;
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

/* ---------- film modal ---------- */
function filmModal() {
  let m = $('.filmbox');
  if (!m) {
    m = el('div', 'filmbox', `<span class="t mono">${D.film.title} — ${D.film.sub}</span><button class="x mono" data-cursor="Close">Close ✕</button><video controls playsinline preload="none" poster="${D.film.poster}"><source src="${D.film.src}" type="video/mp4"></video>`);
    document.body.appendChild(m);
    $('.x', m).onclick = () => { $('video', m).pause(); m.classList.remove('open'); S.locked = false; document.documentElement.style.overflow = ''; };
    addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) $('.x', m).click(); });
  }
  m.classList.add('open'); S.locked = true; document.documentElement.style.overflow = 'hidden';
  const vd = $('video', m); vd.currentTime = 0; vd.play().catch(() => {});
}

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
function hpin(section, track, prog, onP) {
  let dist = 0;
  const measure = () => {
    if (innerWidth <= 760 && section.classList.contains('strip')) { section.style.height = ''; dist = 0; return; }
    dist = Math.max(0, track.scrollWidth - innerWidth);
    section.style.height = (dist + innerHeight) + 'px';
  };
  measure(); addEventListener('resize', measure); addEventListener('load', measure);
  $$('img', track).forEach(i => i.addEventListener('load', () => { measure(); forceFrame(); }, { once: true }));
  frame.push((y, vh) => {
    if (!dist) { track.style.transform = ''; return; }
    const top = section.offsetTop, p = clamp((y - top) / dist, 0, 1);
    track.style.transform = `translate3d(${-p * dist}px,0,0)`;
    if (prog) prog.style.width = (p * 100) + '%';
    onP && onP(p, dist);
  });
  return { measure, get dist() { return dist; }, top: () => section.offsetTop };
}

/* =========================================================
   HOME
   ========================================================= */
function home() {
  const H = D.hero;
  // ---- hero slides
  const hero = $('.hero'), slides = H.map((n, k) => {
    const s = el('div', 'slide' + (k === 0 ? ' on' : '')); s.appendChild(ph(n, { sizes: '100vw', eager: k < 2, ar: false })); hero.prepend(s); return s;
  });
  const cap = $('.hero .cap'), idx = $('.hero .idx'), bar = $('.hero .bar i');
  const capText = n => { const p = P[n]; return `${(projBySlug[p.p] || {}).title || ''} — ${p.ch}`; };
  let hi = 0, ht;
  function go(k) {
    slides[hi].classList.remove('on'); hi = (k + slides.length) % slides.length; slides[hi].classList.add('on');
    cap.style.opacity = 0; setTimeout(() => { cap.textContent = capText(H[hi]); cap.style.opacity = 1; }, 300);
    idx.textContent = `${pad2(hi + 1)} / ${pad2(slides.length)}`;
    bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = 'width 6s linear'; bar.style.width = '100%';
    clearTimeout(ht); ht = setTimeout(() => go(hi + 1), 6000);
  }
  cap.textContent = capText(H[0]); idx.textContent = `01 / ${pad2(slides.length)}`;
  hero.addEventListener('click', () => go(hi + 1));
  frame.push(y => { const s = clamp(y / innerHeight, 0, 1); hero.style.setProperty('--p', s); $('.hero .name').style.transform = `translate3d(0,${s * 18}vh,0)`; slides.forEach(x => x.style.transform = `translate3d(0,${s * 25}vh,0)`); });

  // ---- loader
  const L = $('.loader'), st = $('.loader .stack'), cnt = $('.loader .count');
  const pre = [...H, 2321, 928, 153].slice(0, 8);
  const nodes = pre.map(n => { const d = ph(n, { sizes: '300px', eager: true, ar: false }); st.appendChild(d); return d; });
  let loaded = 0; const need = 3;
  const first = new Image(); first.src = src(H[0], 2200);
  [first, ...nodes.slice(0, 2).map(x => $('img', x))].forEach(im => { const done = () => loaded++; if (im.complete) done(); else { im.onload = done; im.onerror = done; } });
  let c = 0, k = 0, t0 = performance.now();
  const minT = RM ? 200 : 2300;
  (function tick(now) {
    const el2 = Math.max(0, now - t0), target = Math.min(100, (el2 / minT) * 100 * (loaded >= need ? 1 : .85));
    c = lerp(c, target, .12); cnt.textContent = pad3(Math.round(c));
    if (Math.floor(el2 / 170) !== k && el2 < minT) { nodes.forEach(x => x.classList.remove('on')); k = Math.floor(el2 / 170); nodes[k % nodes.length].classList.add('on'); }
    if (el2 > minT && (loaded >= need || el2 > 6000)) {
      cnt.textContent = '100'; L.classList.add('out'); curtain.classList.add('up');
      setTimeout(() => { L.remove(); $('.hero').classList.add('in'); go(0); }, 900); return;
    }
    requestAnimationFrame(tick);
  })(t0);
  curtain.style.display = 'none'; setTimeout(() => curtain.style.display = '', 1200);

  // ---- statement words
  const st2 = $('.statement p'), words = splitWords(st2);
  frame.push((y, vh) => {
    const r = st2.getBoundingClientRect(), p = clamp((vh * .82 - r.top) / (r.height + vh * .35), 0, 1), on = Math.round(p * words.length);
    words.forEach((w, j) => w.classList.toggle('on', j < on));
  });
  const totalPhotos = Object.keys(P).length;
  $('[data-stat="frames"]').textContent = totalPhotos;
  $('[data-stat="projects"]').textContent = pad2(D.projects.length);

  // ---- niche index
  const nl = $('#niche-list');
  D.niche.forEach(ni => nl.insertAdjacentHTML('beforeend', `<a href="work.html?n=${ni.slug}" data-cursor="Open" data-k="${ni.slug}"><span class="mono mute">${ni.no}</span><span class="t">${ni.title}</span><span class="d mono mute">${ni.line}</span><span class="r mono">${pad3(ni.count)}</span></a>`));
  floater(nl, a => D.niche.find(x => x.slug === a.dataset.k).home.slice(0, 8));
  const niche = s => D.niche.find(x => x.slug === s);

  // ---- SPORTS (horizontal pin)
  const sp = niche('sports'), spT = $('#sports .track');
  sp.home.forEach((n, j) => {
    const f = el('figure', 'item fade'); f.dataset.cursor = 'View';
    f.appendChild(ph(n, { sizes: '50vw' })); f.insertAdjacentHTML('beforeend', `<figcaption class="mono mute">${pad2(j + 1)} — ${P[n].ch}</figcaption>`);
    f.onclick = () => V.open(sp.home, j, f, 'Sports'); spT.appendChild(f);
  });
  spT.insertAdjacentHTML('beforeend', `<div class="endcard"><span class="mono mute">${sp.count} frames</span><a href="work.html?n=sports" data-cursor="Open">All sports <span class="serif">work</span> →</a></div>`);
  hpin($('#sports'), spT, $('#sports .prog i'), p => { $('#sports .pc').textContent = pad3(Math.round(p * 100)); });

  // ---- CONCERT (parallax column)
  const co = niche('concert'), col = $('#concert .col');
  co.home.forEach((n, j) => {
    const f = el('figure', (ratio(n) >= 1 ? 'l' : 'p') + ' fade'); f.dataset.cursor = 'View'; f.dataset.speed = [.0, .12, -.08, .18][j % 4];
    f.appendChild(ph(n, { sizes: ratio(n) >= 1 ? '60vw' : '35vw' }));
    f.insertAdjacentHTML('beforeend', `<figcaption class="mono"><span>${(projBySlug[P[n].p] || {}).title}</span><span class="mute">${P[n].ch}</span></figcaption>`);
    f.onclick = () => V.open(co.home, j, f, 'Concert'); col.appendChild(f);
  });
  $('#concert .cnt').textContent = `${co.count} frames — Gamaband, Farmasi Cup, Porsenigama Stage`;
  const pfig = $$('#concert .col figure');
  frame.push((y, vh) => { if (innerWidth < 860) return; pfig.forEach(f => { const r = f.getBoundingClientRect(), d = (r.top + r.height / 2 - vh / 2); f.style.transform = `translate3d(0,${-d * f.dataset.speed}px,0)`; }); });

  // ---- EVENT (editorial modules composed by ratio)
  const ev = niche('event'), mods = $('#event .mods');
  compose(ev.home).forEach(m => mods.appendChild(m));
  function compose(ids) {
    const out = []; let q = [...ids], k = 0, flip = false;
    const fig = (n, s) => { const f = el('figure', 'clip-wrap'); const c = el('div', 'clip'); c.appendChild(ph(n, { sizes: s })); f.appendChild(c); f.insertAdjacentHTML('beforeend', `<figcaption class="mono"><span>${(projBySlug[P[n].p] || {}).title || 'First Gathering'}</span><span class="mute">${P[n].ch}</span></figcaption>`); f.dataset.cursor = 'View'; f.onclick = () => V.open(ev.home, ev.home.indexOf(n), c, 'Event'); return f; };
    while (q.length) {
      const a = q[0], b = q[1], c = q[2], L = n => n != null && ratio(n) >= 1.15, Pt = n => n != null && ratio(n) < .95;
      const m = el('div', 'mod');
      if (Pt(a) && Pt(b) && Pt(c)) { m.classList.add('tri'); [a, b, c].forEach(n => m.appendChild(fig(n, '33vw'))); q.splice(0, 3); }
      else if (Pt(a) && Pt(b)) { m.classList.add('dip'); [a, b].forEach(n => m.appendChild(fig(n, '42vw'))); q.splice(0, 2); }
      else if (L(a) && Pt(b)) { m.classList.add('off'); if (flip) m.classList.add('rev'); m.appendChild(fig(a, '70vw')); m.appendChild(fig(b, '26vw')); q.splice(0, 2); flip = !flip; }
      else if (Pt(a)) { m.classList.add('lone'); m.appendChild(fig(a, '34vw')); m.insertAdjacentHTML('afterbegin', `<p class="note mono mute">${P[a].ch}<br>${(projBySlug[P[a].p] || {}).title || ''}</p>`); q.splice(0, 1); }
      else { const v = ['full', 'wide-r', 'full inset', 'wide-l'][k % 4]; v.split(' ').forEach(x => m.classList.add(x)); m.appendChild(fig(a, v === 'full' ? '100vw' : '80vw')); q.splice(0, 1); k++; }
      out.push(m);
    }
    return out;
  }

  // ---- PORTRAIT (stacked cards)
  const po = niche('portrait'), sw = $('#portrait .stackwrap');
  po.home.forEach((n, j) => {
    const c = el('div', 'card'); const inner = el('div', 'inner'); inner.dataset.cursor = 'View';
    inner.appendChild(ph(n, { sizes: '60vw' })); inner.onclick = () => V.open(po.home, j, inner, 'Portrait');
    c.appendChild(inner); c.insertAdjacentHTML('beforeend', `<span class="num mono">${pad2(j + 1)} / ${pad2(po.home.length)}</span><span class="cap mono mute">${P[n].ch}</span>`);
    sw.appendChild(c);
  });
  const cards = $$('#portrait .card');
  frame.push((y, vh) => {
    cards.forEach((c, j) => {
      const nx = cards[j + 1]; const inner = c.firstChild;
      if (!nx) { inner.style.transform = ''; inner.style.filter = ''; return; }
      const p = clamp(1 - nx.getBoundingClientRect().top / vh, 0, 1);
      inner.style.transform = `scale(${1 - p * .12}) translateY(${-p * 4}vh)`; inner.style.filter = `brightness(${1 - p * .65})`;
    });
  });

  // ---- MOTION
  const mo = $('#motion'), fr = $('#motion .frame');
  const vid = $('video', fr); const lp = D.loops[1]; vid.poster = lp.poster; vid.src = lp.src;
  frame.push((y, vh) => {
    const r = mo.getBoundingClientRect(), p = clamp(-r.top / (mo.offsetHeight - vh) / .7, 0, 1), e = 1 - Math.pow(1 - p, 3);
    fr.style.clipPath = `inset(${22 * (1 - e)}% ${30 * (1 - e)}% ${22 * (1 - e)}% ${30 * (1 - e)}%)`;
    $('#motion .label h2').style.transform = `scale(${1 + e * .15})`;
  });
  $('#motion .play').onclick = filmModal;
  const reel = $('.reel');
  [0, 3, 4].forEach((k, j) => {
    const L2 = D.loops[k]; const f = el('figure', 'fade'); f.dataset.cursor = 'Play film';
    f.innerHTML = `<video muted loop playsinline preload="none" poster="${L2.poster}" src="${L2.src}"></video><figcaption class="mono mute">${pad2(j + 1)} — Postcard · Magnolia Celebration</figcaption>`;
    f.onclick = filmModal; reel.appendChild(f);
  });
  const vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }), { threshold: .2 });
  $$('video[muted]').forEach(v => vio.observe(v));

  // ---- EXPERIENCE
  const ex = $('#exp-list');
  D.projects.forEach((p, j) => ex.insertAdjacentHTML('beforeend', `<a href="work.html?p=${p.slug}" data-cursor="Open" data-k="${p.slug}"><span class="mono mute">${pad2(j + 1)}</span><span><span class="t">${p.title}</span><span class="k mono mute">${p.kicker}</span></span><span class="mono hide-s">${p.role}</span><span class="mono mute hide-s">${p.place}</span><span class="mono" style="text-align:right">${pad3(p.count)}</span></a>`));
  floater(ex, a => { const p = projBySlug[a.dataset.k]; return [p.cover, ...p.chapters.flatMap(c => c.ids.filter(n => P[n].s)).slice(0, 7)]; });
  const mq = $('.marquee .mq'); const names = ['PIONIR 2026', 'PORSENIGAMA 2026', 'GAMABAND', 'FARMASI CUP 2026', 'Z-FEST', 'MINIFEST', 'FIRST GATHERING', 'DIES NATALIS GEOGRAFI'];
  mq.innerHTML = [...names, ...names].map(n => `<span>${n}</span>`).join('');

  reveal(document);
}

/* =========================================================
   WORK / CATALOG
   ========================================================= */
function work() {
  const q = new URLSearchParams(location.search);
  let proj = projBySlug[q.get('p')], ni = D.niche.find(x => x.slug === q.get('n'));
  if (!proj && !ni) proj = D.projects[0];
  let title, kicker, intro, facts, chapters, nextHref, nextTitle;
  if (proj) {
    title = proj.title; kicker = proj.kicker; intro = proj.intro; chapters = proj.chapters;
    facts = [['Role', proj.role], ['Year', proj.year], ['Location', proj.place], ['Frames', pad3(proj.count)]];
    const k = D.projects.indexOf(proj), nx = D.projects[(k + 1) % D.projects.length]; nextHref = `work.html?p=${nx.slug}`; nextTitle = nx.title;
  } else {
    title = ni.title; kicker = `Niche ${ni.no} — ${ni.line}`;
    intro = { sports: 'Peak moments from eleven disciplines — shot low, wide and close to the action.', concert: 'Stage light, sweat and noise. Live sets from rehearsal rooms to festival stages.', event: 'Campus-scale events, from intimate first gatherings to a field of thousands.', portrait: 'Portraits for cabinet releases, committees and quiet in-between moments.' }[ni.slug];
    const g = {}; ni.ids.forEach(n => { const key = (projBySlug[P[n].p] ? projBySlug[P[n].p].title + ' — ' : '') + P[n].ch; (g[key] = g[key] || []).push(n); });
    chapters = Object.entries(g).map(([name, ids]) => ({ name, ids }));
    const projs = [...new Set(ni.ids.map(n => (projBySlug[P[n].p] || {}).title).filter(Boolean))];
    facts = [['Discipline', ni.title], ['Year', '2026'], ['Projects', projs.join(', ') || 'Independent'], ['Frames', pad3(ni.count)]];
    const k = D.niche.indexOf(ni), nx = D.niche[(k + 1) % D.niche.length]; nextHref = `work.html?n=${nx.slug}`; nextTitle = nx.title;
  }
  document.title = `${title} — Reyhan Abelard`;
  const all = chapters.flatMap(c => c.ids);
  $('.w-head').innerHTML = `
    <div class="back"><a href="index.html#${proj ? 'experience' : 'niche'}" class="mono" data-cursor="Back">← Index</a></div>
    <h1><span class="line-mask"><span>${title}</span></span></h1>
    <p class="intro fade"><span class="mono mute">${kicker}</span><br><br>${intro}</p>
    <div class="facts fade">${facts.map(([a, b]) => `<div><span class="mono mute">${a}</span><span>${b}</span></div>`).join('')}</div>`;
  const chips = $('.w-bar .chips');
  chapters.forEach((c, j) => chips.insertAdjacentHTML('beforeend', `<button class="chip" data-j="${j}" data-cursor="Jump">${c.name}<sup>${c.ids.length}</sup></button>`));

  // ----- strip view
  const strip = $('.strip'), track = $('.strip .track');
  const chapEls = [];
  chapters.forEach((c, j) => {
    const parts = c.name.split(' — ');
    const ch = el('div', 'chapter', `<span class="mono mute">Chapter ${pad2(j + 1)}</span><h3>${parts.length > 1 ? `${parts[0]}<span class="serif">${parts.slice(1).join(' — ')}</span>` : c.name}</h3><span class="mono mute">${pad3(c.ids.length)} frames</span>`);
    track.appendChild(ch); chapEls.push(ch);
    if (proj && proj.film && j === 0) {
      const f = el('div', 'film'); f.dataset.cursor = 'Play film';
      f.innerHTML = `<video muted loop playsinline autoplay preload="metadata" poster="${D.loops[0].poster}" src="${D.loops[0].src}"></video><span class="play mono">▶ Watch the film — 03:26</span>`;
      f.style.aspectRatio = '16/9'; f.onclick = filmModal; track.appendChild(f);
    }
    c.ids.forEach(n => {
      const k = all.indexOf(n), it = el('figure', 'item'); it.dataset.cursor = 'View';
      it.appendChild(ph(n, { sizes: `${Math.round(70 * ratio(n))}vh` })); it.insertAdjacentHTML('beforeend', `<span class="n mono mute">${pad3(k + 1)}</span>`);
      it.onclick = () => V.open(all, k, it.firstChild, title); track.appendChild(it);
    });
  });
  track.insertAdjacentHTML('beforeend', `<div class="next"><span class="mono mute">Next</span><a href="${nextHref}" data-cursor="Open">${nextTitle} →</a></div>`);
  const hud = $('.strip .hud .cnt'), cname = $('.strip .hud .cname');
  const H = hpin(strip, track, $('.strip .hud .rail i'), (p, dist) => {
    const x = p * dist + innerWidth * .4; let cj = 0;
    chapEls.forEach((c, j) => { if (c.offsetLeft <= x) cj = j; });
    cname.textContent = chapters[cj].name; $$('.chip', chips).forEach((b, j) => b.classList.toggle('on', j === cj));
    const items = $$('.item', track); let ii = 0; items.forEach((it, j) => { if (it.offsetLeft <= x) ii = j; });
    hud.textContent = `${pad3(ii + 1)} / ${pad3(all.length)}`;
  });

  // ----- grid view (justified rows)
  const grid = $('.jgrid');
  function buildGrid() {
    grid.innerHTML = ''; const W = grid.clientWidth - 2 * parseFloat(getComputedStyle(grid).paddingLeft), gap = 8, target = innerWidth < 760 ? 170 : 330;
    chapters.forEach((c, j) => {
      grid.insertAdjacentHTML('beforeend', `<div class="ch" id="g${j}"><h3>${c.name}</h3><span class="mono mute">${pad3(c.ids.length)}</span></div>`);
      let row = [], sum = 0;
      const flush = (last) => {
        const h = last ? Math.min(target, (W - gap * (row.length - 1)) / sum) : (W - gap * (row.length - 1)) / sum;
        const r = el('div', 'row');
        row.forEach(n => { const d = ph(n, { sizes: `${Math.round(h * ratio(n))}px`, ar: false }); d.style.width = (h * ratio(n)) + 'px'; d.style.height = h + 'px'; d.dataset.cursor = 'View'; const k = all.indexOf(n); d.onclick = () => V.open(all, k, d, title); r.appendChild(d); });
        grid.appendChild(r); row = []; sum = 0;
      };
      c.ids.forEach(n => { row.push(n); sum += ratio(n); if (sum * target + gap * (row.length - 1) >= W) flush(false); });
      if (row.length) flush(true);
    });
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
  addEventListener('keydown', e => { if ($('.viewer.open') || view !== 'strip') return; if (e.key === 'ArrowRight') S.to(S.t + innerWidth * .6); if (e.key === 'ArrowLeft') S.to(S.t - innerWidth * .6); });
  // drag to scroll strip
  if (!TOUCH) { let d = null; track.addEventListener('mousedown', e => { d = { x: e.clientX, t: S.t, m: false }; }); addEventListener('mousemove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 6) d.m = true; S.to(d.t - dx * 1.4); }); addEventListener('mouseup', () => { if (d && d.m) { const blk = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', blk, { capture: true, once: true }); setTimeout(() => removeEventListener('click', blk, { capture: true }), 80); } d = null; }); }
  reveal(document);
  curtainUp();
  setTimeout(() => $('.w-head').classList.add('in'), 200);
}

if (document.body.dataset.page === 'home') home(); else work();
})();
