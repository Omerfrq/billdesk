// Matches values from the bill record to words found on the photo, to show where a number is printed.
import { parseAmount } from './format.js';

const middle = ([, top, , bottom]) => (top + bottom) / 2;
const words = (label) => (label.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !['and', 'the', 'upto', 'units'].includes(w));

/** The word that shows `value`, preferring one on the same row as its label. Returns a box or null. */
function find(page, value, label) {
  if (!value) return null;
  const hits = page.filter((w) => { const n = parseAmount(w.text.replace(/^[^\d-]+|[^\dCR)]+$/gi, '')); return n !== null && Math.abs(Math.abs(n) - Math.abs(value)) < 0.005; });
  if (!hits.length) return null;
  const wanted = words(label);
  const scored = hits.map((hit) => {
    const height = hit.box[3] - hit.box[1], row = page.filter((w) => w !== hit && w.box[2] <= hit.box[0] + 0.01 && Math.abs(middle(w.box) - middle(hit.box)) < Math.max(height, 0.008));
    const match = row.filter((w) => wanted.some((want) => w.text.toLowerCase().includes(want)));
    return { hit, match, score: new Set(match.map((w) => w.text.toLowerCase())).size / Math.max(wanted.length, 1) };
  }).sort((a, b) => b.score - a.score);
  const { hit, match, score } = scored[0];
  if (!score && hits.length > 1) return null;
  const near = match.filter((w) => hit.box[0] - w.box[2] < 0.5), all = [hit, ...near].map((w) => w.box);
  return [Math.min(...all.map((b) => b[0])) - 0.006, Math.min(...all.map((b) => b[1])) - 0.004, Math.max(...all.map((b) => b[2])) + 0.006, Math.max(...all.map((b) => b[3])) + 0.004];
}

/** Boxes for each part of the bill, keyed the same way the screen names them. */
export function placesOn(bill, page) {
  const many = (rows) => rows.map(([value, label]) => find(page, value, label)).filter(Boolean);
  const type = (...types) => many(bill.charges.filter((c) => types.includes(c.type)).map((c) => [c.amount, c.label]));
  const taxes = many(bill.taxes.map((t) => [t.amount, t.label])), totalTax = many([[bill.totalTaxes, 'taxes duties total']]), totalCharges = many([[bill.totalCharges, 'net electricity charges total']]);
  const fuel = many([[bill.fuel?.amount, 'total fpa fca fuel price adjustment']]), meter = many(bill.readings.flatMap((r) => [[r.previous, 'energy'], [r.current, 'energy']]));
  const one = (value, label) => find(page, value, label);
  const fields = { totalTaxes: one(bill.totalTaxes, 'taxes duties total'), totalCharges: one(bill.totalCharges, 'net electricity charges total'), currentBill: one(bill.currentBill, 'current bill charges for month'), arrears: one(bill.arrears, 'arrears arrear previous dues'), payable: one(bill.payable, 'payable within due date amount'), units: one(bill.unitsPrinted, 'energy units consumed') };
  // These three are printed close together. When one can't be found, show the area around the others.
  const trio = ['totalCharges', 'totalTaxes', 'currentBill'], seen = trio.map((k) => fields[k]).filter(Boolean);
  if (seen.length && seen.length < 3) {
    const [l, t, r, b] = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...seen.map((box) => box[i])));
    if (b - t < 0.2) for (const k of trio) fields[k] ??= [l, Math.max(0, t - 0.03), r, Math.min(1, b + 0.03)];
  }
  return {
    // Single totals, for "Please confirm this reading".
    fields,
    elec: type('energy', 'subsidy'), fixed: type('fixed', 'meter_rent'), fuel: fuel.length ? fuel : type('fpa'), other: type('quarterly_adjustment', 'surcharge', 'other'),
    tax: taxes.length ? taxes : totalTax, due: many([[bill.arrears, 'arrears arrear previous dues']]),
    units: [...meter, ...many([[bill.unitsPrinted, 'energy units consumed']])], charges: [...type('energy', 'subsidy', 'fixed', 'meter_rent', 'fpa', 'quarterly_adjustment', 'surcharge', 'other'), ...totalCharges], taxes: [...taxes, ...totalTax],
    bill: [...totalCharges, ...totalTax, ...many([[bill.currentBill, 'current bill charges for month']])], payable: many([[bill.payable, 'payable within due date amount']]),
    late: many(bill.late.flatMap((s) => [[s.payable, 'payable after due date'], [s.surcharge, 'surcharge late']]))
  };
}

/** One box around several. */
export const around = (boxes) => (boxes.length ? [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...boxes.map((b) => b[i]))) : null);

/** The part of the bill that lists the charges and taxes, or null unless both were found. */
export function linesBox(places) {
  if (!places?.charges?.length || !places.taxes?.length) return null;
  const [l, t, r, b] = around([...places.charges, ...places.taxes, ...(places.bill ?? [])]);
  // Often only the amounts were found. Their names are printed to the left, and sit a little higher or lower when the photo is tilted.
  return r - l < 0.3 ? [Math.max(0, r - 0.4), t - 0.004, r, b + 0.018] : [l, t, r, b];
}
