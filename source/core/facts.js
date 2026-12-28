// Figures worked out from a bill record. Everything here uses only numbers printed on the bill.
import { addMonths, monthNumber, round2, sum } from './format.js';
import { isNet, isSolar } from './record.js';

export const SUMMER = [6, 7, 8],
  WINTER = [12, 1, 2];

/** What this month added, leaving out dues or credit carried forward. */
export const monthCost = (bill) =>
  bill.payable !== null && (bill.payable !== 0 || !isSolar(bill))
    ? round2(bill.payable - (bill.arrears ?? 0))
    : bill.currentBill;
export const fixedCost = (bill) =>
  sum(bill.charges.filter((c) => c.type === 'fixed' || c.type === 'meter_rent').map((c) => c.amount));

/** Cost of `units` at this bill's own prices: fixed charges stay, the rest moves with units. */
export function costFor(bill, units) {
  const cost = monthCost(bill);
  if (cost === null || !(bill.units > 0) || units < 0 || isNet(bill)) return null;
  const fixed = fixedCost(bill);
  return Math.round(fixed + ((cost - fixed) / bill.units) * units);
}

export const usageIn = (bill, month) =>
  month === bill.month ? bill.units : (bill.usage.find((r) => r.month === month)?.units ?? null);

export function season(bill, months) {
  const rows = bill.usage.filter((r) => months.includes(monthNumber(r.month)));
  return rows.length === 3
    ? { rows, total: sum(rows.map((r) => r.units)), average: sum(rows.map((r) => r.units)) / 3 }
    : null;
}

export function average(bill) {
  if (!bill.usage.length) return null;
  const total = sum(bill.usage.map((r) => r.units));
  return { total, months: bill.usage.length, value: total / bill.usage.length };
}

export function nextMonth(bill) {
  if (!bill.month || bill.units === null) return null;
  const month = addMonths(bill.month, 1),
    lastYear = addMonths(bill.month, -11),
    then = usageIn(bill, lastYear);
  return then === null ? null : { month, lastYear, then, estimate: Math.round((then + bill.units) / 2) };
}

/** Sort each past month by what the payment column shows. */
export function paymentState(row) {
  if (row.billed <= 0) return 'credit';
  if (!row.paid) return 'none';
  return row.paid < row.billed - 1 ? 'part' : 'paid';
}

export function yearlyCost(bill) {
  const rows = bill.payments;
  if (rows.length < 12) return null;
  const billed = sum(rows.map((r) => r.billed)),
    paid = sum(rows.map((r) => r.paid ?? 0));
  // An unpaid bill is carried into the next one, so adding up the bills would count it twice.
  const unpaid = rows.some((r) => ['none', 'part'].includes(paymentState(r)));
  return {
    billed,
    paid,
    basis: unpaid ? 'paid' : 'billed',
    monthly: Math.round((unpaid ? paid : billed) / rows.length)
  };
}

const PART_NAMES = {
  elec: ['Electricity', 'بجلی'],
  fixed: ['Fixed charges', 'فکسڈ چارجز'],
  fuel: ['Fuel adjustment', 'فیول ایڈجسٹمنٹ'],
  other: ['Other charges', 'دیگر چارجز'],
  tax: ['Taxes', 'ٹیکس'],
  due: ['Earlier unpaid dues', 'پچھلے بقایاجات'],
  rest: ['Other items', 'دیگر رقم']
};

/** The bill split into a few plain parts that add up to the amount payable. */
export function billParts(bill) {
  const of = (...types) => sum(bill.charges.filter((c) => types.includes(c.type)).map((c) => c.amount));
  const fpaLine = of('fpa'),
    fpaTax = sum(bill.taxes.filter((t) => /fpa|fca/i.test(t.label)).map((t) => t.amount));
  const fuel = bill.fuel?.amount ?? fpaLine,
    taxInFuel = fpaLine && fpaTax && Math.abs(fpaLine + fpaTax - fuel) <= 1 ? fpaTax : 0;
  const amounts = {
    elec: bill.charges.length ? of('energy', 'subsidy') : (bill.totalCharges ?? 0),
    fixed: of('fixed', 'meter_rent'),
    fuel,
    other: of('quarterly_adjustment', 'surcharge', 'other'),
    tax: round2((bill.totalTaxes ?? sum(bill.taxes.map((t) => t.amount))) - taxInFuel),
    due: Math.abs(bill.arrears ?? 0) > 1 ? bill.arrears : 0
  };
  const rest = round2((bill.payable ?? 0) - sum(Object.values(amounts)));
  if (bill.payable !== null && Math.abs(rest) > 2 && !(bill.payable === 0 && amounts.due < 0)) amounts.rest = rest;
  return Object.entries(amounts)
    .filter(([, amount]) => amount)
    .map(([key, amount]) => ({
      key,
      amount,
      name: key === 'due' && amount < 0 ? 'Credit from before' : PART_NAMES[key][0],
      nameUr: key === 'due' && amount < 0 ? 'پچھلا کریڈٹ' : PART_NAMES[key][1]
    }));
}

/** Credit left on the account, or null when something is payable. */
export function creditLeft(bill) {
  if (bill.payable === null || bill.payable > 0) return null;
  if (bill.payable < 0) return -bill.payable;
  return null;
}
