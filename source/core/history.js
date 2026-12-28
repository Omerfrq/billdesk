// Finds where each past month is printed on the photo. Old rows are often too faint to read, but a table's rows are
// evenly spaced, so a few rows that were read give the place of the rest.
import { addMonths, monthShort, parseAmount } from './format.js';

const middle = ([, top, , bottom]) => (top + bottom) / 2,
  center = ([left, , right]) => (left + right) / 2;
const amount = (text) => parseAmount(text.replace(/^[^\d-]+|[^\d]+$/g, ''));
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** The evenly spaced line that most points agree with. Points are { i, at }, `i` being the row. Null without enough proof. */
function spacing(points, [least, most]) {
  let best = null;
  for (const a of points)
    for (const b of points) {
      if (b.i <= a.i) continue;
      const step = (b.at - a.at) / (b.i - a.i);
      if (Math.abs(step) < least || Math.abs(step) > most) continue;
      const on = points.filter((p) => Math.abs(p.at - (a.at + step * (p.i - a.i))) < Math.abs(step) * 0.3),
        rows = new Set(on.map((p) => p.i)).size;
      if (!best || rows > best.rows || (rows === best.rows && on.length > best.on.length))
        best = { on, rows, step, start: a.at - step * a.i };
    }
  if (!best || best.on.length < 3 || best.rows < 2) return null;
  // Straighten the line through every point that agreed.
  const mi = best.on.reduce((t, p) => t + p.i, 0) / best.on.length,
    ma = best.on.reduce((t, p) => t + p.at, 0) / best.on.length;
  const step =
    best.on.reduce((t, p) => t + (p.i - mi) * (p.at - ma), 0) / best.on.reduce((t, p) => t + (p.i - mi) ** 2, 0);
  return { ...best, step, start: ma - step * mi };
}

/** One column of months, one row each. Returns { month: box }, or null. */
function rowsOf(months, values, page) {
  const points = months.flatMap((month, i) =>
    page
      .filter((w) => values[month].includes(Math.abs(amount(w.text) ?? NaN)))
      .map((w) => ({ i, at: middle(w.box), box: w.box }))
  );
  // The same numbers can be printed elsewhere, so only look at words that share a column.
  const line = spacing(points, [0.008, 0.04]);
  if (!line) return null;
  const mid = median(line.on.map((p) => center(p.box))),
    on = line.on.filter((p) => Math.abs(center(p.box) - mid) < 0.3),
    tall = Math.abs(line.step);
  const names = page.filter(
    (w) =>
      /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d\d\/\d\d$)/i.test(w.text) &&
      on.some((p) => Math.abs(middle(w.box) - p.at) < tall * 0.5 && p.box[0] > w.box[0] && p.box[0] - w.box[0] < 0.3)
  );
  const left = Math.min(...on.map((p) => p.box[0]), ...names.map((w) => w.box[0])) - 0.006,
    right = Math.max(...on.map((p) => p.box[2])) + 0.006;
  return Object.fromEntries(
    months.map((month, i) => {
      const y = line.start + line.step * i;
      return [month, [left, y - tall * 0.5, right, y + tall * 0.5]];
    })
  );
}

/** A bar chart with the months' names along the bottom. */
function barsOf(months, page) {
  const isName = (w) =>
    months.some((m) => w.text.slice(0, 3).toLowerCase() === monthShort(m).toLowerCase() && w.text.length < 5);
  for (const first of page.filter(isName)) {
    const row = page.filter((w) => isName(w) && Math.abs(middle(w.box) - middle(first.box)) < 0.006);
    const points = row.flatMap((w) =>
      months.flatMap((m, i) =>
        monthShort(m).toLowerCase() === w.text.slice(0, 3).toLowerCase() ? [{ i, at: center(w.box), box: w.box }] : []
      )
    );
    const line = spacing(points, [0.02, 0.09]);
    if (!line || line.step < 0 || line.rows < 8) continue;
    const low = median(line.on.map((p) => p.box[3])) + 0.004,
      half = line.step / 2;
    return Object.fromEntries(
      months.map((m, i) => {
        const x = line.start + line.step * i;
        return [m, [x - half, low - 0.075, x + half, low]];
      })
    );
  }
  return null;
}

const wide = (boxes) => [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...boxes.map((b) => b[i])));

/** `rows` has a box per month in the table, `bars` one per month in the usage chart (KE). `area` is roughly where the table is when its rows can't be placed. */
export function historyOn(bill, page) {
  const values = {},
    add = (month, ...list) => {
      (values[month] ??= []).push(...list.filter((v) => v !== null && Math.abs(v) >= 100).map(Math.abs));
    };
  bill.usage.forEach((r) => add(r.month, r.units));
  bill.payments.forEach((r) => add(r.month, r.billed, r.paid));
  // Bills with a year of payments print them in two halves, side by side.
  const paid = bill.payments.map((r) => r.month),
    half = paid.length > 6 ? Math.ceil(paid.length / 2) : paid.length;
  const parts = [paid.slice(0, half), paid.slice(half)]
    .filter((part) => part.length > 1)
    .map((part) => rowsOf(part, values, page) ?? {});
  // Both halves have the same columns, so they are equally wide even if a column wasn't read in one of them.
  const width = Math.max(0, ...parts.flatMap((part) => Object.values(part).map((b) => b[2] - b[0])));
  const rows = Object.fromEntries(
    parts.flatMap(Object.entries).map(([month, [l, t, , b]]) => [month, [l, t, Math.min(1, l + width), b]])
  );
  const bars =
    bill.month && bill.usage.length
      ? barsOf(
          Array.from({ length: 13 }, (_, i) => addMonths(bill.month, i - 12)),
          page
        )
      : null;
  const title = page.find((w) => /^history$/i.test(w.text)),
    found = Object.values(rows);
  const area = found.length
    ? wide(found)
    : title
      ? [
          Math.max(0, title.box[0] - 0.08),
          title.box[1],
          Math.min(1, title.box[0] + 0.6),
          Math.min(1, title.box[3] + 0.16)
        ]
      : null;
  return { bars, rows, area };
}
