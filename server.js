'use strict';
// The golf game is public at /. The coin launcher (./launcher) is only reachable after signing in at /admin with ADMIN_TOKEN.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const launcher = require('./launcher/server'); // an http.Server we hand requests to; it never listens itself

const GAME = path.join(__dirname, 'public', 'index.html');
const ICON = path.join(__dirname, 'public', 'apple-touch-icon.png');
const SESSION_MS = 12 * 3600 * 1000;
const COOKIE = 'gp_admin';
const token = () => String(process.env.ADMIN_TOKEN || '').trim();
const sha = (s) => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

// The cookie holds an expiry time signed with ADMIN_TOKEN, so changing the token signs everyone out.
const sign = (expires) => crypto.createHmac('sha256', token()).update('golfpad-admin:' + expires).digest('hex');
function signedIn(req) {
  if (!token()) return false;
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=(\\d+)\\.([a-f0-9]{64})').exec(String(req.headers.cookie || ''));
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}
function cookie(req, value, maxAge) {
  const https = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  return COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (https ? '; Secure' : '');
}

// Ten wrong passwords per address per hour. Railway puts the real client last in X-Forwarded-For.
const fails = new Map();
const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || 'unknown';
const recentFails = (ip) => (fails.get(ip) || []).filter((t) => Date.now() - t < 3600 * 1000);

function page(res, status, body, headers) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' }, headers || {}));
  res.end(body);
}
const loginPage = (note) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Sign in</title>'
  + '<style>body{font:16px system-ui,sans-serif;background:#12301f;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0}form{display:grid;gap:10px;width:min(320px,90vw)}input,button{font:inherit;padding:11px;border-radius:8px;border:0}button{background:#e8531f;color:#fff;font-weight:700}</style></head><body>'
  + '<form method="post" action="/admin/login"><h1>Admin</h1>' + (note ? '<p>' + note + '</p>' : '')
  + '<input type="password" name="token" placeholder="Admin token" autocomplete="current-password" required autofocus><button>Sign in</button></form></body></html>';

function login(req, res) {
  const ip = clientIp(req);
  if (recentFails(ip).length >= 10) return page(res, 429, loginPage('Too many wrong tries. Wait an hour.'));
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 2000) req.destroy(); });
  req.on('end', () => {
    const given = (new URLSearchParams(body).get('token') || '').trim();
    if (!same(given, token())) {
      fails.set(ip, recentFails(ip).concat(Date.now()));
      return page(res, 401, loginPage('Wrong token.'));
    }
    const expires = String(Date.now() + SESSION_MS);
    res.writeHead(303, { Location: '/admin', 'Set-Cookie': cookie(req, expires + '.' + sign(expires), SESSION_MS / 1000), 'Cache-Control': 'no-store' });
    res.end();
  });
}

const server = http.createServer((req, res) => {
  try {
    const p = new URL(req.url, 'http://x').pathname;
    const read = req.method === 'GET' || req.method === 'HEAD';
    const forward = () => launcher.emit('request', req, res);

    if (read && (p === '/' || p === '/index.html')) return page(res, 200, fs.readFileSync(GAME), { 'Cache-Control': 'no-cache' });
    if (p === '/api/health') return forward();
    // Public: the platform account made on /admin/manage links to this icon.
    if (read && p === '/apple-touch-icon.png') { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }); return res.end(fs.readFileSync(ICON)); }
    // Public on purpose: wallets and launchpads read each coin's image and details from these.
    if (read && /^\/(metadata\/[a-f0-9]{16}\.json|images\/[a-f0-9]{16}\.png)$/.test(p)) return forward();

    const adminPage = p === '/admin' || p === '/admin/' || p === '/admin/manage' || p === '/admin/login';
    if (adminPage && !token()) return page(res, 503, loginPage('Admin is off. Set ADMIN_TOKEN on the server.'));
    if (p === '/admin/login' && req.method === 'POST') return login(req, res);
    if (!signedIn(req)) {
      if (adminPage && read) return page(res, 200, loginPage(''));
      res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      return res.end('Not found');
    }

    if (p === '/admin/logout' && req.method === 'POST') {
      res.writeHead(303, { Location: '/', 'Set-Cookie': cookie(req, '', 0) });
      return res.end();
    }
    if (p === '/admin/login') { res.writeHead(303, { Location: '/admin' }); return res.end(); }
    if (p === '/admin' || p === '/admin/') { req.url = '/'; return forward(); }
    if (p === '/admin/manage') { req.url = '/admin'; return forward(); }
    // The signed cookie already proves who this is, so the launcher's owner-only calls get the token added here.
    if (p.startsWith('/api/admin/')) req.headers.authorization = 'Bearer ' + token();
    return forward();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) { res.writeHead(500); res.end('Server error'); }
  }
});

if (require.main === module) server.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('golfpad listening'));
module.exports = server;
