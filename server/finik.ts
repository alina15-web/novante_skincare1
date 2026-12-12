// Finik acquiring (finik.kg) — QR / card payments in KGS.
// Spec: https://finik.kg/documentation/web-sdk/ (integration, webhooks, reference).
//
// Server-only configuration (never exposed to the browser, no VITE_ prefix):
//   FINIK_API_KEY       x-api-key issued in the Finik cabinet ("Ключи" → type WEB)
//   FINIK_PRIVATE_KEY   our RSA-2048 private key (PEM); its public half is registered with Finik
//   FINIK_ACCOUNT_ID    our Finik account (merchant) id — where the money is credited
//   FINIK_ENV           "beta" (test, no real money; default) or "prod"
//   FINIK_PUBLIC_KEY    optional: Finik's webhook public key, only if it differs from the built-in one
//
// Every request to Finik and every webhook from Finik is signed with SHA256withRSA over
// a canonical string (see canonicalString below). Finik signs webhooks with ONE key per
// environment for all merchants, so a valid signature alone doesn't prove the payment
// is ours: the webhook handler must also check data.accountId and the amount.
import crypto from 'node:crypto';

export type FinikEnv = 'beta' | 'prod';

const BASE_URL: Record<FinikEnv, string> = {
  beta: 'https://beta.api.acquiring.averspay.kg',
  prod: 'https://api.acquiring.averspay.kg',
};

// Finik's webhook-signing public keys, from https://finik.kg/documentation/web-sdk/reference/
// ("Публичные ключи").
const FINIK_PUBLIC_KEY: Record<FinikEnv, string> = {
  prod: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuF/PUmhMPPidcMxhZBPb
BSGJoSphmCI+h6ru8fG8guAlcPMVlhs+ThTjw2LHABvciwtpj51ebJ4EqhlySPyT
hqSfXI6Jp5dPGJNDguxfocohaz98wvT+WAF86DEglZ8dEsfoumojFUy5sTOBdHEu
g94B4BbrJvjmBa1YIx9Azse4HFlWhzZoYPgyQpArhokeHOHIN2QFzJqeriANO+wV
aUMta2AhRVZHbfyJ36XPhGO6A5FYQWgjzkI65cxZs5LaNFmRx6pjnhjIeVKKgF99
4OoYCzhuR9QmWkPl7tL4Kd68qa/xHLz0Psnuhm0CStWOYUu3J7ZpzRK8GoEXRcr8
tQIDAQAB
-----END PUBLIC KEY-----`,
  beta: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwlrlKz/8gLWd1ARWGA/8
o3a3Qy8G+hPifyqiPosiTY6nCHovANMIJXk6DH4qAqqZeLu8pLGxudkPbv8dSyG7
F9PZEAryMPzjoB/9P/F6g0W46K/FHDtwTM3YIVvstbEbL19m8yddv/xCT9JPPJTb
LsSTVZq5zCqvKzpupwlGS3Q3oPyLAYe+ZUn4Bx2J1WQrBu3b08fNaR3E8pAkCK27
JqFnP0eFfa817VCtyVKcFHb5ij/D0eUP519Qr/pgn+gsoG63W4pPHN/pKwQUUiAy
uLSHqL5S2yu1dffyMcMVi9E/Q2HCTcez5OvOllgOtkNYHSv9pnrMRuws3u87+hNT
ZwIDAQAB
-----END PUBLIC KEY-----`,
};

export interface FinikConfig {
  env: FinikEnv;
  apiKey: string;
  privateKey: string;
  accountId: string;
}

