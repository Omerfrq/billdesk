// From the AI's transcription to a clean bill record, and from a record to the Level 1 JSON.
import { parseAmount, parseDate, parseMonth, addMonths } from './format.js';
import { CHARGE_TYPES, TAX_TYPES } from './schema.js';

/** Labels are free text, so drop anything that could be an ID number. */
const safe = (label) =>
  String(label ?? '')
    .replace(/\d[\d\s-]{6,}\d/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

const lines = (rows, types, fallback) =>
  rows
    .map((row) => ({
      type: types.includes(row.type) ? row.type : fallback,
      label: safe(row.label),
      amount: parseAmount(row.amount)
    }))
    .filter((row) => row.amount)
    // Bills print subsidies as plain numbers, but they take money off.
    .map((row) => (row.type === 'subsidy' ? { ...row, amount: -Math.abs(row.amount) } : row));

const byMonth = (rows) =>
  [...new Map(rows.filter((r) => r.month).map((r) => [r.month, r])).values()].sort((a, b) =>
    a.month.localeCompare(b.month)
  );

/**
 * Some LESCO net metering bills list four unlabelled readings and never print a total. We take the
 * first two as units used (off-peak, peak) and the last two as units sent back, which is the usual
 * order. This is only for answers: Level 1 keeps the total as null because it is not printed.
 */
function netUnits(readings) {
  if (readings.length !== 4 || readings.some((r) => r.previous === null || r.current === null)) return null;
  return (
    Math.round(
      readings.reduce((total, r, i) => total + (i < 2 ? 1 : -1) * (r.current - r.previous) * (r.multiplier ?? 1), 0) *
        100
    ) / 100
  );
}

/** The last day of a late payment step. Bills also print it as "21-Apr - 23-Apr", without a year. */
function lateDate(text, dueDate) {
  const whole = parseDate(text);
  if (whole) return whole;
  const last = text.match(/\d{1,2}[\s-]*[a-z]{3,9}(?:[\s-]*(?:\d{4}|\d{2}))?(?=\s*$)/i)?.[0];
  if (!last) return null;
  if (parseDate(last)) return parseDate(last);
  if (!dueDate) return null;
  // The first such day after the due date, so a January step on a December bill gets the next year.
  const year = Number(dueDate.slice(0, 4));
  return [year, year + 1].map((y) => parseDate(`${last}-${y}`)).find((date) => date && date > dueDate) ?? null;
}

export function toRecord(raw) {
  const month = parseMonth(raw.bill_month);
  const readings = raw.readings
    .map((r) => ({
      label: safe(r.label),
      direction: r.direction,
      previous: parseAmount(r.previous),
      current: parseAmount(r.current),
      multiplier: parseAmount(r.multiplier),
      units: parseAmount(r.units)
    }))
    .filter((r) => r.previous !== null || r.current !== null);
  const unitsPrinted = parseAmount(raw.units_consumed);
  const late = raw.late_payments
    .map((step) => ({
      until: lateDate(step.until, parseDate(raw.due_date)),
      surcharge: parseAmount(step.surcharge),
      payable: parseAmount(step.payable)
    }))
    .filter((step) => step.payable !== null || step.surcharge !== null);
  const usage = byMonth(
    raw.usage_history
      .map((r) => ({ month: parseMonth(r.month), units: parseAmount(r.units) }))
      .filter((r) => r.units !== null)
  );
  const fuel = {
    amount: parseAmount(raw.fuel_adjustment.amount),
    month: parseMonth(raw.fuel_adjustment.month),
    units: parseAmount(raw.fuel_adjustment.units),
    rate: parseAmount(raw.fuel_adjustment.rate)
  };
  const stamp = parseAmount(raw.paid_stamp.amount);
  return {
    provider: raw.provider === 'unknown' ? null : raw.provider,
    tariff: safe(raw.tariff) || null,
    load: parseAmount(raw.sanctioned_load),
    month,
    readingDate: parseDate(raw.reading_date),
    issueDate: parseDate(raw.issue_date),
    dueDate: parseDate(raw.due_date),
    readings,
    unitsPrinted,
    units: unitsPrinted ?? netUnits(readings),
    charges: lines(raw.charges, CHARGE_TYPES, 'other'),
    totalCharges: parseAmount(raw.total_charges),
    taxes: lines(raw.taxes, TAX_TYPES, 'other_tax'),
    totalTaxes: parseAmount(raw.total_taxes),
    currentBill: parseAmount(raw.current_bill),
    arrears: parseAmount(raw.arrears),
    payable: parseAmount(raw.payable_by_due_date),
    late,
    fuel: fuel.amount ? fuel : null,
    // The 12 months before this bill. The bill's own month is kept in `units`.
    usage: month ? usage.filter((r) => r.month < month && r.month >= addMonths(month, -12)) : usage,
    payments: byMonth(
      raw.payment_history
        .map((r) => ({ month: parseMonth(r.month), billed: parseAmount(r.billed), paid: parseAmount(r.paid) }))
        .filter((r) => r.billed !== null && (!month || r.month < month))
    ),
    netMeteringLabel: safe(raw.net_metering_label) || null,
    paidStamp: stamp === null ? null : { amount: stamp, date: parseDate(raw.paid_stamp.date) },
    unsure: []
  };
}

/** The exact Level 1 object from the participant guide, section 5.1. */
export function toLevel1(bill) {
  const [first] = bill.readings;
  const lateAmounts = bill.late.map((step) => step.payable).filter((v) => v !== null);
  const line = ({ type, amount }) => ({ type, amount });
  return {
    provider: bill.provider,
    tariff: bill.tariff,
    sanctioned_load_kw: bill.load,
    bill_month: bill.month,
    reading_date: bill.readingDate,
    issue_date: bill.issueDate,
    due_date: bill.dueDate,
    previous_reading: first?.previous ?? null,
    current_reading: first?.current ?? null,
    units_consumed: bill.unitsPrinted,
    charges: bill.charges.map(line),
    total_charges: bill.totalCharges,
    taxes: bill.taxes.map(line),
    total_taxes: bill.totalTaxes,
    current_bill: bill.currentBill,
    arrears: bill.arrears,
    payable_within_due_date: bill.payable,
    payable_after_due_date: lateAmounts.length ? Math.max(...lateAmounts) : null
  };
}

export const isSolar = (bill) =>
  !!bill.netMeteringLabel ||
  bill.readings.some((r) => r.direction === 'sent_back') ||
  bill.usage.some((r) => r.units < 0) ||
  (bill.units ?? 0) < 0;
/** True when past units go below zero, so units are used minus sent back. Some net metering bills list only units used. */
export const isNet = (bill) => bill.usage.some((r) => r.units < 0) || (isSolar(bill) && bill.unitsPrinted === null);
