// Billdesk's web server: the pages, and a few JSON endpoints. Start it with `npm start`.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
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
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};
const PUBLIC = { '/core/': 'core', '/samples/': 'samples', '/': 'web' };
/** Preact's hooks import "preact" by name, which browsers can't look up on their own. */
export const forBrowser = (code) => code.toString().replace(/from\s*"preact"/g, 'from"/vendor/preact.js"');
export const VENDOR = {
  '/vendor/preact.js': 'node_modules/preact/dist/preact.mjs',
  '/vendor/hooks.js': 'node_modules/preact/hooks/dist/hooks.mjs',
  '/vendor/htm.js': 'node_modules/htm/dist/htm.module.js'
};
// The security headers are in vercel.json, so both places send the same ones. Vercel adds them itself.
const HEADERS = process.env.VERCEL
  ? {}
  : Object.fromEntries(
      JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url))).headers[0].headers.map(({ key, value }) => [
        key,
        value
      ])
    );
const MAX_PHOTO = 25 * 1024 * 1024,
  MAX_JSON = 1024 * 1024;

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body);
};

async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > limit)
      throw new AppError('too_large', 'This file is too large. Use a photo under 25 MB.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const json = async (req) => {
  try {
    return JSON.parse((await body(req, MAX_JSON)).toString() || '{}');
  } catch (e) {
    throw e instanceof AppError ? e : new AppError('failed', 'The app sent something the server couldn’t read.');
  }
};

// Words on the last few photos, for the highlight boxes. Finding them starts while the AI reads, so they are ready sooner.
const words = new Map();
async function wordsOn(photo) {
  const image = await prepareImage(photo);
  if (!words.has(image.id)) {
    words.set(image.id, findWords(image));
    if (words.size > 40) words.delete(words.keys().next().value);
  }
  return words.get(image.id);
}
const chosen = ({ headers }) =>
  modelFor({ key: headers['x-ai-key'], provider: headers['x-ai-provider'], model: headers['x-ai-model'] });
const isBill = (bill) =>
  !!bill && ['readings', 'charges', 'taxes', 'late', 'usage', 'payments'].every((list) => Array.isArray(bill[list]));
const API = {
  'GET /api/status': () => status(),
  'POST /api/connect': async (req) => connect(await json(req)),
  'POST /api/read': async (req) => {
    const model = chosen(req),
      photo = await body(req, MAX_PHOTO);
    if (!process.env.VERCEL) wordsOn(photo).catch(() => {});
    return readBill(model, photo);
  },
  'POST /api/ask': async (req) => {
    const { bill, question } = await json(req);
    if (!isBill(bill)) throw new AppError('failed', 'Open a bill first.');
    return answerQuestion(() => chosen(req), bill, String(question ?? '').slice(0, 500));
  },
  'POST /api/words': async (req) => ({ words: await wordsOn(await body(req, MAX_PHOTO)) })
};

async function page(path, res) {
  // Every page file sits in one of these folders. Nothing outside them is ever sent, .env included.
  const [prefix, dir] = Object.entries(PUBLIC).find(([p]) => path.startsWith(p)),
    folder = join(root, dir) + sep;
  const full = Object.hasOwn(VENDOR, path)
    ? join(root, VENDOR[path])
    : normalize(join(folder, path === '/' ? 'index.html' : path.slice(prefix.length)));
  if (!Object.hasOwn(VENDOR, path) && !full.startsWith(folder)) return send(res, 404, { message: 'Not found' });
  try {
    let data = await readFile(full);
    if (path === '/vendor/hooks.js') data = forBrowser(data);
    send(res, 200, data, TYPES[extname(full)] ?? 'application/octet-stream');
  } catch {
    send(res, 404, { message: 'Not found' });
  }
}

/** Only this app's own page may call the API. Otherwise any site open in the browser could use the key. */
const sameSite = ({ headers: { origin, host } }) => !origin || (URL.canParse(origin) && new URL(origin).host === host);

/** On a public site, stops one visitor from flooding it or testing long lists of keys. Each running copy counts on its own. */
const LIMITS = { '/api/connect': 10, '/api/read': 60, '/api/words': 60, '/api/ask': 60 },
  seen = new Map();
function tooMany(req, path) {
  const now = Date.now(),
    id = `${path} ${req.headers['x-real-ip'] ?? req.socket?.remoteAddress}`;
  if (seen.size > 5000) for (const [key, visit] of seen) if (visit.until < now) seen.delete(key);
  const visit = seen.get(id)?.until > now ? seen.get(id) : { count: 0, until: now + 60_000 };
  visit.count++;
  seen.set(id, visit);
  return visit.count > (LIMITS[path] ?? Infinity);
}

/** Answers one request. `local` means only this computer may ask. */
export function handler(local) {
  return async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return send(res, 400, { message: 'Not a valid address' });
    }
    try {
      if (local && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? ''))
        return send(res, 403, { message: 'Not allowed' });
      if (!path.startsWith('/api/'))
        return req.method === 'GET' ? await page(path, res) : send(res, 405, { message: 'Not allowed' });
      const name = `${req.method} ${path}`,
        answer = Object.hasOwn(API, name) && API[name];
      if (!answer) return send(res, 404, { message: 'Not found' });
      if (!sameSite(req)) return send(res, 403, { message: 'Not allowed' });
      if (!local && tooMany(req, path))
        return send(res, 429, { code: 'busy', message: 'Too many tries. Wait a minute, then try again.' });
      send(res, 200, await answer(req));
    } catch (error) {
      if (!(error instanceof AppError)) console.error('Unexpected error:', error?.stack ?? error);
      if (!res.headersSent)
        send(res, error instanceof AppError ? 422 : 500, {
          code: error.code && error instanceof AppError ? error.code : 'failed',
          message: error instanceof AppError ? error.message : 'Something went wrong on our side. Try again.'
        });
    }
  };
}

export function start({ port = 3000, host = '127.0.0.1' } = {}) {
  const server = createServer(handler(['127.0.0.1', 'localhost', '::1'].includes(host)));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    useEnv();
    const port = Number(process.env.PORT) || 3000,
      host = process.env.HOST || '127.0.0.1';
    await start({ port, host });
    const { own } = status();
    console.log(`Billdesk is running at http://localhost:${port}`);
    console.log(
      own ? `AI: ${own.label} (${own.model})` : 'AI: not connected. Add a key to .env, or use "Connect AI" in the app.'
    );
  } catch (error) {
    console.error(
      error.code === 'EADDRINUSE'
        ? `Port ${process.env.PORT || 3000} is already in use. Set another PORT in .env.`
        : error.message
    );
    process.exit(1);
  }
}