/** Strips whitespace / invisible characters / quotes that sneak in when pasting into a dashboard. */
function cleanToken(value: string | undefined): string {
  return (value || '').replace(/[\s\p{Cc}\p{Cf}'"`]/gu, '');
}

/** PEM from an env var: accepts real line breaks, literal "\n", or quotes around it. */
function cleanPem(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n').trim();
}

export function finikConfig(): FinikConfig | null {
  const apiKey = cleanToken(process.env.FINIK_API_KEY);
  const accountId = cleanToken(process.env.FINIK_ACCOUNT_ID);
  const privateKey = cleanPem(process.env.FINIK_PRIVATE_KEY);
  if (!apiKey || !accountId || !privateKey) return null;
  const env: FinikEnv = (process.env.FINIK_ENV || '').trim().toLowerCase() === 'prod' ? 'prod' : 'beta';
  return { env, apiKey, privateKey, accountId };
}

export function isFinikEnabled(): boolean {
  return finikConfig() !== null;
}

// ---- Signing (SHA256withRSA, base64) ----

export interface SignableRequest {
  httpMethod: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
  body?: unknown;
}

const uriEncode = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * Finik's canonical string, lines joined with "\n":
 *   1. lowercase HTTP method
 *   2. path (no query)
 *   3. "host" + every "x-api-*" header, lowercase names, sorted, "name:value" joined by "&"
 *   4. (only if there is a query) sorted "name=value" pairs, URI-encoded, joined by "&"
 *   5. JSON body with ONLY the top-level keys sorted (nested objects keep their order); "" if none
 */
export function canonicalString(req: SignableRequest): string {
  const lines: string[] = [req.httpMethod.toLowerCase(), req.path];

  const headerPairs: Array<[string, string]> = [];
  for (const [rawName, rawValue] of Object.entries(req.headers)) {
    const name = rawName.toLowerCase();
    if (name !== 'host' && !name.startsWith('x-api-')) continue;
    if (rawValue === undefined) continue;
    headerPairs.push([name, Array.isArray(rawValue) ? rawValue.join(',') : String(rawValue)]);
  }
  headerPairs.sort(([a], [b]) => a.localeCompare(b));
  lines.push(headerPairs.map(([n, v]) => `${n}:${v}`).join('&'));

  const query = req.queryStringParameters;
  if (query && Object.keys(query).length > 0) {
    lines.push(
      Object.keys(query)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => `${uriEncode(k)}=${uriEncode(query[k] ?? '')}`)
        .join('&')
    );
  }

  let body = '';
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      const obj = req.body as Record<string, unknown>;
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(obj).sort((a, b) => a.localeCompare(b))) sorted[key] = obj[key];
      body = JSON.stringify(sorted);
    } else {
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }
  }
  lines.push(body);
  return lines.join('\n');
}

export function signRequest(req: SignableRequest, privateKeyPem: string): string {
  return crypto.createSign('RSA-SHA256').update(canonicalString(req)).sign(privateKeyPem, 'base64');
}

export function verifySignature(req: SignableRequest, signature: string, publicKeyPem: string): boolean {
  try {
    return crypto
      .createVerify('RSA-SHA256')
      .update(canonicalString(req))
      .verify(publicKeyPem, signature.trim(), 'base64');
  } catch {
    return false;
  }
}

/** Finik's webhook key for the environment; FINIK_PUBLIC_KEY (server env) overrides it if Finik rotates keys. */
export function finikPublicKey(env: FinikEnv): string {
  return cleanPem(process.env.FINIK_PUBLIC_KEY) || FINIK_PUBLIC_KEY[env];
}

// ---- Create payment ----

export interface CreateFinikPaymentInput {
  paymentId: string; // our unique id (≤ 36 chars), echoed back in the webhook as fields.paymentId
  amountKgs: number;
  description: string;
  redirectUrl: string;
  webhookUrl: string;
  lang: 'ru' | 'ky' | 'en';
  merchantName: string;
}

/** Creates a Finik payment and returns the payment page URL (Finik answers 302 + Location). */
export async function createFinikPayment(cfg: FinikConfig, input: CreateFinikPaymentInput): Promise<string> {
  const baseUrl = BASE_URL[cfg.env];
  const path = '/v1/payment';
  const body = {
    Amount: input.amountKgs,
    CardType: 'FINIK_QR',
    PaymentId: input.paymentId,
    RedirectUrl: input.redirectUrl,
    Lang: input.lang,
    Data: {
      accountId: cfg.accountId,
      name_en: input.merchantName,
      webhookUrl: input.webhookUrl,
      description: input.description.slice(0, 200),
    },
  };
  const timestamp = String(Date.now());
  const headers = {
    Host: new URL(baseUrl).host,
    'x-api-key': cfg.apiKey,
    'x-api-timestamp': timestamp,
  };
  const signature = signRequest({ httpMethod: 'POST', path, headers, body }, cfg.privateKey);

  const res = await fetch(baseUrl + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': cfg.apiKey,
      'x-api-timestamp': timestamp,
      signature,
    },
    // Same serialization as the signed body (top-level keys sorted).
    body: canonicalString({ httpMethod: 'POST', path, headers: {}, body }).split('\n').pop(),
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });

  const location = res.headers.get('location');
  if ((res.status === 301 || res.status === 302 || res.status === 303) && location) return location;

  let detail = '';
  try {
    const data = (await res.json()) as { ErrorMessage?: string; errorMessage?: string };
    detail = data.ErrorMessage || data.errorMessage || '';
  } catch {
    /* not JSON */
  }
  throw new Error(`Finik create payment failed: HTTP ${res.status}${detail ? ` — ${detail}` : ''}`);
}
