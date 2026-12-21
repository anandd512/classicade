/**
 * Persistence. Production: Azure Cosmos DB (serverless), database `classicade`:
 *   users     /id   { id, email, identities[], displayName, createdAt, lastSignInAt }
 *   codes     /id   pending sign-in codes; every doc sets its own `ttl` (container defaultTtl -1)
 *   results   /day  one doc per (day, game, user): a submitted daily solve
 *   standings /id   all-time points per user, folded in as each day is finalised
 *   meta      /id   bookkeeping (which days have been finalised)
 *   progress  /id   one doc per user: Classic, Practice, achievements and saved games (cross-device sync)
 * Containers are created on first use if infra/main.bicep hasn't made them.
 *
 * Local development (no COSMOS_CONNECTION_STRING): an in-memory store with the same
 * interface. Data vanishes on restart, which is fine for trying things out.
 */

export interface IdentityRef { provider: string; subject: string; email: string | null }
export interface UserDoc {
  id: string; email: string | null; identities: IdentityRef[]; displayName: string;
  createdAt: string; lastSignInAt: string; _etag?: string;
  /** Set once the player picks their own name (generated names may be replaced). */
  nameChosen?: boolean;
  /** Short shareable code for friend links, and the accounts this player follows. */
  friendCode?: string; friends?: string[];
}
export interface CodeDoc {
  id: string; codeHash: string | null; attempts: number; issuedAt: number; expiresAt: number;
  windowStart: number; sends: number; ttl: number;
}
export interface ResultDoc {
  id: string; day: string; game: string; userId: string; name: string;
  time: number; hints: number; mistakes: number; adjusted: number; ranked: boolean; at: number;
  /** Kept but never ranked: the move trace didn't look like a person playing. */
  flagged?: boolean;
}
export interface StandingDoc {
  id: string; name: string; points: Record<string, number>; wins: Record<string, number>;
  solves: Record<string, number>; total: number; _etag?: string;
}
export interface MetaDoc { id: string; value?: string; at: number }
export interface ProgressDoc { id: string; data: unknown; updatedAt: number; _etag?: string }

export interface Store {
  getUser(id: string): Promise<UserDoc | null>;
  findUserByIdentity(provider: string, subject: string): Promise<UserDoc | null>;
  findUserByEmail(email: string): Promise<UserDoc | null>;
  findUserByFriendCode(code: string): Promise<UserDoc | null>;
  createUser(user: UserDoc): Promise<UserDoc>;
  updateUser(id: string, mutate: (u: UserDoc) => UserDoc): Promise<UserDoc | null>;
  deleteUser(id: string): Promise<void>;
  getCode(id: string): Promise<CodeDoc | null>;
  putCode(doc: CodeDoc): Promise<void>;
  /** Creates the result; false if this user already has one for that day and game. */
  createResult(doc: ResultDoc): Promise<boolean>;
  getResult(day: string, id: string): Promise<ResultDoc | null>;
  listResults(day: string, game?: string): Promise<ResultDoc[]>;
  listUserResults(userId: string, sinceDay: string): Promise<ResultDoc[]>;
  deleteUserResults(userId: string): Promise<void>;
  getStanding(id: string): Promise<StandingDoc | null>;
  updateStanding(id: string, mutate: (s: StandingDoc | null) => StandingDoc): Promise<StandingDoc>;
  deleteStanding(id: string): Promise<void>;
  topStandings(field: string, limit: number): Promise<StandingDoc[]>;
  /** Atomically claims a meta id; false if it already existed. */
  claimMeta(id: string): Promise<boolean>;
  getMeta(id: string): Promise<MetaDoc | null>;
  putMeta(doc: MetaDoc): Promise<void>;
  getProgress(userId: string): Promise<ProgressDoc | null>;
  /** Read-modify-write with optimistic concurrency (two devices may sync at once). */
  updateProgress(userId: string, mutate: (cur: ProgressDoc | null) => ProgressDoc): Promise<ProgressDoc>;
  deleteProgress(userId: string): Promise<void>;
}

const MAX_UPDATE_RETRIES = 5;
const clone = <T>(v: T): T => (v == null ? v : structuredClone(v));
const strip = <T extends object>(doc: T): T => {
  const out = { ...doc } as Record<string, unknown>;
  for (const k of Object.keys(out)) if (k.startsWith('_') && k !== '_etag') delete out[k];
  return out as T;
};
/** Cosmos can't ORDER BY arbitrary user input; only these fields are sortable. */
const SORT_FIELDS = new Set(['total', ...['sudoku', 'crowns', 'minesweeper', 'kakuro', 'nonogram', 'hunch', 'morph', 'crossword', 'tiles'].map(g => `points.${g}`)]);
const fieldValue = (s: StandingDoc, field: string) => (field === 'total' ? s.total : s.points[field.split('.')[1]] ?? 0);

