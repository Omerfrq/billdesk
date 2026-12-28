import test from 'node:test';
import assert from 'node:assert/strict';
import { modelFor, status } from '../server/settings.js';

test('a key is used for its own request only', () => {
  assert.equal(modelFor({ key: 'sk-ant-example', provider: 'anthropic' }).provider, 'anthropic');
  assert.throws(() => modelFor({}), { code: 'no_key' });
  assert.equal(status().own, null);
  assert.ok(!JSON.stringify(status()).includes('sk-ant-example'));
});
