/**
 * Cross-device progress.
 *
 *   GET /api/progress          the account's synced progress
 *   PUT /api/progress {data}   merge this device's progress in; returns the merged result
 *
 * Merging (src/lib/progressMerge.ts) never loses a solve, so devices can sync in any order.
 */
import express from 'express';
import { mergeProgress } from '../src/lib/progressMerge';
import { noStore, rateLimit, sameOriginJson } from './http';
import type { Auth } from './auth';
import type { Store } from './store';

export function createProgressRouter({ store, auth }: { store: Store; auth: Auth }) {
  const router = express.Router();
  const json = express.json({ limit: '1mb' });
  const limit = rateLimit({ windowMs: 60 * 1000, max: 30 });
  router.use('/api/progress', noStore);

  router.get('/api/progress', async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const doc = await store.getProgress(user.id);
    res.json({ data: doc ? mergeProgress(doc.data as object, {}) : mergeProgress({}, {}), updatedAt: doc?.updatedAt ?? 0 });
  });

  router.put('/api/progress', limit, sameOriginJson, json, async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const incoming = req.body?.data;
    if (!incoming || typeof incoming !== 'object') return res.status(400).json({ error: 'Nothing to sync.' });
    const doc = await store.updateProgress(user.id, cur => ({ id: user.id, data: mergeProgress((cur?.data as object) ?? {}, incoming), updatedAt: Date.now() }));
    res.json({ data: doc.data, updatedAt: doc.updatedAt });
  });

  return router;
}
