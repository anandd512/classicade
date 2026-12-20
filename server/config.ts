import crypto from 'node:crypto';

// App Service always sets WEBSITE_SITE_NAME, so a deploy counts as production even
// if NODE_ENV was never configured there.
export const isProduction = Boolean(process.env.WEBSITE_SITE_NAME) || process.env.NODE_ENV === 'production';

let devSigningKey: string | null = null;

/** HMAC key for session cookies, OAuth state, stored code hashes and daily start tokens.
 * Locally a random per-process key keeps `npm run dev` working with zero setup (sessions
 * reset on restart). In production it must be configured, or sign-in stays off. */
export function signingKey(): string {
  const key = process.env.AUTH_SIGNING_KEY;
  if (key) return key;
  if (isProduction) throw new Error('AUTH_SIGNING_KEY is not configured');
  if (!devSigningKey) {
    devSigningKey = crypto.randomBytes(32).toString('base64');
    console.warn('[auth] AUTH_SIGNING_KEY not set: using a temporary key, sessions reset on restart');
  }
  return devSigningKey;
}

const has = (...names: string[]) => names.every(n => Boolean(process.env[n]));

export interface AuthConfig { enabled: boolean; email: boolean; microsoft: boolean }

/** Which sign-in methods are usable right now. In production every piece must really be
 * configured; locally they fall back to in-memory storage and console-logged codes. */
export function authConfig(): AuthConfig {
  const storeReady = has('COSMOS_CONNECTION_STRING') || !isProduction;
  const keyReady = has('AUTH_SIGNING_KEY') || !isProduction;
  const enabled = storeReady && keyReady;
  return {
    enabled,
    email: enabled && (has('ACS_CONNECTION_STRING', 'ACS_SENDER_ADDRESS') || !isProduction),
    microsoft: enabled && has('MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'),
  };
}
