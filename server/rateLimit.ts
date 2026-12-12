// Request limits kept in the database (Turso), so they hold across all serverless instances.
// Fixed windows: a counter per (bucket, key, window). Old rows are pruned now and then.
// If the database cannot be reached the request is allowed (a shop must not stop selling
// because the counter is down); the error is logged.
import type { Client } from '@libsql/client';
import type { Request } from 'express';
import { getProductClient } from './db.js';

export interface Limit {
  /** Most requests allowed per window. */
  max: number;
  windowMs: number;
}

let schemaReady: Promise<void> | null = null;

function ensureSchema(client: Client): Promise<void> {
  schemaReady ??= client
    .execute(
      `CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL,
        count INTEGER NOT NULL
      ) WITHOUT ROWID`
    )
    .then(() => undefined)
    .catch((err) => {
      schemaReady = null;
      throw err;
    });
  return schemaReady;
}

/** The caller's address. On Vercel x-real-ip / x-forwarded-for are set by the platform. */
export function clientAddress(req: Request): string {
  const real = String(req.get('x-real-ip') || '').trim();
  if (real) return real.slice(0, 64);
  const fwd = String(req.get('x-forwarded-for') || '').split(',')[0].trim();
  return (fwd || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

const windowOf = (limit: Limit, now: number) => Math.floor(now / limit.windowMs) * limit.windowMs;

async function client(): Promise<Client> {
  const c = await getProductClient();
  await ensureSchema(c);
  return c;
}

/**
 * Counts one request and says whether it is still within the limit.
 * Returns seconds to wait (0 = allowed).
 */
export async function hit(bucket: string, key: string, limit: Limit, now = Date.now()): Promise<number> {
  try {
    const c = await client();
    const start = windowOf(limit, now);
    const res = await c.execute({
      sql: `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
            ON CONFLICT(key) DO UPDATE SET
              count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
              window_start = excluded.window_start
            RETURNING count`,
      args: [`${bucket}:${key}`, start],
    });
    if (Math.random() < 0.02) {
      void c
        .execute({ sql: 'DELETE FROM rate_limits WHERE window_start < ?', args: [now - 2 * 24 * 3600 * 1000] })
        .catch(() => undefined);
    }
    const count = Number(res.rows[0]?.count ?? 0);
    return count > limit.max ? Math.max(1, Math.ceil((start + limit.windowMs - now) / 1000)) : 0;
  } catch (err) {
    console.error('Rate limit unavailable:', err instanceof Error ? err.message : err);
    return 0;
  }
}

/** Seconds to wait if the limit is already used up (does not count this request). */
export async function peek(bucket: string, key: string, limit: Limit, now = Date.now()): Promise<number> {
  try {
    const c = await client();
    const start = windowOf(limit, now);
    const res = await c.execute({
      sql: 'SELECT count FROM rate_limits WHERE key = ? AND window_start = ?',
      args: [`${bucket}:${key}`, start],
    });
    const count = Number(res.rows[0]?.count ?? 0);
    return count >= limit.max ? Math.max(1, Math.ceil((start + limit.windowMs - now) / 1000)) : 0;
  } catch (err) {
    console.error('Rate limit unavailable:', err instanceof Error ? err.message : err);
    return 0;
  }
}

/** Forgets a counter (e.g. failed logins after a successful one). */
export async function reset(bucket: string, key: string): Promise<void> {
  try {
    const c = await client();
    await c.execute({ sql: 'DELETE FROM rate_limits WHERE key = ?', args: [`${bucket}:${key}`] });
  } catch {
    /* not important */
  }
}

/** Checks several limits; counts the request in all of them. Returns the longest wait (0 = allowed). */
export async function hitAll(checks: Array<{ bucket: string; key: string; limit: Limit }>): Promise<number> {
  const waits = await Promise.all(checks.map((c) => hit(c.bucket, c.key, c.limit)));
  return Math.max(0, ...waits);
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

/** Limits used by the shop. */
export const LIMITS = {
  // Orders (cash, card, Finik together) — keeps bots from flooding the Telegram chat.
  orderPerIp: { max: 5, windowMs: 10 * MIN },
  orderPerIpDay: { max: 20, windowMs: 24 * HOUR },
  orderPerPhone: { max: 3, windowMs: HOUR },
  // Telegram "new order" messages for the whole shop. Beyond this the orders are still taken
  // and shown in /admin, only the chat stops being flooded (one warning is sent instead).
  telegramNewOrders: { max: 30, windowMs: 10 * MIN },
  reviewPerIp: { max: 5, windowMs: HOUR },
  aiPerIp: { max: 30, windowMs: 10 * MIN },
  aiPerIpDay: { max: 200, windowMs: 24 * HOUR },
  loginFailPerIp: { max: 8, windowMs: 15 * MIN },
} satisfies Record<string, Limit>;