export async function createCosmosStore(connectionString: string, databaseId = 'classicade'): Promise<Store> {
  const { CosmosClient } = await import('@azure/cosmos');
  const client = new CosmosClient(connectionString);
  type C = ReturnType<ReturnType<typeof client.database>['container']>;
  let ready: Promise<Record<'users' | 'codes' | 'results' | 'standings' | 'meta' | 'progress', C>> | null = null;

  function containers() {
    if (!ready) {
      ready = (async () => {
        const { database } = await client.databases.createIfNotExists({ id: databaseId });
        const make = (id: string, pk: string, extra: object = {}) =>
          database.containers.createIfNotExists({ id, partitionKey: { paths: [pk] }, ...extra }).then(r => r.container);
        const [users, codes, results, standings, meta, progress] = await Promise.all([
          make('users', '/id'), make('codes', '/id', { defaultTtl: -1 }), make('results', '/day'), make('standings', '/id'), make('meta', '/id'), make('progress', '/id'),
        ]);
        return { users, codes, results, standings, meta, progress };
      })().catch(err => { ready = null; throw err; });
    }
    return ready;
  }

  async function readItem<T>(container: C, id: string, pk = id): Promise<T | null> {
    try {
      const { resource } = await container.item(id, pk).read();
      return (resource as T) || null;
    } catch (err) {
      if ((err as { code?: number }).code === 404) return null;
      throw err;
    }
  }
  async function query<T>(container: C, q: string, parameters: { name: string; value: string | number }[] = []): Promise<T[]> {
    const { resources } = await container.items.query({ query: q, parameters }).fetchAll();
    return resources as T[];
  }
  async function updateWithEtag<T extends { _etag?: string }>(container: C, id: string, mutate: (cur: T | null) => T | null): Promise<T | null> {
    for (let attempt = 0; attempt < MAX_UPDATE_RETRIES; attempt++) {
      const current = await readItem<T>(container, id);
      const next = mutate(clone(current));
      if (!next) return null;
      try {
        if (!current) { const { resource } = await container.items.create(strip(next)); return resource as unknown as T; }
        const { resource } = await container.item(id, id).replace(strip(next), { accessCondition: { type: 'IfMatch', condition: current._etag! } });
        return resource as unknown as T;
      } catch (err) {
        const code = (err as { code?: number }).code;
        if (code !== 412 && code !== 409) throw err; // someone else wrote first: re-read and retry
      }
    }
    throw new Error(`Could not update ${id}: too much contention`);
  }

  return {
    async getUser(id) { const { users } = await containers(); return readItem<UserDoc>(users, id); },
    async findUserByIdentity(provider, subject) {
      const { users } = await containers();
      return (await query<UserDoc>(users, 'SELECT * FROM c WHERE ARRAY_CONTAINS(c.identities, { "provider": @p, "subject": @s }, true)', [{ name: '@p', value: provider }, { name: '@s', value: subject }]))[0] ?? null;
    },
    async findUserByEmail(email) {
      const { users } = await containers();
      return (await query<UserDoc>(users, 'SELECT * FROM c WHERE c.email = @e', [{ name: '@e', value: email }]))[0] ?? null;
    },
    async findUserByFriendCode(code) {
      const { users } = await containers();
      return (await query<UserDoc>(users, 'SELECT * FROM c WHERE c.friendCode = @c', [{ name: '@c', value: code }]))[0] ?? null;
    },
    async createUser(user) { const { users } = await containers(); await users.items.create(user); return user; },
    async updateUser(id, mutate) { const { users } = await containers(); return updateWithEtag<UserDoc>(users, id, cur => (cur ? mutate(cur) : null)); },
    async deleteUser(id) {
      const { users } = await containers();
      try { await users.item(id, id).delete(); } catch (err) { if ((err as { code?: number }).code !== 404) throw err; }
    },
    async getCode(id) { const { codes } = await containers(); return readItem<CodeDoc>(codes, id); },
    async putCode(doc) { const { codes } = await containers(); await codes.items.upsert(doc); },
    async createResult(doc) {
      const { results } = await containers();
      try { await results.items.create(doc); return true; } catch (err) { if ((err as { code?: number }).code === 409) return false; throw err; }
    },
    async getResult(day, id) { const { results } = await containers(); return readItem<ResultDoc>(results, id, day); },
    async listResults(day, game) {
      const { results } = await containers();
      return game
        ? query<ResultDoc>(results, 'SELECT * FROM c WHERE c.day = @d AND c.game = @g', [{ name: '@d', value: day }, { name: '@g', value: game }])
        : query<ResultDoc>(results, 'SELECT * FROM c WHERE c.day = @d', [{ name: '@d', value: day }]);
    },
    async listUserResults(userId, sinceDay) {
      const { results } = await containers();
      return query<ResultDoc>(results, 'SELECT * FROM c WHERE c.userId = @u AND c.day >= @s', [{ name: '@u', value: userId }, { name: '@s', value: sinceDay }]);
    },
    async deleteUserResults(userId) {
      const { results } = await containers();
      for (const r of await query<ResultDoc>(results, 'SELECT c.id, c.day FROM c WHERE c.userId = @u', [{ name: '@u', value: userId }])) {
        await results.item(r.id, r.day).delete().catch(() => undefined);
      }
    },
    async getStanding(id) { const { standings } = await containers(); return readItem<StandingDoc>(standings, id); },
    async updateStanding(id, mutate) { const { standings } = await containers(); return (await updateWithEtag<StandingDoc>(standings, id, mutate))!; },
    async deleteStanding(id) {
      const { standings } = await containers();
      try { await standings.item(id, id).delete(); } catch (err) { if ((err as { code?: number }).code !== 404) throw err; }
    },
    async topStandings(field, limit) {
      if (!SORT_FIELDS.has(field)) throw new Error('bad sort field');
      const { standings } = await containers();
      const path = field === 'total' ? 'c.total' : `c.points.${field.split('.')[1]}`;
      return query<StandingDoc>(standings, `SELECT TOP @n * FROM c WHERE IS_DEFINED(${path}) AND ${path} > 0 ORDER BY ${path} DESC`, [{ name: '@n', value: limit }]);
    },
    async claimMeta(id) {
      const { meta } = await containers();
      try { await meta.items.create({ id, at: Date.now() }); return true; } catch (err) { if ((err as { code?: number }).code === 409) return false; throw err; }
    },
    async getMeta(id) { const { meta } = await containers(); return readItem<MetaDoc>(meta, id); },
    async putMeta(doc) { const { meta } = await containers(); await meta.items.upsert(doc); },
    async getProgress(id) { const { progress } = await containers(); return readItem<ProgressDoc>(progress, id); },
    async updateProgress(id, mutate) { const { progress } = await containers(); return (await updateWithEtag<ProgressDoc>(progress, id, mutate))!; },
    async deleteProgress(id) {
      const { progress } = await containers();
      try { await progress.item(id, id).delete(); } catch (err) { if ((err as { code?: number }).code !== 404) throw err; }
    },
  };
}

