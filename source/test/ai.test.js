// The AI steps, with a stand-in model so no key or network is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { PRACTICE } from './practice-bills.js';
import { toRecord } from '../core/record.js';
import { doubts, readBill } from '../ai/read-bill.js';
import { answerQuestion } from '../ai/ask.js';
import { answerIn } from '../ai/claude-code.js';
import { createModel } from '../ai/providers.js';
import { modelFromEnv } from '../server/settings.js';
import { PROVIDERS, providerForKey } from '../core/models.js';

const photo = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } })
  .jpeg()
  .toBuffer();
const fake = (...replies) => {
  const asked = [];
  return {
    asked,
    ask: async (request) => {
      asked.push(request);
      return structuredClone(replies[Math.min(asked.length, replies.length) - 1]);
    }
  };
};
const good = PRACTICE.KESC_0008,
  misread = { ...good, total_taxes: '669.62' };

test('a clean reading is not read twice', async () => {
  const model = fake(good),
    { bill, looks } = await readBill(model, photo);
  assert.equal(looks, 1);
  assert.equal(model.asked.length, 1);
  assert.deepEqual(bill, toRecord(good));
});
test('sums that don’t add up lead to a closer look, and the changed total is flagged for a person', async () => {
  const model = fake(misread, good),
    { bill, looks } = await readBill(model, photo);
  assert.equal(looks, 2);
  assert.equal(model.asked[1].images.length, 4);
  assert.match(model.asked[1].text, /Current bill/);
  assert.equal(bill.totalTaxes, 569.62);
  assert.deepEqual(
    bill.unsure.map((u) => u.key),
    ['totalTaxes']
  );
});
test('the practice bills raise no doubts', () => {
  for (const raw of Object.values(PRACTICE)) assert.deepEqual(doubts(toRecord(raw)), []);
});
test('unusable photos give a message that says what to do', async () => {
  await assert.rejects(readBill(fake({ ...good, readable: 'too_blurry' }), photo), { code: 'blurry' });
  await assert.rejects(readBill(fake({ ...good, readable: 'not_a_bill' }), photo), { code: 'not_a_bill' });
  await assert.rejects(readBill(fake(good), Buffer.from('not a picture')), { code: 'bad_file' });
});

const bill = toRecord(good),
  reply = (r) => ({ known_question: 'none', calculations: [], answer_en: '', answer_ur: '', ...r });
test('known questions are answered without the AI', async () =>
  assert.equal(
    (
      await answerQuestion(
        () => assert.fail(),
        bill,
        "If I don't pay on time, what late payment surcharges will be added?"
      )
    ).key,
    'late'
  ));
test('other questions use sums worked out by code', async () => {
  const model = fake(
    reply({
      calculations: [{ id: 'half', expression: '3430 / 2', decimals: '0' }],
      answer_en: 'Half is PKR {{half}}.',
      answer_ur: '{{half}} روپے'
    })
  );
  assert.equal((await answerQuestion(() => model, bill, 'What is half of my bill?')).text, 'Half is PKR 1,715.');
});
test('a number that is not on the bill is refused', async () => {
  const model = fake(reply({ answer_en: 'You owe PKR 98,765.', answer_ur: '' }));
  await assert.rejects(
    answerQuestion(() => model, bill, 'What do I owe the neighbour?'),
    { code: 'no_answer' }
  );
  assert.equal(model.asked.length, 2);
});

test('a key picks its own service, and each service lists its models', () => {
  assert.deepEqual(['sk-ant-x', 'AIzaX', 'sk-proj-x', 'hello'].map(providerForKey), [
    'anthropic',
    'gemini',
    'openai',
    null
  ]);
  for (const p of PROVIDERS) {
    assert.ok(p.models.length > 1);
    assert.equal(new Set(p.models.map((m) => m.id)).size, p.models.length);
    assert.equal(createModel({ provider: p.id, key: 'x' }).model, p.models[0].id);
  }
  assert.throws(() => createModel({ key: '' }), { code: 'no_key' });
});

test('Claude Code answers are used only when complete, and only by the results command', () => {
  assert.equal(answerIn({ is_error: false, structured_output: { ok: 'yes' } }), '{"ok":"yes"}');
  assert.throws(() => answerIn({ is_error: false, result: 'I read it' }), { code: 'incomplete' });
  assert.throws(() => answerIn({ is_error: true, result: 'Please run /login' }), { code: 'bad_key' });
  assert.throws(() => answerIn({ is_error: true, result: 'You hit your usage limit' }), { code: 'busy' });
  const before = process.env.MODEL_PROVIDER;
  process.env.MODEL_PROVIDER = 'claude-code';
  assert.equal(modelFromEnv(), null);
  assert.equal(modelFromEnv({ plan: true }).provider, 'claude-code');
  if (before === undefined) delete process.env.MODEL_PROVIDER;
  else process.env.MODEL_PROVIDER = before;
});
