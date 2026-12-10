// Stripe Checkout (card payments). Enabled when STRIPE_SECRET_KEY is set;
// a sk_test_ / rk_test_ key runs everything in the Stripe sandbox.
import Stripe from 'stripe';

let client: Stripe | null = null;
let clientKey = '';

function secretKey(): string {
  // A key pasted into the hosting dashboard may carry quotes, line breaks or invisible
  // characters; any of these makes the Authorization header invalid (ERR_INVALID_CHAR).
  return (process.env.STRIPE_SECRET_KEY || '').replace(/[\s\p{Cc}\p{Cf}'"`«»“”‘’]/gu, '');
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
  if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(key)) {
    // Masked (sk_test_•••), look-alike letters or extra text: can't be repaired. Never log the key.
    throw Object.assign(
      new Error('STRIPE_SECRET_KEY is malformed: copy the full key from the Stripe dashboard again.'),
      { type: 'StripeKeyFormatError' }
    );
  }
  if (!client || clientKey !== key) {
    client = new Stripe(key, { maxNetworkRetries: 1, timeout: 15_000 });
    clientKey = key;
  }
  return client;
}
