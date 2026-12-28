import { test } from 'node:test';
import assert from 'node:assert/strict';
import { num } from '../core/format.js';
import { PRACTICE } from './practice-bills.js';
import { toRecord } from '../core/record.js';
import {
  chargesView,
  checksView,
  dueState,
  meterFacts,
  paySteps,
  paymentsView,
  tryValue,
  usageView
} from '../web/view.js';
import { boxesFor, linesBox, placesOn, spotFor } from '../core/places.js';

const bills = Object.fromEntries(Object.entries(PRACTICE).map(([id, raw]) => [id, toRecord(raw)])),
  ke = bills.KESC_0008;

test('what to pay today follows the dates on the bill', () => {
  const at = (day) => {
    const { kind, amount, line } = dueState(ke, day);
    return [kind, amount, line];
  };
  assert.deepEqual(at('2026-04-19'), ['open', 3430, 'Due 21 April 2026, in 2 days']);
  assert.deepEqual(at('2026-04-21'), ['open', 3430, 'Due 21 April 2026, today']);
  assert.deepEqual(at('2026-04-22'), ['overdue', 3574, 'Overdue by 1 day']);
  assert.deepEqual(at('2026-04-25'), ['overdue', 3716, 'Overdue by 4 days']);
  assert.equal(dueState(bills.LESCO_0005).kind, 'credit');
});
test('every view works on every bill, also with unreadable values', () => {
  const holes = Object.keys(ke)
    .filter((k) => ke[k] === null || typeof ke[k] !== 'object')
    .map((k) => [`${k} empty`, { ...ke, [k]: null }]);
  for (const [id, bill] of [
    ...Object.entries(bills),
    ...holes,
    ['no history', { ...ke, usage: [], payments: [], late: [], readings: [], charges: [], taxes: [] }]
  ])
    for (const view of [chargesView, checksView, dueState, meterFacts, paySteps, paymentsView, usageView])
      assert.doesNotMatch(JSON.stringify(view(bill)) ?? '', /undefined|NaN|Infinity/, `${id} ${view.name}`);
});
test('the strip adds up to 100%', () => {
  for (const bill of Object.values(bills))
    assert.ok(Math.abs(chargesView(bill).strip.reduce((t, p) => t + p.width, 0) - 100) < 0.01);
});
test('confirming a reading says whether the bill’s own sums agree', () => {
  assert.equal(tryValue(ke, 'totalTaxes', 569.62).ok, true);
  assert.equal(tryValue(ke, 'totalTaxes', 669.62).ok, false);
  assert.equal(tryValue(ke, 'arrears', 500).ok, false);
});

test('each check lists the numbers it adds, and they reach the total it compares', () => {
  for (const [id, bill] of Object.entries(bills))
    for (const c of checksView(bill).checks) {
      if (c.rows.length) assert.ok(Math.abs(c.rows.reduce((t, [, v]) => t + v, 0) - c.ours) < 0.011, `${id} ${c.key}`);
      else assert.ok(c.working, `${id} ${c.key}`);
    }
});

test('the payment table shows every past month with its year, amounts and state', () => {
  const { cells } = paymentsView(bills.LESCO_0006);
  assert.equal(cells.length, bills.LESCO_0006.payments.length);
  assert.deepEqual(cells.at(-1), {
    month: '2026-07',
    year: '2026',
    name: 'July',
    state: 'none',
    billed: '38,441',
    paid: '0'
  });
  const [credit] = paymentsView(bills.LESCO_0005).cells.filter((c) => c.state === 'credit');
  assert.match(credit.billed, /^−/);
});

test('the charges tab lists every line and total of the reading', () => {
  for (const bill of Object.values(bills)) {
    const { tables, lineCount } = chargesView(bill),
      [charges, taxes, totals] = tables;
    assert.equal(charges.rows.length + taxes.rows.length, lineCount);
    assert.equal(lineCount, bill.charges.length + bill.taxes.length);
    assert.equal(totals.rows[2][1], num(bill.payable).replace('-', '−'));
  }
  assert.deepEqual(chargesView(bills.IESCO_0004).tables[1].rows, []); // it prints one tax total
});

test('the printed charges are cut from the photo only when charges and taxes were both found', () => {
  assert.equal(linesBox(undefined), null);
  assert.equal(linesBox({ charges: [[0.3, 0.6, 0.38, 0.62]], taxes: [] }), null);
  const [l, t, r, b] = linesBox({ charges: [[0.3, 0.6, 0.38, 0.62]], taxes: [[0.31, 0.63, 0.37, 0.65]] });
  assert.ok(l === 0 && t < 0.6 && r === 0.38 && b > 0.65);
  assert.deepEqual(
    linesBox({ charges: [[0.5, 0.3, 0.95, 0.4]], taxes: [[0.5, 0.4, 0.95, 0.5]] }),
    [0.5, 0.3, 0.95, 0.5]
  );
});

test('an amount with one misread digit is found only in line with the amounts around it', () => {
  const bill = { ...bills.IESCO_0004 },
    word = (text, l, t) => ({ text, box: [l, t, 0.35, t + 0.01] });
  const page = [word('6102', 0.32, 0.36), word('3332', 0.32, 0.38), word('458', 0.33, 0.41)];
  assert.equal(placesOn(bill, page).tax.length, 1);
  assert.equal(placesOn(bill, [...page.slice(0, 2), { text: '458', box: [0.6, 0.41, 0.63, 0.42] }]).tax.length, 0);
  assert.equal(placesOn(bill, [...page, word('493', 0.33, 0.43)]).tax.length, 0);
});

test('a part that was not found on the photo falls back to the charges table', () => {
  const places = placesOn(bills.LESCO_0006, [
    { text: 'Grand', box: [0.07, 0.67, 0.1, 0.68] },
    { text: 'Total', box: [0.11, 0.67, 0.14, 0.68] }
  ]);
  assert.deepEqual(spotFor(places, 'tax'), places.area);
  assert.equal(spotFor(placesOn(bills.LESCO_0006, []), 'tax'), null);
  assert.equal(spotFor(undefined, 'tax'), null);
});

test('past months are placed on the photo from the few rows that could be read', () => {
  const bill = bills.LESCO_0006,
    word = (text, l, t) => ({ text, box: [l, t, l + 0.06, t + 0.01] });
  const places = placesOn(bill, [word('52,906', 0.26, 0.8), word('15,558', 0.26, 0.84), word('23,089', 0.26, 0.9)]),
    [box] = boxesFor(places, 'paid:2025-11');
  assert.ok(box[1] < 0.865 && box[3] > 0.865, 'November was not read, but sits between October and January');
  assert.deepEqual(boxesFor(places, 'usage:2025-11'), [box]);
  assert.deepEqual(boxesFor(places, 'paid:2026-03'), []);
  assert.deepEqual(spotFor(places, 'paid:2026-03'), places.history.area);
  assert.deepEqual(boxesFor(placesOn(bill, []), 'paid:2025-11'), []);
});
