import crypto from 'node:crypto';
import type { Store, UserDoc } from '../store';
import type { Identity } from './oauth';
import { BLOCKLIST, isClean } from '../../src/engine/words/blocklist';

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

/** False for names containing a blocked word, including run together or disguised with digits. */
export function isAcceptableName(name: string): boolean {
  const deleet = name.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/\$/g, 's').replace(/@/g, 'a');
  const tokens = deleet.split(/[^a-z]+/).filter(Boolean);
  if (tokens.some(t => !isClean(t))) return false;
  const joined = tokens.join('');
  if (!isClean(joined)) return false;
  for (const w of BLOCKLIST) if (w.length >= 4 && joined.includes(w)) return false;
  return true;
}

const ADJ = ['Quiet', 'Swift', 'Clever', 'Bright', 'Calm', 'Brave', 'Lucky', 'Nimble', 'Steady', 'Sunny', 'Witty', 'Bold', 'Gentle', 'Keen', 'Merry', 'Noble', 'Plucky', 'Rapid', 'Sharp', 'Wise', 'Cosmic', 'Golden', 'Silver', 'Velvet', 'Amber', 'Indigo', 'Jade', 'Coral', 'Misty', 'Frosty'];
const NOUN = ['Falcon', 'Otter', 'Fox', 'Heron', 'Lynx', 'Panda', 'Raven', 'Tiger', 'Koala', 'Badger', 'Comet', 'Maple', 'Cedar', 'Pebble', 'River', 'Meadow', 'Puffin', 'Robin', 'Sparrow', 'Dolphin', 'Gecko', 'Bison', 'Owl', 'Wren', 'Ibex', 'Lotus', 'Cobalt', 'Quartz', 'Willow', 'Harbor'];

/** A friendly, anonymous default name. Never derived from the email address. */
export function generatedName(seed: string): string {
  const h = crypto.createHash('sha256').update(seed).digest();
  return `${ADJ[h[0] % ADJ.length]} ${NOUN[h[1] % NOUN.length]} ${10 + (h[2] % 90)}`;
}

function defaultNameFor(identity: Identity, id: string): string {
  const fromProvider = cleanDisplayName(identity.name ? identity.name.split(/\s+/)[0] : '');
  if (fromProvider && isAcceptableName(fromProvider)) return fromProvider;
  return generatedName(id);
}

/** Accounts made before generated names showed their email's local part. Replace those once. */
export function legacyEmailName(user: UserDoc): boolean {
  if (user.nameChosen) return false;
  const email = user.email || user.identities.find(i => i.email)?.email;
  if (!email) return false;
  const local = cleanDisplayName(email.split('@')[0]);
  return !!local && user.displayName === local.charAt(0).toUpperCase() + local.slice(1);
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
  const touch = (u: UserDoc) => ({ ...u, lastSignInAt: now, ...(legacyEmailName(u) ? { displayName: generatedName(u.id) } : {}) });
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
  const id = crypto.randomUUID();
  return store.createUser({
    id, email: verifiedEmail, identities: [storedIdentity(identity)],
    displayName: defaultNameFor(identity, id), createdAt: now, lastSignInAt: now,
  });
}

export function publicProfile(user: UserDoc | null) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || user.identities.find(i => i.email)?.email || null,
    displayName: user.displayName,
    nameChosen: !!user.nameChosen,
    friendCode: user.friendCode ?? null,
    providers: [...new Set(user.identities.map(i => i.provider))],
  };
}
