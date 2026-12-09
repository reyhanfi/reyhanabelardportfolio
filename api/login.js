/* POST /api/login  { password } -> GitHub access for the online CMS at /login.
   Set in Vercel > Project > Settings > Environment Variables:
     ADMIN_PASSWORD  password for /login
     GITHUB_TOKEN    fine-grained token, only this repo, "Contents: Read and write"
     GITHUB_REPO     optional, default reyhanfi/reyhanabelardportfolio
     GITHUB_BRANCH   optional, default main */
'use strict';
const crypto = require('crypto');

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  }
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  const pass = process.env.ADMIN_PASSWORD || '';
  const token = process.env.GITHUB_TOKEN || '';
  if (!pass || !token) return send(500, { ok: false, error: 'ADMIN_PASSWORD / GITHUB_TOKEN belum diatur di Vercel (Settings → Environment Variables), lalu Redeploy.' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  if (!body || typeof body !== 'object') {
    body = await new Promise((resolve) => {
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > 1e4) req.destroy(); });
      req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
      req.on('error', () => resolve({}));
    });
  }
  const ok = crypto.timingSafeEqual(hash(body.password || ''), hash(pass));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 900)); // slow down guessing
    return send(401, { ok: false, error: 'Password salah' });
  }
  return send(200, {
    ok: true,
    token,
    repo: process.env.GITHUB_REPO || 'reyhanfi/reyhanabelardportfolio',
    branch: process.env.GITHUB_BRANCH || 'main',
  });
};
