// A short way to write down a bill as the AI would transcribe it. Values are read by hand from the photo.
const line = ([type, label, amount]) => ({ type, label, amount });
export const raw = (b) => ({
  readable: 'yes',
  provider: b.provider,
  tariff: b.tariff,
  sanctioned_load: b.load,
  bill_month: b.month,
  reading_date: b.read,
  issue_date: b.issue,
  due_date: b.due,
  readings: b.readings.map(([label, previous, current, units = '', direction = 'used', multiplier = '1']) => ({
    label,
    direction,
    previous,
    current,
    multiplier,
    units
  })),
  units_consumed: b.units,
  charges: b.charges.map(line),
  total_charges: b.totalCharges,
  taxes: (b.taxes ?? []).map(line),
  total_taxes: b.totalTaxes,
  current_bill: b.bill,
  arrears: b.arrears ?? '',
  payable_by_due_date: b.payable,
  late_payments: b.late.map(([until, surcharge, payable]) => ({ until, surcharge, payable })),
  fuel_adjustment: { amount: '', month: '', units: '', rate: '', ...b.fuel },
  usage_history: months(b.from, b.usage).map(([month, units]) => ({ month, units })),
  payment_history: months(b.paidFrom ?? b.from, b.payments).map(([month, pair]) => ({
    month,
    billed: pair[0],
    paid: pair[1]
  })),
  net_metering_label: b.netLabel ?? '',
  paid_stamp: { amount: b.stamp ?? '', date: '' },
  unsure: b.unsure ?? []
});
const NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const months = (from, values) => {
  const [y, m] = from.split('-').map(Number);
  return values.map((v, i) => [
    `${NAMES[(m - 1 + i) % 12]} ${y + Math.floor((m - 1 + i) / 12)}`,
    Array.isArray(v) ? v.map(String) : String(v)
  ]);
};