export function createMemoryStore(): Store {
  const users = new Map<string, UserDoc>();
  const codes = new Map<string, { doc: CodeDoc; expiresAtMs: number }>();
  const results = new Map<string, ResultDoc>();
  const standings = new Map<string, StandingDoc>();
  const meta = new Map<string, MetaDoc>();
  const progress = new Map<string, ProgressDoc>();
  return {
    async getUser(id) { return clone(users.get(id) ?? null); },
    async findUserByIdentity(provider, subject) {
      for (const u of users.values()) if (u.identities.some(i => i.provider === provider && i.subject === subject)) return clone(u);
      return null;
    },
    async findUserByEmail(email) { for (const u of users.values()) if (u.email === email) return clone(u); return null; },
    async findUserByFriendCode(code) { for (const u of users.values()) if (u.friendCode === code) return clone(u); return null; },
    async createUser(user) { users.set(user.id, clone(user)); return clone(user); },
    async updateUser(id, mutate) {
      const cur = users.get(id);
      if (!cur) return null;
      const next = mutate(clone(cur));
      users.set(id, clone(next));
      return clone(next);
    },
    async deleteUser(id) { users.delete(id); },
    async getCode(id) {
      const e = codes.get(id);
      if (!e) return null;
      if (e.expiresAtMs <= Date.now()) { codes.delete(id); return null; }
      return clone(e.doc);
    },
    async putCode(doc) { codes.set(doc.id, { doc: clone(doc), expiresAtMs: Date.now() + doc.ttl * 1000 }); },
    async createResult(doc) { if (results.has(doc.id)) return false; results.set(doc.id, clone(doc)); return true; },
    async getResult(_day, id) { return clone(results.get(id) ?? null); },
    async listResults(day, game) { return [...results.values()].filter(r => r.day === day && (!game || r.game === game)).map(clone); },
    async listUserResults(userId, sinceDay) { return [...results.values()].filter(r => r.userId === userId && r.day >= sinceDay).map(clone); },
    async deleteUserResults(userId) { for (const [k, r] of results) if (r.userId === userId) results.delete(k); },
    async getStanding(id) { return clone(standings.get(id) ?? null); },
    async updateStanding(id, mutate) { const next = mutate(clone(standings.get(id) ?? null)); standings.set(id, clone(next)); return clone(next); },
    async deleteStanding(id) { standings.delete(id); },
    async topStandings(field, limit) {
      if (!SORT_FIELDS.has(field)) throw new Error('bad sort field');
      return [...standings.values()].filter(s => fieldValue(s, field) > 0).sort((a, b) => fieldValue(b, field) - fieldValue(a, field)).slice(0, limit).map(clone);
    },
    async claimMeta(id) { if (meta.has(id)) return false; meta.set(id, { id, at: Date.now() }); return true; },
    async getMeta(id) { return clone(meta.get(id) ?? null); },
    async putMeta(doc) { meta.set(doc.id, clone(doc)); },
    async getProgress(id) { return clone(progress.get(id) ?? null); },
    async updateProgress(id, mutate) { const next = mutate(clone(progress.get(id) ?? null)); progress.set(id, clone(next)); return clone(next); },
    async deleteProgress(id) { progress.delete(id); },
  };
}

export async function createDefaultStore(): Promise<Store> {
  const cs = process.env.COSMOS_CONNECTION_STRING;
  return cs ? createCosmosStore(cs, process.env.COSMOS_DATABASE || 'classicade') : createMemoryStore();
}
