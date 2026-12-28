// Billdesk's web server: the pages, and a few JSON endpoints. Start it with `npm start`.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../ai/errors.js';
import { answerQuestion } from '../ai/ask.js';
import { findWords } from '../ai/find-words.js';
import { prepareImage } from '../ai/image.js';
import { readBill } from '../ai/read-bill.js';
import { connect, modelFor, status, useEnv } from './settings.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const PUBLIC = { '/core/': 'core', '/samples/': 'samples' };
const VENDOR = { '/vendor/preact.js': 'node_modules/preact/dist/preact.mjs', '/vendor/hooks.js': 'node_modules/preact/hooks/dist/hooks.mjs', '/vendor/htm.js': 'node_modules/htm/dist/htm.module.js' };
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'" };
const MAX_PHOTO = 25 * 1024 * 1024, MAX_JSON = 1024 * 1024;

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body); };

async function body(req, limit) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { if ((size += chunk.length) > limit) throw new AppError('too_large', 'This file is too large. Use a photo under 25 MB.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
const json = async (req) => { try { return JSON.parse((await body(req, MAX_JSON)).toString() || '{}'); } catch (e) { throw e instanceof AppError ? e : new AppError('failed', 'The app sent something the server couldn’t read.'); } };

// Words on the last few photos, for the highlight boxes. Finding them starts while the AI reads, so they are ready sooner.
const words = new Map();
async function wordsOn(photo) {
  const image = await prepareImage(photo);
  if (!words.has(image.id)) { words.set(image.id, findWords(image)); if (words.size > 40) words.delete(words.keys().next().value); }
  return words.get(image.id);
}
const chosen = ({ headers }) => modelFor({ key: headers['x-ai-key'], provider: headers['x-ai-provider'], model: headers['x-ai-model'] });
const API = {
  'GET /api/status': () => status(),
  'POST /api/connect': async (req) => connect(await json(req)),
  'POST /api/read': async (req) => { const model = chosen(req), photo = await body(req, MAX_PHOTO); if (!process.env.VERCEL) wordsOn(photo).catch(() => {}); return readBill(model, photo); },
  'POST /api/ask': async (req) => { const { bill, question } = await json(req); return answerQuestion(() => chosen(req), bill, String(question ?? '').slice(0, 500)); },
  'POST /api/words': async (req) => ({ words: await wordsOn(await body(req, MAX_PHOTO)) })
};

async function page(path, res) {
  let file = VENDOR[path];
  if (!file) { const [prefix, dir] = Object.entries(PUBLIC).find(([p]) => path.startsWith(p)) ?? ['/', 'web']; file = join(dir, path === '/' ? 'index.html' : path.slice(prefix.length)); }
  const full = normalize(join(root, file));
  if (!full.startsWith(root.endsWith(sep) ? root : root + sep)) return send(res, 404, { message: 'Not found' });
  try {
    let data = await readFile(full);
    // Preact's hooks import "preact" by name, which browsers can't look up on their own.
    if (path === '/vendor/hooks.js') data = data.toString().replace(/from\s*"preact"/g, 'from"/vendor/preact.js"');
    send(res, 200, data, TYPES[extname(full)] ?? 'application/octet-stream');
  } catch { send(res, 404, { message: 'Not found' }); }
}

/** Only this app's own page may call the API. Otherwise any site open in the browser could use the key. */
const sameSite = (req) => { const origin = req.headers.origin; return !origin || new URL(origin).host === req.headers.host; };

/** Answers one request. `local` means only this computer may ask. */
export function handler(local) {
  return async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), handler = API[`${req.method} ${path}`];
    try {
      if (local && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) return send(res, 403, { message: 'Not allowed' });
      if (!path.startsWith('/api/')) return req.method === 'GET' ? await page(path, res) : send(res, 405, { message: 'Not allowed' });
      if (!handler) return send(res, 404, { message: 'Not found' });
      if (!sameSite(req)) return send(res, 403, { message: 'Not allowed' });
      send(res, 200, await handler(req));
    } catch (error) {
      if (!(error instanceof AppError)) console.error('Unexpected error:', error?.stack ?? error);
      if (!res.headersSent) send(res, error instanceof AppError ? 422 : 500, { code: error.code && error instanceof AppError ? error.code : 'failed', message: error instanceof AppError ? error.message : 'Something went wrong on our side. Try again.' });
    }
  };
}

export function start({ port = 3000, host = '127.0.0.1' } = {}) {
  const server = createServer(handler(['127.0.0.1', 'localhost', '::1'].includes(host)));
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve(server)); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    useEnv();
    const port = Number(process.env.PORT) || 3000, host = process.env.HOST || '127.0.0.1';
    await start({ port, host });
    const { own } = status();
    console.log(`Billdesk is running at http://localhost:${port}`);
    console.log(own ? `AI: ${own.label} (${own.model})` : 'AI: not connected. Add a key to .env, or use "Connect AI" in the app.');
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${process.env.PORT || 3000} is already in use. Set another PORT in .env.` : error.message);
    process.exit(1);
  }
}
