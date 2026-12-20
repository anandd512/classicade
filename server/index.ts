/**
 * Classicade server: one Node process serves the app, the API and the duel sockets.
 * Development (`npm run dev`): Vite runs inside this server as middleware, so there is one
 * origin and one port, exactly like production on Azure App Service.
 */
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import compression from 'compression';
import { isProduction } from './config';
import { createDefaultStore } from './store';
import { createAuth } from './auth';
import { createDailyRouter } from './daily';
import { attachDuel } from './duel';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { serveClient: false });

// Behind App Service's front end: trust X-Forwarded-* for req.ip and req.protocol.
if (isProduction) app.set('trust proxy', 1);
app.disable('x-powered-by');
// gzip/brotli-friendly compression: the word list drops from 1.7 MB to ~400 KB on the wire.
app.use(compression());
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY' });
  next();
});

const store = await createDefaultStore();
const auth = createAuth({ store });
app.get('/healthz', (_req, res) => { res.json({ ok: true }); });
app.use(auth.router);
// Puzzle banks are the games themselves: signed-in players only (checked before Vite/static).
app.use('/bank', auth.requireSignedIn, (_req, res, next) => { res.set('Cache-Control', 'private, max-age=3600'); next(); });
app.use(createDailyRouter({ store, auth }));
attachDuel(io, app, { auth, store });
app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found.' }); });

if (!isProduction) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  const dist = path.resolve('dist');
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  // Client-side routes (/g/sudoku, /duel/ABC123 …) all get the app shell.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => console.log(`\n  Classicade running at http://localhost:${PORT}\n`));
