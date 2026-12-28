// Matches values from the bill record to words found on the photo, to show where a number is printed.
import { parseAmount } from './format.js';
import { historyOn } from './history.js';

/** Goes up when more is found on a photo, so bills saved in a browser before that are looked at again. */
export const PLACES = 2;

const middle = ([, top, , bottom]) => (top + bottom) / 2;
const words = (label) =>
  (label.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !['and', 'the', 'upto', 'units'].includes(w));

/** The word that shows `value`, preferring one on the same row as its label. Returns a box or null. */
function find(page, value, label) {
  if (!value) return null;
  const hits = page.filter((w) => {
    const n = parseAmount(w.text.replace(/^[^\d-]+|[^\dCR)]+$/gi, ''));
    return n !== null && Math.abs(Math.abs(n) - Math.abs(value)) < 0.005;
  });
  if (!hits.length) return null;
  const wanted = words(label);
  const scored = hits
    .map((hit) => {
      const height = hit.box[3] - hit.box[1],
        row = page.filter(
          (w) =>
            w !== hit &&
            w.box[2] <= hit.box[0] + 0.01 &&
            Math.abs(middle(w.box) - middle(hit.box)) < Math.max(height, 0.008)
        );
      const match = row.filter((w) => wanted.some((want) => w.text.toLowerCase().includes(want)));
      return { hit, match, score: new Set(match.map((w) => w.text.toLowerCase())).size / Math.max(wanted.length, 1) };
    })
    .sort((a, b) => b.score - a.score);
  const { hit, match, score } = scored[0];
  if (!score && hits.length > 1) return null;
  const near = match.filter((w) => hit.box[0] - w.box[2] < 0.5),
    all = [hit, ...near].map((w) => w.box);
  return [
    Math.min(...all.map((b) => b[0])) - 0.006,
    Math.min(...all.map((b) => b[1])) - 0.004,
    Math.max(...all.map((b) => b[2])) + 0.006,
    Math.max(...all.map((b) => b[3])) + 0.004
  ];
}

const digits = (text) => String(text).replace(/\D/g, '');

/**
 * An amount read with one wrong digit, such as 458 for 498. Only accepted in the same column as amounts that were
 * found exactly, close to them, and when nothing else there could be it.
 */
function findNear(page, value, column) {
  const want = digits(value ? Math.abs(value) : '');
  if (want.length < 3) return null;
  const hits = page.filter(({ text, box }) => {
    const got = digits(text);
    return (
      /^[\d.,]+$/.test(text) &&
      got.length === want.length &&
      [...got].filter((d, i) => d !== want[i]).length === 1 &&
      column.some((c) => Math.abs(c[2] - 0.006 - box[2]) < 0.015 && Math.abs(middle(c) - middle(box)) < 0.12)
    );
  });
  return hits.length === 1 ? hits[0].box.map((v, i) => v + [-0.006, -0.004, 0.006, 0.004][i]) : null;
}

