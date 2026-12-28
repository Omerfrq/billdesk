// The four bill checks and the case status (participant guide, section 7.2).
import { num, round2, sum } from './format.js';

export const MATCH = 'Match',
  NO_MATCH = "Doesn't match",
  CANT = "Can't check";
const TOLERANCE = 1;

const compare = (key, name, left, right, working) => ({
  key,
  name,
  working,
  difference: round2(left - right),
  result: Math.abs(round2(left - right)) <= TOLERANCE ? MATCH : NO_MATCH
});
const cannot = (key, name, working) => ({ key, name, working, difference: null, result: CANT });

const signed = (n, i) => (i ? (n < 0 ? ` − ${num(-n)}` : ` + ${num(n)}`) : num(n).replace('-', '−'));
const adding = (values) => values.map(signed).join('');

function units(bill) {
  const rows = bill.readings.filter((r) => r.previous !== null && r.current !== null);
  if (!rows.length || rows.length < bill.readings.length)
    return cannot('units', 'Units', 'A meter reading is missing or unreadable');
  const used = rows.map((r) => round2((r.current - r.previous) * (r.multiplier ?? 1)));
  // Net metering bills print several readings and a net total the bill does not explain, so check each row on its own.
  if (rows.length > 1 && rows.some((r) => r.direction !== 'used')) {
    const shown = rows.map((r, i) => r.units ?? (used[i] === 0 ? 0 : null));
    if (shown.includes(null))
      return cannot('units', 'Units', 'The bill has several readings and does not print units for each');
    const worst = shown.map((u, i) => round2(used[i] - u)).sort((a, b) => Math.abs(b) - Math.abs(a))[0];
    return {
      ...compare('units', 'Units', worst, 0),
      working: `${rows.length} pairs of readings, each compared with its own units: ${shown.map((_, i) => `${num(used[i])} and ${num(shown[i])}`).join(', ')}`
    };
  }
  if (bill.units === null) return cannot('units', 'Units', 'The units billed are not printed or not readable');
  const parts = rows.map((r) => {
    const mf = r.multiplier && r.multiplier !== 1 ? ` × ${num(r.multiplier)}` : '';
    return mf || rows.length > 1
      ? `(${num(r.current)} − ${num(r.previous)})${mf}`
      : `${num(r.current)} − ${num(r.previous)}`;
  });
  return compare(
    'units',
    'Units',
    sum(used),
    bill.units,
    `${parts.join(' + ')} = ${num(sum(used))}, bill shows ${num(bill.units)}`
  );
}

function lineSum(key, name, rows, total, noun) {
  if (total === null) return cannot(key, name, `The bill prints no ${noun} total`);
  if (!rows.length) return cannot(key, name, `The bill prints one ${noun} total, not separate lines`);
  const amounts = rows.map((r) => r.amount);
  return compare(
    key,
    name,
    sum(amounts),
    total,
    `${rows.length === 1 ? 'One line of ' : ''}${adding(amounts)}${rows.length === 1 ? '' : ` = ${num(sum(amounts))}`}, bill shows ${num(total)}`
  );
}

function currentBill(bill) {
  if (bill.totalCharges === null || bill.totalTaxes === null || bill.currentBill === null)
    return cannot('bill', 'Current bill', 'One of the three totals is not printed or not readable');
  const both = sum([bill.totalCharges, bill.totalTaxes]);
  return compare(
    'bill',
    'Current bill',
    both,
    bill.currentBill,
    `${adding([bill.totalCharges, bill.totalTaxes])} = ${num(both)}, bill shows ${num(bill.currentBill)}`
  );
}

export const runChecks = (bill) => [
  units(bill),
  lineSum('charges', 'Charges', bill.charges, bill.totalCharges, 'charges'),
  lineSum('taxes', 'Taxes', bill.taxes, bill.totalTaxes, 'tax'),
  currentBill(bill)
];

export const needsReview = (bill) =>
  runChecks(bill).some((c) => c.result === NO_MATCH) || bill.dueDate === null || bill.payable === null;
export const caseStatus = (bill) => (needsReview(bill) ? 'Needs review' : 'Ready');

/** A careful hint for staff. It points at where to look and never blames the provider. */
export function reviewNotes(bill) {
  const notes = [];
  for (const check of runChecks(bill)) {
    if (check.result !== NO_MATCH) continue;
    const gap = Math.abs(check.difference);
    if (check.key === 'bill' && bill.fuel && Math.abs(gap - bill.fuel.amount) <= TOLERANCE)
      notes.push(
        `The gap of ${num(gap)} is the same as the total fuel adjustment, which this bill prints on its own line.`
      );
    else
      notes.push(
        `${check.name}: the numbers are ${num(gap)} apart. Compare them with the original bill, as one may be misread or printed elsewhere.`
      );
  }
  if (bill.dueDate === null) notes.push('The due date could not be read. Look for it on the original bill.');
  if (bill.payable === null)
    notes.push('The amount payable by the due date could not be read. Look for it on the original bill.');
  return notes;
}
