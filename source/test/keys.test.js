import test from 'node:test';
import assert from 'node:assert/strict';
import { modelFor, status } from '../server/settings.js';

test('a key is used for its own request only', () => {
  assert.equal(modelFor({ key: 'sk-ant-example', provider: 'anthropic' }).provider, 'anthropic');
  assert.throws(() => modelFor({}), { code: 'no_key' });
  assert.equal(status().own, null);
  assert.ok(!JSON.stringify(status()).includes('sk-ant-example'));
});

test('the server only sends page files, and survives bad requests', async () => {
  const { start } = await import('../server/index.js'),
    { connect } = await import('node:net');
  const server = await start({ port: 0 }),
    { port } = server.address();
  // Sent as raw text, because fetch would tidy these addresses first.
  const get = (path, headers = '', method = 'GET') =>
    new Promise((done) => {
      let text = '';
      const s = connect(port, '127.0.0.1', () =>
        s.write(`${method} ${path} HTTP/1.1\r\nHost: localhost:${port}\r\n${headers}Connection: close\r\n\r\n`)
      );
      s.on('data', (d) => {
        text += d;
      });
      s.on('close', () => done(text));
    });
  const code = async (...request) => Number((await get(...request)).split(' ')[1]);
  for (const path of [
    '/core/..%2f.env.example',
    '/..%2f.env.example',
    '/samples/..%2fpackage.json',
    '/server/settings.js',
    '/constructor'
  ])
    assert.equal(await code(path), 404, path);
  assert.equal(await code('/%'), 400);
  assert.equal(await code('/api/words', 'Origin: null\r\nContent-Length: 0\r\n', 'POST'), 403);
  assert.equal(await code('/api/words', 'Origin: https://elsewhere.example\r\nContent-Length: 0\r\n', 'POST'), 403);
  const page = await get('/');
  assert.match(page, /^HTTP\/1.1 200/);
  assert.match(page, /default-src 'none'/);
  server.close();
});
