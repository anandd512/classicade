import crypto from 'node:crypto';
import type { Store, UserDoc } from '../store';
import type { Identity } from './oauth';

export class AccountConflictError extends Error {}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  // Deliberately loose: the real check is whether the emailed code arrives.
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** Display names appear on public leaderboards and in duel rooms. */
export function cleanDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>"'&\u0000-\u001f]/g, '').replace(/\s+/g, ' ').slice(0, 20).trim();
}

function defaultNameFor(identity: Identity): string {
  const fromProvider = cleanDisplayName(identity.name ? identity.name.split(/\s+/)[0] : '');
  if (fromProvider) return fromProvider;
  const local = identity.email ? cleanDisplayName(identity.email.split('@')[0]) : '';
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : 'Player';
}

const storedIdentity = (i: Identity) => ({ provider: i.provider, subject: i.subject, email: i.email });

/**
 * Resolves a sign-in to an account, creating one on first sign-in.
 * 1. Same provider + subject seen before: that account.
 * 2. Otherwise, if the provider *verified* the email and an account has that email: link.
 * 3. Otherwise: a new account.
 * An unverified email is never used to link, never stored as the account's email, and can't
 * create an account that collides with an existing address (no squatting or takeover).
 */
export async function findOrCreateUser(store: Store, identity: Identity, now = new Date().toISOString()): Promise<UserDoc> {
  const touch = (u: UserDoc) => ({ ...u, lastSignInAt: now });
  const known = await store.findUserByIdentity(identity.provider, identity.subject);
  if (known) return (await store.updateUser(known.id, touch)) || known;

  const verifiedEmail = identity.emailVerified ? identity.email : null;
  if (verifiedEmail) {
    const byEmail = await store.findUserByEmail(verifiedEmail);
    if (byEmail) {
      return (await store.updateUser(byEmail.id, u => touch({ ...u, identities: [...u.identities, storedIdentity(identity)] }))) || byEmail;
    }
  } else if (identity.email && (await store.findUserByEmail(identity.email))) {
    throw new AccountConflictError(`An account already uses ${identity.email}. Sign in with an email code for that address instead.`);
  }
  return store.createUser({
    id: crypto.randomUUID(), email: verifiedEmail, identities: [storedIdentity(identity)],
    displayName: defaultNameFor(identity), createdAt: now, lastSignInAt: now,
  });
}

export function publicProfile(user: UserDoc | null) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || user.identities.find(i => i.email)?.email || null,
    displayName: user.displayName,
    providers: [...new Set(user.identities.map(i => i.provider))],
  };
}
