// Stripe Checkout (card payments). Enabled when STRIPE_SECRET_KEY is set;
// a sk_test_ / rk_test_ key runs everything in the Stripe sandbox.
import Stripe from 'stripe';

let client: Stripe | null = null;
let clientKey = '';

function secretKey(): string {
  // Tolerate a key pasted into the hosting dashboard with quotes or stray whitespace.
  return (process.env.STRIPE_SECRET_KEY || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export function isStripeEnabled(): boolean {
  return secretKey().length > 0;
}

export function isStripeTestMode(): boolean {
  return /^(sk|rk)_test_/.test(secretKey());
}

export function getStripe(): Stripe {
  const key = secretKey();
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set.');
  if (!client || clientKey !== key) {
    client = new Stripe(key, { maxNetworkRetries: 1, timeout: 15_000 });
    clientKey = key;
  }
  return client;
}