/** Boxes for each part of the bill, keyed the same way the screen names them. */
export function placesOn(bill, page) {
  const many = (rows) => rows.map(([value, label]) => find(page, value, label)).filter(Boolean);
  const type = (...types) => many(bill.charges.filter((c) => types.includes(c.type)).map((c) => [c.amount, c.label]));
  const column = many(bill.charges.map((c) => [c.amount, c.label])),
    total = (value, label) => find(page, value, label) ?? findNear(page, value, column),
    some = (box) => (box ? [box] : []);
  const taxes = many(bill.taxes.map((t) => [t.amount, t.label])),
    totalTax = some(total(bill.totalTaxes, 'taxes duties total')),
    totalCharges = some(total(bill.totalCharges, 'net electricity charges total')),
    currentBill = some(total(bill.currentBill, 'current bill charges for month'));
  const fuel = many([[bill.fuel?.amount, 'total fpa fca fuel price adjustment']]),
    meter = many(
      bill.readings.flatMap((r) => [
        [r.previous, 'energy'],
        [r.current, 'energy']
      ])
    );
  const one = (value, label) => find(page, value, label);
  const fields = {
    totalTaxes: totalTax[0] ?? null,
    totalCharges: totalCharges[0] ?? null,
    currentBill: currentBill[0] ?? null,
    arrears: one(bill.arrears, 'arrears arrear previous dues'),
    payable: one(bill.payable, 'payable within due date amount'),
    units: one(bill.unitsPrinted, 'energy units consumed')
  };
  // These three are printed close together. When one can't be found, show the area around the others.
  const trio = ['totalCharges', 'totalTaxes', 'currentBill'],
    seen = trio.map((k) => fields[k]).filter(Boolean);
  if (seen.length && seen.length < 3) {
    const [l, t, r, b] = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...seen.map((box) => box[i])));
    if (b - t < 0.2) for (const k of trio) fields[k] ??= [l, Math.max(0, t - 0.03), r, Math.min(1, b + 0.03)];
  }
  const due = many([[bill.arrears, 'arrears arrear previous dues']]);
  // What to pay by each date: the amount, and its surcharge if that is printed close by.
  const together = (boxes) =>
    boxes.filter((b) => Math.abs(middle(b) - middle(boxes[0])) < 0.08 && Math.abs(b[0] - boxes[0][0]) < 0.3);
  const payable = many([[bill.payable, 'payable within due date amount']]),
    steps = [
      payable,
      ...bill.late.map((s) =>
        together(
          many([
            [s.payable, 'payable after due date'],
            [s.surcharge, 'surcharge late']
          ])
        )
      )
    ];
  return {
    version: PLACES,
    steps,
    history: historyOn(bill, page),
    area: tableArea(page, [...column, ...taxes, ...totalTax, ...totalCharges, ...currentBill, ...due]),
    // Single totals, for "Please confirm this reading".
    fields,
    elec: type('energy', 'subsidy'),
    fixed: type('fixed', 'meter_rent'),
    fuel: fuel.length ? fuel : type('fpa'),
    other: type('quarterly_adjustment', 'surcharge', 'other'),
    tax: taxes.length ? taxes : totalTax,
    due,
    units: [...meter, ...many([[bill.unitsPrinted, 'energy units consumed']])],
    charges: [
      ...type('energy', 'subsidy', 'fixed', 'meter_rent', 'fpa', 'quarterly_adjustment', 'surcharge', 'other'),
      ...totalCharges
    ],
    taxes: [...taxes, ...totalTax],
    bill: [...totalCharges, ...totalTax, ...currentBill],
    payable,
    late: many(
      bill.late.flatMap((s) => [
        [s.payable, 'payable after due date'],
        [s.surcharge, 'surcharge late']
      ])
    )
  };
}

/** One box around several. */
export const around = (boxes) =>
  boxes.length ? [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...boxes.map((b) => b[i]))) : null;

/** Roughly where the charges are printed, for amounts that could not be found one by one. */
function tableArea(page, found) {
  if (found.length) {
    const [l, t, r, b] = around(found);
    return [l, Math.max(0, t - 0.03), r, Math.min(1, b + 0.03)];
  }
  // Nothing was readable, but the line that ends the table was.
  const last = page.find(
    (w) =>
      /^grand$/i.test(w.text) &&
      page.some(
        (o) =>
          /^total$/i.test(o.text) &&
          o.box[0] > w.box[0] &&
          o.box[0] - w.box[2] < 0.05 &&
          Math.abs(middle(o.box) - middle(w.box)) < 0.015
      )
  );
  if (!last) return null;
  const left = Math.max(0, last.box[0] - 0.02);
  return [left, Math.max(0, last.box[1] - 0.15), Math.min(1, left + 0.68), last.box[3] + 0.01];
}

/** The boxes for one thing on the screen: a part such as `tax`, `step:1`, `usage:2026-05` or `paid:2026-05`. */
export function boxesFor(places, key) {
  const [part, which] = key.split(':'),
    one = (box) => (box ? [box] : []),
    { bars, rows } = places?.history ?? {};
  if (!places) return [];
  if (part === 'check') return places[which] ?? [];
  if (part === 'step') return places.steps?.[which] ?? [];
  if (part === 'usage') return one((bars ?? rows)?.[which]);
  if (part === 'paid') return one(rows?.[which]);
  return places[part === 'left' ? 'payable' : part] ?? [];
}

/** Where to look on the photo for it. Falls back to the table it is printed in, or null. */
export function spotFor(places, key) {
  const table = /^(usage|paid):/.test(key)
    ? places?.history?.area
    : key.startsWith('step:')
      ? around(places?.payable ?? [])
      : places?.area;
  return around(boxesFor(places, key)) ?? table ?? null;
}

/** The part of the bill that lists the charges and taxes, or null unless both were found. */
export function linesBox(places) {
  if (!places?.charges?.length || !places.taxes?.length) return null;
  const [l, t, r, b] = around([...places.charges, ...places.taxes, ...(places.bill ?? [])]);
  // Often only the amounts were found. Their names are printed to the left, and sit a little higher or lower when the photo is tilted.
  return r - l < 0.3 ? [Math.max(0, r - 0.4), t - 0.004, r, b + 0.018] : [l, t, r, b];
}
