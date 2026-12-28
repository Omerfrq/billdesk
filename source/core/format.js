// Turning printed text into values, and values back into readable text. No bill rules live here.

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (list) => round2(list.reduce((total, n) => total + n, 0));

/** "Rs. 19,964" -> 19964, "38209CR" -> -38209, "(12.50)" -> -12.5, "" or unreadable -> null. */
export function parseAmount(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const credit = /\bCR\b|\dCR\b/i.test(raw) || /^\(.*\)$/.test(raw);
  const cleaned = raw
    .replace(/rs\.?|pkr|kwh?|units?|cr\b/gi, '')
    .replace(/[,\s()]/g, '')
    .replace(/[\u2212\u2013]/g, '-');
  const match = cleaned.match(/^([+-]?)(\d+(?:\.\d+)?|\.\d+)(-?)$/);
  if (!match) return null;
  const value = Number(match[2]);
  const negative = credit || match[1] === '-' || match[3] === '-';
  return negative && value !== 0 ? -value : value;
}

const monthIndex = (word) =>
  word.length < 3 ? -1 : MONTHS.findIndex((m) => m.toLowerCase().startsWith(word.toLowerCase().slice(0, 3)));
const fullYear = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
const pad = (n) => String(n).padStart(2, '0');

/** "22nd Sep 2026", "12-OCT-26", "04/05/26" (day first) or "2026-09-22" -> "2026-09-22". Anything unclear -> null. */
export function parseDate(text) {
  const raw = String(text ?? '').trim();
  let day, month, year, m;
  if ((m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = raw.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]*([a-z]{3,9})[\s\-/.,]*(\d{4}|\d{2})$/i)))
    [day, month, year] = [Number(m[1]), monthIndex(m[2]) + 1, fullYear(m[3])];
  else if ((m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/)))
    [day, month, year] = [Number(m[1]), Number(m[2]), fullYear(m[3])];
  else return null;
  const real = new Date(Date.UTC(year, month - 1, day));
  if (!month || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** "SEP 26", "Apr-2026", "08/26" or "2026-09" -> "2026-09". */
export function parseMonth(text) {
  const raw = String(text ?? '').trim();
  let m, month, year;
  if ((m = raw.match(/^(\d{4})-(\d{1,2})$/))) [year, month] = [Number(m[1]), Number(m[2])];
  else if ((m = raw.match(/^([a-z]{3,9})[\s\-/.,']*(\d{4}|\d{2})$/i)))
    [month, year] = [monthIndex(m[1]) + 1, fullYear(m[2])];
  else if ((m = raw.match(/^(\d{1,2})\s*[/-]\s*(\d{4}|\d{2})$/))) [month, year] = [Number(m[1]), fullYear(m[2])];
  else return null;
  return month >= 1 && month <= 12 ? `${year}-${pad(month)}` : null;
}

export const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number),
    t = y * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
};
export const monthNumber = (ym) => Number(ym.slice(5));
export const monthName = (ym) => `${MONTHS[monthNumber(ym) - 1]} ${ym.slice(0, 4)}`;
export const monthShort = (ym) => MONTHS[monthNumber(ym) - 1].slice(0, 3);
export const dateName = (iso) =>
  iso ? `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : null;
export const dateShort = (iso) =>
  iso ? `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}` : null;

/** 1678.5 -> "1,678.50", 1910 -> "1,910". */
export const num = (v) => {
  const n = round2(v);
  return n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
};
export const one = (v) => (Math.round(v * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
export const pkr = (v) => (v < 0 ? `-PKR ${num(-v)}` : `PKR ${num(v)}`);
export const percent = (part, whole) => `${((Math.abs(part) / Math.abs(whole)) * 100).toFixed(1)}%`;
export const list = (items) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
export const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
