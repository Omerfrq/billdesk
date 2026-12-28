import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE } from './practice-bills.js';
import { parseAmount, parseDate, parseMonth } from '../core/format.js';
import { toLevel1, toRecord } from '../core/record.js';
import { caseStatus, runChecks, reviewNotes } from '../core/checks.js';
import { billParts } from '../core/facts.js';
import { QUESTIONS, answerFor, matchQuestion } from '../core/answers.js';
import { calculate } from '../core/calc.js';
import { parseCsv } from '../core/csv.js';
import { billsNeeded, makeResults, templatesFor } from '../core/results.js';

const bills = Object.fromEntries(Object.entries(PRACTICE).map(([id, raw]) => [id, toRecord(raw)]));
const LEVEL1 = [
  'provider',
  'tariff',
  'sanctioned_load_kw',
  'bill_month',
  'reading_date',
  'issue_date',
  'due_date',
  'previous_reading',
  'current_reading',
  'units_consumed',
  'charges',
  'total_charges',
  'taxes',
  'total_taxes',
  'current_bill',
  'arrears',
  'payable_within_due_date',
  'payable_after_due_date'
];

test('amounts keep signs, credits and blanks apart', () => {
  assert.deepEqual(['Rs. 19,964', '38209CR', '(12.50)', '-0.53', '57-', '0', '', 'abc', '01--CT'].map(parseAmount), [
    19964,
    -38209,
    -12.5,
    -0.53,
    -57,
    0,
    null,
    null,
    null
  ]);
});
test('dates and months are read in every printed style, and damaged ones stay empty', () => {
  assert.deepEqual(['22nd Sep 2026', '12-OCT-26', '04/05/26', '2026-09-22', '31 Feb 2026', '01--CT'].map(parseDate), [
    '2026-09-22',
    '2026-10-12',
    '2026-05-04',
    '2026-09-22',
    null,
    null
  ]);
  assert.deepEqual(['SEP 26', 'Apr-2026', '08/26', 'x'].map(parseMonth), ['2026-09', '2026-04', '2026-08', null]);
});
test('Level 1 has exactly the fields the guide asks for', () => {
  for (const bill of Object.values(bills)) assert.deepEqual(Object.keys(toLevel1(bill)), LEVEL1);
  const ke = toLevel1(bills.KESC_0008);
  assert.deepEqual(
    [ke.bill_month, ke.units_consumed, ke.current_bill, ke.payable_within_due_date, ke.payable_after_due_date],
    ['2026-04', 151, 3430.24, 3430, 3716]
  );
});
test('checks show their numbers and match on the practice bills', () => {
  for (const [id, bill] of Object.entries(bills)) {
    assert.equal(caseStatus(bill), 'Ready', id);
    assert.equal(runChecks(bill).length, 4);
  }
  assert.match(runChecks(bills.KESC_0008)[0].working, /8,970 − 8,819 = 151, bill shows 151/);
});
test('a wrong total sends the bill to review with a careful note', () => {
  const wrong = { ...bills.KESC_0008, totalTaxes: 669.62 };
  assert.equal(caseStatus(wrong), 'Needs review');
  assert.match(reviewNotes(wrong)[0], /Compare them with the original bill/);
});
test('a missing number is "Can’t check", never a mismatch', () => {
  assert.equal(runChecks({ ...bills.KESC_0008, units: null, unitsPrinted: null })[0].result, "Can't check");
});
test('the parts of every bill add up to the amount payable', () => {
  for (const [id, bill] of Object.entries(bills))
    if (bill.payable) assert.ok(Math.abs(billParts(bill).reduce((t, p) => t + p.amount, 0) - bill.payable) <= 2, id);
});
test('every question has an English and an Urdu answer for every bill', () => {
  for (const [id, bill] of Object.entries(bills))
    for (const { key } of QUESTIONS) {
      const a = answerFor(bill, key);
      assert.ok(a.text && a.ur.lead, `${id} ${key}`);
      assert.doesNotMatch(
        a.text + a.ur.lead + JSON.stringify([a.rows, a.ur.rows]),
        /undefined|NaN|null|Infinity/,
        `${id} ${key}`
      );
    }
});
test('the challenge wording finds its own answer', () => {
  for (const q of QUESTIONS.filter((x) => x.id)) assert.equal(matchQuestion(q.asked), q.key);
  assert.equal(matchQuestion('Can I pay with a credit card?'), null);
});
test('sums are worked out without running code', () => {
  assert.equal(calculate('(100 + 50) * 2 / 3'), 100);
  assert.throws(() => calculate('process.exit(1)'));
  assert.throws(() => calculate('1 / 0'));
});
test('the results files keep the template and quote JSON on one line', async () => {
  const templates = templatesFor(Object.keys(bills)),
    files = await makeResults(templates, bills, () => assert.fail('no question needs the AI'));
  const one = parseCsv(files['level1.csv']),
    two = parseCsv(files['level2.csv']),
    blank = parseCsv(templates.level2);
  assert.equal(one.length, 6);
  assert.equal(two.length, 61);
  assert.deepEqual(billsNeeded(templates), Object.keys(bills).sort());
  for (const [id, json] of one.slice(1)) {
    assert.doesNotMatch(json, /\n/);
    assert.deepEqual(JSON.parse(json), toLevel1(bills[id]));
  }
  two.forEach((row, i) => {
    assert.deepEqual(row.slice(0, 3), blank[i].slice(0, 3));
    assert.ok(row[3]);
  });
});

test('a late payment date can be a range, and can leave out the year', () => {
  const until = (text, due) => {
    const raw = structuredClone(PRACTICE.KESC_0008);
    raw.due_date = due;
    raw.late_payments[0].until = text;
    return toRecord(raw).late[0].until;
  };
  for (const text of ['21-Apr - 23-Apr', 'Till 21-Apr - 23-Apr', '23-Apr', '21-Apr-26 - 23-Apr-26', '23-APR-26'])
    assert.equal(until(text, '20-APR-26'), '2026-04-23', text);
  assert.equal(until('2-Jan', '30-DEC-26'), '2027-01-02');
  for (const text of ['', '01--CT', 'soon']) assert.equal(until(text, '20-APR-26'), null, text);
});
