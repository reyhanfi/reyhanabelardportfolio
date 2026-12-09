/* Vercel build step: publish the CMS at /login (online mode, GitHub-backed).
   Copies the admin UI from _admin/ into site/login/ and plugs in github-backend.js.
   Runs on Vercel only (vercel.json -> buildCommand). site/login/ is git-ignored. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const ADMIN = path.join(ROOT, '_admin');
const OUT = path.join(ROOT, 'site', 'login');

fs.mkdirSync(OUT, { recursive: true });
for (const f of ['admin.css', 'admin.js', 'media.js', 'exif.js']) {
  fs.copyFileSync(path.join(ADMIN, f), path.join(OUT, f));
}
fs.copyFileSync(path.join(__dirname, 'github-backend.js'), path.join(OUT, 'github-backend.js'));

let html = fs.readFileSync(path.join(ADMIN, 'index.html'), 'utf8');
html = html
  .replace(/(href|src)="\/admin\//g, '$1="/login/')
  .replace('<meta name="viewport"', '<meta name="robots" content="noindex,nofollow">\n  <meta name="viewport"')
  .replace('CMS LOKAL', 'CMS ONLINE')
  .replace('<script src="/login/exif.js"></script>', '<script src="/login/github-backend.js"></script>\n  <script src="/login/exif.js"></script>');
if (!html.includes('github-backend.js')) throw new Error('build: could not inject github-backend.js');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log('Portfolio Studio online -> site/login/ ready');
