// Usage: node shot.mjs <siteDir> <out.png> [--w 1280] [--h 720] [--wait 3000] [--query '?x=1'] [--eval 'js run in page before the shot'] [--eval2 'js'] [--wait2 ms] [--mobile]
// Serves siteDir on a free port, opens it in headless Chrome with software WebGL, prints console errors, saves a screenshot.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import puppeteer from 'puppeteer-core';
const [dir, out, ...rest] = process.argv.slice(2); const opt = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2); opt[k] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
const MIME = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(path.resolve(dir), p); if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f)) { s.writeHead(404); return s.end('no'); } s.writeHead(200, { 'content-type': MIME[f.split('.').pop()] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--no-proxy-server'] });
const pg = await b.newPage(); const w = +(opt.w ?? 1280), h = +(opt.h ?? 720); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: !!opt.mobile, hasTouch: !!opt.mobile });
pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) || opt.log) console.log('[' + m.type() + ']', m.text()); }); pg.on('pageerror', (e) => console.log('[pageerror]', e.message)); pg.on('requestfailed', (r) => console.log('[failed]', r.url()));
await pg.goto(`http://127.0.0.1:${port}/${opt.query ?? ''}`, { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, +(opt.wait ?? 3000)));
if (opt.eval) { const v = await pg.evaluate(opt.eval); if (v !== undefined) console.log('eval:', JSON.stringify(v)); await new Promise((r) => setTimeout(r, +(opt.wait2 ?? 1500))); }
if (opt.eval2) { const v = await pg.evaluate(opt.eval2); if (v !== undefined) console.log('eval2:', JSON.stringify(v)); await new Promise((r) => setTimeout(r, +(opt.wait3 ?? 1500))); }
await pg.screenshot({ path: out }); await b.close(); srv.close(); console.log('saved', out);
