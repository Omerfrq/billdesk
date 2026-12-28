import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE } from './practice-bills.js';
import { toRecord } from '../core/record.js';
import { chargesView, checksView, dueState, meterFacts, paySteps, paymentsView, tryValue, usageView } from '../web/view.js';

const bills = Object.fromEntries(Object.entries(PRACTICE).map(([id, raw]) => [id, toRecord(raw)])), ke = bills.KESC_0008;

test('what to pay today follows the dates on the bill', () => {
  const at = (day) => { const { kind, amount, line } = dueState(ke, day); return [kind, amount, line]; };
  assert.deepEqual(at('2026-04-19'), ['open', 3430, 'Due 21 April 2026, in 2 days']);
  assert.deepEqual(at('2026-04-21'), ['open', 3430, 'Due 21 April 2026, today']);
  assert.deepEqual(at('2026-04-22'), ['overdue', 3574, 'Overdue by 1 day']);
  assert.deepEqual(at('2026-04-25'), ['overdue', 3716, 'Overdue by 4 days']);
  assert.equal(dueState(bills.LESCO_0005).kind, 'credit');
});
test('every view works on every bill, also with unreadable values', () => {
  const holes = Object.keys(ke).filter((k) => ke[k] === null || typeof ke[k] !== 'object').map((k) => [`${k} empty`, { ...ke, [k]: null }]);
  for (const [id, bill] of [...Object.entries(bills), ...holes, ['no history', { ...ke, usage: [], payments: [], late: [], readings: [], charges: [], taxes: [] }]])
    for (const view of [chargesView, checksView, dueState, meterFacts, paySteps, paymentsView, usageView]) assert.doesNotMatch(JSON.stringify(view(bill)) ?? '', /undefined|NaN|Infinity/, `${id} ${view.name}`);
});
test('the strip adds up to 100%', () => { for (const bill of Object.values(bills)) assert.ok(Math.abs(chargesView(bill).strip.reduce((t, p) => t + p.width, 0) - 100) < 0.01); });
test('confirming a reading says whether the bill’s own sums agree', () => {
  assert.equal(tryValue(ke, 'totalTaxes', 569.62).ok, true);
  assert.equal(tryValue(ke, 'totalTaxes', 669.62).ok, false);
  assert.equal(tryValue(ke, 'arrears', 500).ok, false);
});

test('each check lists the numbers it adds, and they reach the total it compares', () => {
  for (const [id, bill] of Object.entries(bills)) for (const c of checksView(bill).checks) {
    if (c.rows.length) assert.ok(Math.abs(c.rows.reduce((t, [, v]) => t + v, 0) - c.ours) < 0.011, `${id} ${c.key}`);
    else assert.ok(c.working, `${id} ${c.key}`);
  }
});

test('the payment table shows every past month with its year, amounts and state', () => {
  const { cells } = paymentsView(bills.LESCO_0006);
  assert.equal(cells.length, bills.LESCO_0006.payments.length);
  assert.deepEqual(cells.at(-1), { year: '2026', name: 'July', state: 'none', billed: '38,441', paid: '0' });
  const [credit] = paymentsView(bills.LESCO_0005).cells.filter((c) => c.state === 'credit');
  assert.match(credit.billed, /^−/);
});
