/**
 * Classicade server: one Node process serves the app, the API and the duel sockets.
 * Development (`npm run dev`): Vite runs inside this server as middleware, so there is one
 * origin and one port, exactly like production on Azure App Service.
 */
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Server } from 'socket.io';
import compression from 'compression';
import { isProduction } from './config';
import { createDefaultStore } from './store';
import { createAuth } from './auth';
import { createDailyRouter } from './daily';
import { attachDuel } from './duel';
import { createBankRouter } from './bank';
import { createSocialRouter } from './social';
import { createProgressRouter } from './progress';
import { createTelemetryRouter, log, reportServerError } from './telemetry';
import { attachSeo, baseUrl, renderShell } from './seo';

process.on('unhandledRejection', err => reportServerError(err, 'unhandledRejection'));
process.on('uncaughtException', err => reportServerError(err, 'uncaughtException'));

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
app.use(createBankRouter(auth));
app.use(createTelemetryRouter({ store, auth }));
app.use(createSocialRouter({ store, auth }));
app.use(createProgressRouter({ store, auth }));
app.use(createDailyRouter({ store, auth }));
attachSeo(app);
attachDuel(io, app, { auth, store });
app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found.' }); });

// Every client-side route (/g/sudoku, /duel/ABC123 …) gets the app shell, with that route's
// title, description and preview tags filled in for search engines and link unfurls.
const isPage = (req: express.Request) => req.method === 'GET' && req.accepts(['html', 'json']) === 'html' && !path.extname(req.path);
if (!isProduction) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'custom' });
  app.use(vite.middlewares);
  app.use(async (req, res, next) => {
    if (!isPage(req)) return next();
    try {
      const html = await vite.transformIndexHtml(req.originalUrl, fs.readFileSync(path.resolve('index.html'), 'utf8'));
      res.set('Content-Type', 'text/html').send(renderShell(html, req.path, baseUrl(req)));
    } catch (err) { next(err); }
  });
} else {
  const dist = path.resolve('dist');
  const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  // The service worker must always be fresh so updates reach installed copies.
  app.get('/sw.js', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'sw.js')); });
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (!isPage(req)) return next();
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(renderShell(shell, req.path, baseUrl(req)));
  });
}

app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  reportServerError(err, `${req.method} ${req.path}`);
  if (!res.headersSent) res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
log('server_start', { production: isProduction });

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => console.log(`\n  Classicade running at http://localhost:${PORT}\n`));
