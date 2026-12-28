import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** Every script the page loads, found by following the imports from app.js. */
function scripts(url, seen = new Set()) {
  if (seen.has(url)) return seen;
  seen.add(url);
  if (url.startsWith('/vendor/')) return seen;
  const code = read(url.startsWith('/core/') ? `..${url}` : `../web${url}`);
  for (const [, from] of code.matchAll(/^import[^;]*?from '([^']+)';/gm))
    scripts(new URL(from, `http://x${url}`).pathname, seen);
  return seen;
}

test('the page asks for all its scripts at once, not one after another', () => {
  const preloaded = [...read('../web/index.html').matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(
    ([, href]) => href
  );
  assert.deepEqual(preloaded.sort(), [...scripts('/app.js')].filter((url) => url !== '/app.js').sort());
});
