// Admin protection on the real Express app, with a fresh throw-away database file.
// Run: node --import tsx --test server/adminAuth.test.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

const PASSWORD = `test-${crypto.randomBytes(9).toString('hex')}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novante-auth-'));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, 'test.db').split(path.sep).join('/')}`;
process.env.SERVERLESS_RUNTIME = '1'; // do not start the dev server on port 3000
process.env.ADMIN_PASSWORD = PASSWORD;
process.env.SESSION_SECRET = 'unit-test-session-secret-0123456789';

const { createApp } = await import('../server.js');

let base = '';
let server: import('node:http').Server;

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
  setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref?.();
});

const req = (path: string, init: RequestInit = {}) => fetch(base + path, { redirect: 'manual', ...init });
const login = (password: string, ip = '10.0.0.1') =>
  req('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ password }),
  });
const cookieOf = (res: Response) => (res.headers.get('set-cookie') || '').split(';')[0];

test('admin API is closed without a session', async () => {
  for (const [method, path] of [
    ['GET', '/api/admin/dashboard'],
    ['GET', '/api/admin/products'],
    ['GET', '/api/admin/products/export'],
    ['POST', '/api/admin/products/import'],
    ['POST', '/api/admin/products'],
    ['PUT', '/api/admin/settings'],
  ] as const) {
    const res = await req(path, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : '{}' });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
  const status = await (await req('/api/admin/auth-status')).json();
  assert.deepEqual(status, { configured: true, authenticated: false });
});

test('wrong password is refused; the right one sets a 7-day HttpOnly cookie', async () => {
  assert.equal((await login('wrong')).status, 401);
  const res = await login(PASSWORD);
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') || '';
  assert.match(setCookie, /^novante_admin=[^;]+/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  assert.match(setCookie, /Max-Age=604800/);
  assert.match(setCookie, /Path=\//);
  assert.ok(!setCookie.includes(PASSWORD));
  const body = await res.json();
  assert.deepEqual(body, { ok: true }); // no token in the response body

  const cookie = cookieOf(res);
  assert.equal((await req('/api/admin/dashboard', { headers: { cookie } })).status, 200);
  assert.deepEqual(await (await req('/api/admin/auth-status', { headers: { cookie } })).json(), {
    configured: true,
    authenticated: true,
  });
});

test('a tampered or foreign session and cross-site posts are refused', async () => {
  const cookie = cookieOf(await login(PASSWORD));
  const [payload, sig] = cookie.split('=')[1].split('.');
  const longer = Buffer.from(JSON.stringify({ role: 'admin', exp: Date.now() + 9e12 })).toString('base64url');
  assert.equal((await req('/api/admin/dashboard', { headers: { cookie: `novante_admin=${longer}.${sig}` } })).status, 401);
  assert.equal((await req('/api/admin/dashboard', { headers: { cookie: `novante_admin=${payload}.x${sig}` } })).status, 401);
  assert.equal((await req('/api/admin/dashboard', { headers: { authorization: `Bearer ${payload}.${sig}` } })).status, 401);

  const cross = await req('/api/admin/settings', {
    method: 'PUT',
    headers: { cookie, 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: '{}',
  });
  assert.equal(cross.status, 403);
});

test('changing ADMIN_PASSWORD signs every session out', async () => {
  const cookie = cookieOf(await login(PASSWORD));
  process.env.ADMIN_PASSWORD = `${PASSWORD}-new`;
  try {
    assert.equal((await req('/api/admin/dashboard', { headers: { cookie } })).status, 401);
  } finally {
    process.env.ADMIN_PASSWORD = PASSWORD;
  }
});

test('logout clears the cookie', async () => {
  const res = await req('/api/admin/logout', { method: 'POST' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie') || '', /^novante_admin=;.*Max-Age=0/);
});

test('too many wrong passwords from one address are throttled', async () => {
  const ip = `10.9.${crypto.randomInt(250)}.${crypto.randomInt(250)}`;
  for (let i = 0; i < 8; i++) assert.equal((await login('nope', ip)).status, 401);
  assert.equal((await login(PASSWORD, ip)).status, 429);
  assert.equal((await login(PASSWORD, `10.8.${crypto.randomInt(250)}.1`)).status, 200);
});

test('without ADMIN_PASSWORD nobody can sign in', async () => {
  delete process.env.ADMIN_PASSWORD;
  try {
    assert.equal((await login('anything', '10.1.1.1')).status, 503);
    assert.deepEqual(await (await req('/api/admin/auth-status')).json(), { configured: false, authenticated: false });
  } finally {
    process.env.ADMIN_PASSWORD = PASSWORD;
  }
});
