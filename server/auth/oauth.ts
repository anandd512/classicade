/**
 * Microsoft sign-in (personal and work/school accounts), authorization-code flow with PKCE.
 * The server exchanges the code with a client secret that only lives in app settings. The
 * ID token comes straight from the token endpoint over TLS, so per OIDC Core §3.1.3.7 (6)
 * its issuer is established by TLS; issuer, audience and expiry are still checked.
 */
import crypto from 'node:crypto';

// Microsoft's fixed tenant id for personal (outlook.com / hotmail / live) accounts, whose
// addresses Microsoft verifies itself. Work/school tenants can put any address in `email`
// unless they've proven the domain (`xms_edov`).
const MICROSOFT_CONSUMER_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';
const AUTHORIZE_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
const TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const SCOPE = 'openid email profile';

export class OAuthError extends Error {}

export interface Identity { provider: 'email' | 'microsoft'; subject: string; email: string | null; emailVerified: boolean; name: string | null }

export const isOAuthProvider = (v: unknown): v is 'microsoft' => v === 'microsoft';

export function newFlowSecrets() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('base64url');
  return { verifier, challenge, state };
}

export function authorizeUrl({ callbackUrl, state, challenge }: { callbackUrl: string; state: string; challenge: string }) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', process.env.MICROSOFT_CLIENT_ID!);
  url.searchParams.set('redirect_uri', callbackUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPE);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('response_mode', 'query');
  return url.toString();
}

function decodeJwtPayload(token: unknown): Record<string, unknown> {
  const part = typeof token === 'string' ? token.split('.')[1] : null;
  if (!part) throw new OAuthError('The sign-in provider returned a malformed token');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf-8'));
}

/** Validates ID token claims and turns them into a sign-in identity (testable offline). */
export function identityFromClaims(claims: Record<string, unknown>, clientId: string, now = Math.floor(Date.now() / 1000)): Identity {
  if (claims.aud !== clientId || typeof claims.exp !== 'number' || claims.exp < now - 60) throw new OAuthError('The sign-in token failed validation');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new OAuthError('The sign-in token has no subject');
  const tid = typeof claims.tid === 'string' ? claims.tid : '';
  if (claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) throw new OAuthError('The sign-in token failed validation');
  const rawEmail = typeof claims.email === 'string'
    ? claims.email
    : typeof claims.preferred_username === 'string' && claims.preferred_username.includes('@') ? claims.preferred_username : null;
  const email = rawEmail ? rawEmail.trim().toLowerCase() : null;
  const edov = claims.xms_edov === true || claims.xms_edov === 'true' || claims.xms_edov === 1;
  const name = [claims.given_name, claims.name].find((v): v is string => typeof v === 'string' && !!v.trim())?.trim() ?? null;
  return {
    provider: 'microsoft',
    subject: claims.sub, // pairwise per app registration, and stable
    email,
    emailVerified: Boolean(email) && typeof claims.email === 'string' && (tid === MICROSOFT_CONSUMER_TENANT || edov),
    name,
  };
}

export async function exchangeCode({ code, callbackUrl, verifier }: { code: string; callbackUrl: string; verifier: string }): Promise<Identity> {
  const clientId = process.env.MICROSOFT_CLIENT_ID!;
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, redirect_uri: callbackUrl, client_id: clientId,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!, code_verifier: verifier, scope: SCOPE,
    }),
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, string>;
  if (!response.ok || !json.id_token) {
    console.error('[auth] microsoft token exchange failed:', json.error, json.error_description);
    throw new OAuthError('Microsoft rejected the sign-in. Please try again.');
  }
  return identityFromClaims(decodeJwtPayload(json.id_token), clientId);
}
