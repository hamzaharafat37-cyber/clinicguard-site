import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT || 8766);
const db = new PGlite();
global.__cgTestSql = { query: async (sql, params) => (await db.query(sql, params)).rows };
const routes = new Set(['auth', 'checkout', 'circles', 'event', 'plan', 'step', 'stripe-webhook', 'tasks', 'together']);
const pages = new Set(['/index.html', '/privacy.html', '/home.css', '/home.js', '/when.js', '/planning.js', '/sw.js', '/manifest.webmanifest']);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    const route = pathname.startsWith('/api/') && pathname.slice(5);
    if (routes.has(route)) {
      req.query = Object.fromEntries(url.searchParams);
      res.status = code => { res.statusCode = code; return res; };
      res.json = value => {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(value));
      };
      if (route !== 'stripe-webhook' && req.method !== 'GET') {
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 1_000_000) { res.statusCode = 413; res.end(); return; }
          chunks.push(chunk);
        }
        req.body = Buffer.concat(chunks).toString('utf8');
      }
      await require('../api/' + route)(req, res);
      return;
    }
    if (['/app', '/demo', '/legacy'].includes(pathname)) {
      res.writeHead(308, { Location: pathname + '/' + url.search }); res.end(); return;
    }
    const page = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const file = resolve(root, '.' + page);
    if (!['GET', 'HEAD'].includes(req.method) || !file.startsWith(resolve(root) + sep) ||
        (!pages.has(page) && !/^\/(app|demo|assets|icons|legacy)\/[\w./-]+$/.test(page))) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    if (!types[extname(file)] || page.split('/').some(part => part.startsWith('.'))) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    const content = await readFile(file);
    res.setHeader('Content-Type', types[extname(file)]);
    res.setHeader('Cache-Control', 'no-store');
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    res.statusCode = error.code === 'ENOENT' ? 404 : 500;
    res.end(res.statusCode === 404 ? 'Not found' : 'Local preview error');
  }
});
server.listen(port, '127.0.0.1', () => console.log('Lumio local preview: http://127.0.0.1:' + port));
