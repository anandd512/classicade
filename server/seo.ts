/**
 * Search and link previews for a single-page app: the server fills each route's <title>,
 * description, canonical URL, Open Graph / Twitter tags and JSON-LD into index.html, and puts
 * a readable text version of the page inside #root (React replaces it on load). Also serves
 * /robots.txt and /sitemap.xml.
 */
import type express from 'express';
import { GAMES } from '../src/lib/registry';
import { LEVELS } from '../src/engine/types';

const SITE = 'Classicade';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const baseUrl = (req: express.Request) => (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;

interface PageMeta { title: string; description: string; image: string; body: string; jsonLd?: object }

const STATIC: Record<string, Omit<PageMeta, 'image'> & { image?: string }> = {
  '/': {
    title: `${SITE}: classic puzzles and word games, mastered`,
    description: 'Sudoku, Crowns, Minesweeper, Kakuro, Nonogram, Crossword, Hunch, Morph and Tiles. Hand-graded from beginner to world-class, a daily set with leaderboards, duels, and a coach that teaches the technique.',
    body: '<h1>Classic puzzles, mastered.</h1><p>Logic puzzles and word games, hand-graded from beginner to world-class, with a coach that teaches the technique instead of giving away the answer.</p>',
  },
  '/daily': {
    title: `Today's daily puzzles · ${SITE}`,
    description: 'One global set of puzzles every day, the same for everyone. Keep your streak, climb the daily leaderboard, and replay any past day from the calendar.',
    body: "<h1>Today's daily puzzles</h1><p>Everyone in the world gets the same puzzles today. Solve at least one each day to keep your streak.</p>",
  },
  '/leaderboard': { title: `Leaderboards · ${SITE}`, description: "Today's fastest solvers of every Classicade daily puzzle, and the all-time greats.", body: '<h1>Leaderboards</h1>' },
  '/learn': { title: `Learn puzzle techniques · ${SITE}`, description: 'Step-by-step courses for every game: each technique explained, demonstrated on a real puzzle, then drilled.', body: '<h1>Learn</h1><p>Guided courses for every Classicade game.</p>' },
  '/duel': { title: `Duel a friend · ${SITE}`, description: 'Race a friend, or a stranger, on the same puzzle in real time, watching each other\u2019s progress live.', body: '<h1>Duel</h1>' },
  '/premium': { title: `Classicade Premium`, description: 'The full archive, every level, unlimited coaching and detailed stats.', body: '<h1>Classicade Premium</h1>' },
  '/privacy': { title: `Privacy policy · ${SITE}`, description: 'What Classicade collects, why, and your choices.', body: '<h1>Privacy policy</h1>' },
  '/terms': { title: `Terms of use · ${SITE}`, description: 'The rules for using Classicade.', body: '<h1>Terms of use</h1>' },
};

export function pageMeta(pathname: string, origin: string): PageMeta {
  const img = (name: string) => `${origin}/og/${name}.png`;
  const hub = pathname.match(/^\/(?:g|learn)\/([a-z]+)\/?$/);
  if (hub) {
    const g = GAMES.find(x => x.id === hub[1]);
    if (g) {
      const learn = pathname.startsWith('/learn');
      const rules = g.rules.map(r => `<li>${esc(r)}</li>`).join('');
      const levels = LEVELS.map(l => `<li><b>${l.name}</b>: ${esc(g.levels[l.id] || '')}</li>`).join('');
      return {
        title: learn ? `Learn ${g.name}: techniques, step by step · ${SITE}` : `${g.name} online, free: 5 levels and a daily puzzle · ${SITE}`,
        description: `${g.tagline} Play ${g.name} free online, from Beginner to World-Class, with a daily puzzle, leaderboards and a coach that teaches the technique.`,
        image: img(g.id),
        body: `<h1>${esc(g.name)}</h1><p>${esc(g.tagline)}</p><h2>How to play</h2><ol>${rules}</ol><h2>Levels</h2><ul>${levels}</ul>`,
        jsonLd: { '@context': 'https://schema.org', '@type': 'VideoGame', name: `${SITE} ${g.name}`, description: g.tagline, genre: 'Puzzle', gamePlatform: 'Web browser', applicationCategory: 'Game', url: `${origin}/g/${g.id}`, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
      };
    }
  }
  const s = STATIC[pathname] ?? STATIC['/'];
  return {
    ...s, image: s.image ?? img('default'),
    jsonLd: pathname === '/' ? { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: origin } : undefined,
  };
}

/** Fills one route's metadata into the index.html template. */
export function renderShell(html: string, pathname: string, origin: string): string {
  const m = pageMeta(pathname, origin);
  const url = `${origin}${pathname === '/' ? '' : pathname}`;
  const tags = [
    `<meta name="description" content="${esc(m.description)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE}" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(m.image)}" />`,
    `<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    `<meta name="twitter:image" content="${esc(m.image)}" />`,
    m.jsonLd ? `<script type="application/ld+json">${JSON.stringify(m.jsonLd).replace(/</g, '\\u003c')}</script>` : '',
  ].join('\n    ');
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`)
    .replace(/<meta name="description"[^>]*>\s*/, '')
    .replace('</head>', `    ${tags}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"><div class="prerender">${m.body}</div></div>`);
}

export function attachSeo(app: express.Express) {
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /play/\nDisallow: /bank/\nSitemap: ${baseUrl(req)}/sitemap.xml\n`);
  });
  app.get('/sitemap.xml', (req, res) => {
    const o = baseUrl(req);
    const paths = ['/', '/daily', '/learn', '/duel', '/leaderboard', '/premium', '/privacy', '/terms', ...GAMES.filter(g => g.available).flatMap(g => [`/g/${g.id}`, `/learn/${g.id}`])];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p => `  <url><loc>${o}${p}</loc><changefreq>${p === '/daily' ? 'daily' : 'weekly'}</changefreq></url>`).join('\n')}\n</urlset>\n`);
  });
}
