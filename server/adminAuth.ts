// Admin sign-in: the password comes only from the ADMIN_PASSWORD environment variable;
// a successful sign-in sets a signed HttpOnly cookie valid for 7 days.
//
//   ADMIN_PASSWORD  required; without it the admin panel cannot be opened at all
//   SESSION_SECRET  optional extra key for signing sessions (16+ characters)
//
// Changing ADMIN_PASSWORD (or SESSION_SECRET) signs every admin out.
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const ADMIN_COOKIE = 'novante_admin';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function adminPassword(): string | null {
  const p = process.env.ADMIN_PASSWORD?.trim();
  return p ? p : null;
}

function signingKey(password: string): Buffer {
  const secret = process.env.SESSION_SECRET?.trim() || '';
  return crypto.createHash('sha256').update(`novante-admin-session\0${secret}\0${password}`).digest();
}

const sign = (key: Buffer, data: string) => crypto.createHmac('sha256', key).update(data).digest('base64url');

export function createSessionToken(now = Date.now()): string | null {
  const password = adminPassword();
  if (!password) return null;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: now + SESSION_TTL_MS })).toString('base64url');
  return `${payload}.${sign(signingKey(password), payload)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  const password = adminPassword();
  if (!password || !token) return false;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return false;
  const expected = Buffer.from(sign(signingKey(password), payload));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return data.role === 'admin' && typeof data.exp === 'number' && data.exp > now;
  } catch {
    return false;
  }
}

/** Constant-time comparison that does not reveal the password length. */
export function passwordMatches(input: string): boolean {
  const password = adminPassword();
  if (!password || !input) return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(password).digest();
  return crypto.timingSafeEqual(a, b);
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function isHttps(req: Request): boolean {
  const proto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function cookieHeader(req: Request, value: string, maxAgeSeconds: number): string {
  return [
    `${ADMIN_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Strict',
    ...(isHttps(req) ? ['Secure'] : []),
  ].join('; ');
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.setHeader('Set-Cookie', cookieHeader(req, token, Math.floor(SESSION_TTL_MS / 1000)));
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', cookieHeader(req, '', 0));
}

export function isAdminRequest(req: Request): boolean {
  return verifySessionToken(readCookie(req, ADMIN_COOKIE));
}

/** Requests that change data must come from this site's own pages (no cross-site posts). */
function sameOrigin(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  const origin = req.get('origin');
  if (!origin) return true; // non-browser client; the SameSite=Strict cookie is the guard
  try {
    const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdminRequest(req)) {
    res.status(401).json({ error: 'Требуется вход администратора.' });
    return;
  }
  if (!sameOrigin(req)) {
    res.status(403).json({ error: 'Запрос отклонён.' });
    return;
  }
  next();
}

/** Paths under /api/admin that work without a session (everything else needs one). */
export const PUBLIC_ADMIN_PATHS = new Set(['/auth-status', '/login', '/logout']);

/**
 * Guard for the whole /api/admin area (mounted on '/api/admin'), on top of requireAdmin on
 * each route: a route added later without requireAdmin is still closed.
 */
export function adminAreaGuard(req: Request, res: Response, next: NextFunction): void {
  if (PUBLIC_ADMIN_PATHS.has(req.path)) {
    next();
    return;
  }
  requireAdmin(req, res, next);
}
