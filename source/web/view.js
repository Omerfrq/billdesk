// Works out what the bill screen shows. Plain functions, no page code, so tests can cover them.
import { addMonths, dateName, monthName, monthShort, num, pkr, plural, round2, sum } from '../core/format.js';
import { average, billParts, creditLeft, paymentState, usageIn } from '../core/facts.js';
import { MATCH, NO_MATCH, needsReview, runChecks } from '../core/checks.js';
import { isNet, isSolar, toLevel1 } from '../core/record.js';

/** Today in Pakistan, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const daysFrom = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** What the customer would pay today, going by the dates on the bill. */
export function dueState(bill, now = today()) {
  if (bill.payable === null) return { kind: 'unknown' };
  if (bill.payable <= 0) return { kind: 'credit', amount: creditLeft(bill) };
  if (bill.paidStamp && bill.paidStamp.amount >= bill.payable - 1) return { kind: 'paid', amount: bill.payable };
  if (!bill.dueDate) return { kind: 'open', amount: bill.payable, line: 'The due date could not be read' };
  const days = daysFrom(now, bill.dueDate);
  if (days >= 0)
    return {
      kind: 'open',
      step: 0,
      amount: bill.payable,
      line: `Due ${dateName(bill.dueDate)}, ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`
    };
  const steps = lateSteps(bill),
    i = steps.findIndex((s) => !s.until || s.until >= now),
    step = i < 0 ? steps.length : i + 1,
    late = -days;
  return {
    kind: 'overdue',
    step,
    amount: steps[step - 1]?.amount ?? bill.payable,
    line: `Overdue by ${late > 60 ? `${Math.floor(late / 30.4)} months` : plural(late, 'day')}`
  };
}
const lateSteps = (bill) =>
  bill.late.map((s) => ({
    until: s.until,
    surcharge: s.surcharge,
    amount: s.payable ?? round2(bill.payable + s.surcharge)
  }));

/** The payment steps: by the due date, then each late one. */
export function paySteps(bill) {
  const late = lateSteps(bill);
  return [
    {
      when: bill.dueDate ? `By ${dateName(bill.dueDate)}` : 'By the due date',
      amount: pkr(bill.payable),
      extra: 'No surcharge'
    },
    ...late.map((s, i) => ({
      when:
        i === late.length - 1 && late.length > 1
          ? 'After that'
          : s.until
            ? `Up to ${dateName(s.until)}`
            : 'After the due date',
      amount: pkr(s.amount),
      extra: s.surcharge === null ? 'Late surcharge included' : `${pkr(s.surcharge)} surcharge`
    }))
  ];
}

export const COLORS = {
  elec: 'var(--blue)',
  tax: 'var(--c-tax)',
  fuel: 'var(--c-fuel)',
  fixed: 'var(--c-fixed)',
  other: 'var(--c-other)',
  due: 'var(--c-due)',
  left: 'var(--c-due)',
  rest: 'var(--faint)'
};

const about = (bill, key) => {
  const subsidy = sum(bill.charges.filter((c) => c.type === 'subsidy').map((c) => c.amount));
  const names = bill.taxes
    .filter((t) => !/fpa/i.test(t.label))
    .sort((a, b) => b.amount - a.amount)
    .map(
      (t) =>
        ({
          gst: 'GST',
          electricity_duty: 'electricity duty',
          income_tax: 'income tax',
          municipal_tax: 'municipal tax'
        })[t.type] ?? t.label
    );
  const taxes = [...new Set(names)].join(', ').replace(/, ([^,]*)$/, ' and $1');
  return {
    elec: subsidy
      ? `After a subsidy of ${pkr(-subsidy)}`
      : bill.taxes.length
        ? bill.units === null
          ? ''
          : `${num(bill.units)} units${isNet(bill) ? '' : ' used'}`
        : 'Charges before tax, printed as one total',
    fixed: 'Set by the connection, not by units used',
    fuel: bill.fuel?.month ? `Fuel cost change for ${monthName(bill.fuel.month)}` : 'Change in fuel cost',
    other: 'Quarterly adjustment and surcharge',
    tax: taxes ? taxes[0].toUpperCase() + taxes.slice(1) : 'Printed as one total',
    due: 'Carried forward from earlier bills',
    rest: 'Small differences and items on other parts of the bill'
  }[key];
};

/** The charges tab: two headline halves, one strip and a list under it. */
export function chargesView(bill) {
  const parts = billParts(bill),
    credit = bill.payable !== null && bill.payable <= 0,
    left = creditLeft(bill) ?? 0;
  const own = parts.filter((p) => p.key !== 'due' && p.amount > 0).sort((a, b) => b.amount - a.amount),
    due = parts.find((p) => p.key === 'due'),
    off = parts.filter((p) => p.amount < 0 && (p.key !== 'due' || !credit));
  const strip = credit
    ? [...own, ...(left ? [{ key: 'left', name: 'Credit left', amount: left }] : [])]
    : [...own, ...(due?.amount > 0 ? [due] : [])];
  const total = sum(strip.map((p) => p.amount)) || 1,
    share = (v) => (v / total < 0.01 ? 'under 1%' : `${Math.round((v / total) * 100)}%`);
  let at = 0;
  const shown = strip.map((p) => {
    const width = (p.amount / total) * 100,
      middle = at + width / 2;
    at += width;
    return {
      ...p,
      width,
      middle,
      color: COLORS[p.key],
      text: `${pkr(p.amount)}, ${share(p.amount)} of the ${credit ? 'credit' : 'bill'}`
    };
  });
  const tail = shown.find((p) => p.key === 'due' || p.key === 'left'),
    first = tail ? null : (shown.find((p) => p.key === 'elec') ?? shown[0]),
    big = [...shown].sort((a, b) => b.amount - a.amount)[0];
  const ordered = first ? [first, ...shown.filter((p) => p !== first)] : shown;
  at = 0;
  for (const p of ordered) {
    p.middle = at + p.width / 2;
    at += p.width;
  }
  const rest = round2(total - (tail ?? first ?? { amount: 0 }).amount);
  const printed = (v) => (v === null ? 'Not printed' : num(v).replace('-', '−')),
    rows = (list) => list.map((l) => [l.label, printed(l.amount)]);
  return {
    head: credit
      ? left || bill.arrears < 0
        ? 'Your credit covered this month’s bill'
        : 'Nothing to pay this month'
      : big
        ? `${big.name}${big.name.endsWith('s') ? ' are ' : ' is '}${share(big.amount)} of this bill`
        : 'No charges could be read',
    sub: credit
      ? bill.arrears < 0
        ? `${pkr(-bill.arrears)} credit from before, less this month’s bill`
        : ''
      : change(bill),
    halves: tail
      ? [
          ['This month', rest],
          [tail.key === 'left' ? 'Credit left' : 'Unpaid from before', tail.amount]
        ]
      : first
        ? [
            [first.name, first.amount],
            ['Added on top', rest]
          ]
        : [],
    strip: ordered,
    listHead: tail ? 'What makes up this month' : 'What is added on top',
    rows: [...ordered.filter((p) => p !== tail && p !== first), ...off].map((p) => ({
      ...p,
      color: COLORS[p.key],
      about: p.key === 'due' ? 'Paid extra or credited on earlier bills' : about(bill, p.key),
      amount: num(p.amount).replace('-', '−')
    })),
    lineCount: bill.charges.length + bill.taxes.length,
    tables: [
      { name: 'Charges', rows: rows(bill.charges), total: ['Total charges', printed(bill.totalCharges)] },
      { name: 'Taxes', rows: rows(bill.taxes), total: ['Total taxes', printed(bill.totalTaxes)] },
      {
        name: 'Bill',
        rows: [
          ['Current bill', printed(bill.currentBill)],
          ['Earlier dues or credit', printed(bill.arrears)],
          ['Payable by the due date', printed(bill.payable)],
          ['Payable after the due date', printed(toLevel1(bill).payable_after_due_date)]
        ]
      }
    ]
  };
}

function change(bill) {
  const month = bill.month && addMonths(bill.month, -12),
    then = month && usageIn(bill, month);
  if (then === null || then === undefined || bill.units === null || isNet(bill)) return '';
  const d = round2(bill.units - then),
    before = bill.payments.find((p) => p.month === month)?.billed ?? null,
    name = `${monthName(month).split(' ')[0]} last year`;
  const more =
    before === null || before <= 0 || Math.abs(bill.arrears ?? 0) > 100 ? null : round2(bill.payable - before);
  const units =
    d === 0 ? `Same units as ${name}` : `${num(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'} units than ${name}`;
  return more
    ? `${units}${d > 0 === more > 0 ? ', and ' : ', but '}${pkr(Math.abs(more))} ${more > 0 ? 'more' : 'less'} to pay`
    : units;
}

const HEIGHT = 180;
export function usageView(bill) {
  if (!bill.month) return null;
  const now = bill.month,
    months = Array.from({ length: 13 }, (_, i) => addMonths(now, i - 12)),
    rows = months.map((month) => ({ month, units: usageIn(bill, month) })),
    known = rows.filter((r) => r.units !== null).map((r) => r.units);
  if (known.length < 2) return null;
  const net = isNet(bill),
    top = Math.max(...known, 1),
    low = Math.min(...known, 0),
    px = HEIGHT / (top - low),
    zero = top * px;
  const past = bill.usage.map((r) => r.units),
    mean = average(bill)?.value ?? 0,
    spread = Math.sqrt(past.reduce((t, u) => t + (u - mean) ** 2, 0) / (past.length || 1));
  const odd = (r) => !net && r.month !== now && r.units > mean * 1.3 && r.units > mean + 1.5 * spread,
    peak = (r) => r.units === top || (net && r.units === low);
  const used = bill.readings.filter((r) => r.direction !== 'sent_back'),
    back = bill.readings.filter((r) => r.direction === 'sent_back'),
    last = rows[0].units,
    up = last > 0 ? Math.round(((bill.units - last) / last) * 100) : null,
    lastName = monthName(rows[0].month);
  return {
    net,
    zero,
    height: HEIGHT,
    average: net ? null : { top: zero - mean * px, text: `Average ${num(Math.round(mean))} units a month` },
    unusual: rows.some(odd),
    head:
      bill.units === null
        ? 'This month’s units could not be read'
        : net || up === null
          ? `${num(bill.units)} ${net ? 'net ' : ''}units this month`
          : up === 0
            ? `Usage is the same as ${lastName}`
            : `Usage is ${up > 0 ? 'up' : 'down'} ${Math.abs(up)}% on ${lastName}`,
    sub: net
      ? 'Units used, minus units sent back to the grid'
      : last === null
        ? ''
        : `${num(bill.units ?? 0)} units this month, ${num(last)} a year ago`,
    used,
    back,
    bars: rows.map((r, i) => {
      const u = r.units ?? 0,
        size = r.units === null ? 0 : Math.max(2, Math.abs(u) * px),
        show = r.units !== null && (r.month === now || (!net && i === 0) || peak(r) || odd(r));
      return {
        ...r,
        letter: monthShort(r.month)[0],
        rest: monthShort(r.month).slice(1),
        size,
        top: u < 0 ? zero : zero - size,
        below: u < 0,
        label: show ? num(Math.abs(u)) : '',
        color:
          u < 0
            ? 'var(--c-tax)'
            : r.month === now
              ? COLORS.elec
              : odd(r)
                ? 'var(--odd)'
                : net
                  ? 'var(--bar3)'
                  : i === 0
                    ? 'var(--bar2)'
                    : 'var(--bar)',
        name: monthName(r.month),
        facts:
          r.units === null
            ? [['', 'Not shown on the bill', '']]
            : net
              ? [['', u < 0 ? 'Units sent back' : 'Units used', num(Math.abs(u))]]
              : [
                  ['', 'Units', num(u)],
                  ['', 'Against average', `${num(Math.abs(Math.round(u - mean)))} ${u < mean ? 'below' : 'above'}`]
                ],
        tip: `${monthName(r.month)}: ${r.units === null ? 'not shown on the bill' : net ? `${num(Math.abs(u))} units ${u < 0 ? 'sent back' : 'used'}, net` : `${num(u)} units${odd(r) ? ', unusually high' : ''}`}`
      };
    })
  };
}

const whole = (n) => num(Math.round(n)).replace('-', '−');
export function paymentsView(bill) {
  const cells = bill.payments.map((r) => ({
    month: r.month,
    year: r.month.slice(0, 4),
    name: monthName(r.month).split(' ')[0],
    state: paymentState(r),
    billed: whole(r.billed),
    paid: r.paid === null ? '–' : whole(r.paid)
  }));
  const count = (s) => cells.filter((c) => c.state === s).length,
    none = count('none'),
    part = count('part'),
    n = cells.length;
  if (!n) return { cells, head: 'No past payments on this bill', note: 'The bill doesn’t print a payment history.' };
  if (count('credit') === n)
    return { cells, head: `All of the last ${n} bills were in credit`, note: 'No payment was needed.' };
  return {
    cells,
    head: none
      ? `No payment shown for ${none} of the last ${n} months`
      : part
        ? `${plural(part, 'bill')} of the last ${n} ${part === 1 ? 'was' : 'were'} paid in part`
        : `Every one of the last ${n} bills ${count('credit') ? 'was paid or in credit' : 'shows a payment'}`,
    note: none || part ? 'An unpaid amount is normally added to the next bill.' : ''
  };
}

/** The numbers behind one check, as [name, amount] rows. Empty when the check isn't one simple sum. */
function sumRows(bill, { key, difference }) {
  if (difference === null) return [];
  if (key === 'charges' || key === 'taxes') return bill[key].map((r) => [r.label, r.amount]);
  if (key === 'bill')
    return [
      ['Charges', bill.totalCharges],
      ['Taxes', bill.totalTaxes]
    ];
  const read = bill.readings;
  if (read.length > 1 && read.some((r) => r.direction !== 'used')) return [];
  if (read.length === 1 && (read[0].multiplier ?? 1) === 1)
    return [
      ['Reading now', read[0].current],
      ['Reading before', -read[0].previous]
    ];
  return read.map((r, i) => [
    `${r.label || `Reading ${i + 1}`}: ${num(r.current)} − ${num(r.previous)}${(r.multiplier ?? 1) === 1 ? '' : `, × ${num(r.multiplier)}`}`,
    round2((r.current - r.previous) * (r.multiplier ?? 1))
  ]);
}

export function checksView(bill) {
  const checks = runChecks(bill),
    count = (r) => checks.filter((c) => c.result === r).length,
    bad = count(NO_MATCH),
    good = count(MATCH),
    cant = 4 - bad - good;
  const head = bad
    ? bad === 1
      ? 'One figure needs a look'
      : `${bad} figures need a look`
    : cant
      ? `${good} ${good === 1 ? 'check matches' : 'checks match'}, ${cant} can’t be checked`
      : 'All four checks match';
  return {
    head,
    checks: checks.map((c) => {
      const shown = { units: bill.units, charges: bill.totalCharges, taxes: bill.totalTaxes, bill: bill.currentBill }[
          c.key
        ],
        rows = sumRows(bill, c);
      return {
        ...c,
        shown,
        rows,
        ours: rows.length ? round2(shown + c.difference) : null,
        dot: c.result === MATCH ? 'good' : c.result === NO_MATCH ? 'look' : 'none'
      };
    })
  };
}

export function meterFacts(bill) {
  const rows = bill.readings.map((r, i) => [
    bill.readings.length === 1 ? 'Reading' : r.label && !/^energy$/i.test(r.label) ? r.label : `Reading ${i + 1}`,
    `${r.previous === null ? '?' : num(r.previous)} to ${r.current === null ? '?' : num(r.current)}${r.units !== null ? `, ${num(r.units)} units` : ''}`
  ]);
  const extra = [
    ['Reading date', dateName(bill.readingDate)],
    ['Issue date', dateName(bill.issueDate)],
    ['Tariff', bill.tariff],
    ['Sanctioned load', bill.load === null ? null : `${num(bill.load)} kW`],
    ['Net metering', bill.netMeteringLabel],
    ['Earlier dues or credit', bill.arrears === null ? null : pkr(bill.arrears)]
  ];
  return {
    head:
      bill.units === null
        ? 'Units could not be read'
        : `${num(bill.units)} ${isNet(bill) ? 'net units' : 'units used'}`,
    note:
      isSolar(bill) && bill.unitsPrinted === null && bill.readings.length === 4
        ? 'The bill doesn’t label its four readings. We take the first two as units used and the last two as units sent back.'
        : '',
    rows: [...rows, ...extra.map(([a, v]) => [a, v || 'Not printed'])]
  };
}

/** Readings still waiting for a person, and whether this case needs a look. */
export const toConfirm = (item) => item.bill.unsure.filter((u) => !(u.key in (item.confirmed ?? {})));
export const status = (item) => (needsReview(item.bill) ? 'review' : 'ready');
export const openPoints = (item) =>
  runChecks(item.bill).filter((c) => c.result === NO_MATCH).length +
  toConfirm(item).length +
  (item.bill.dueDate === null) +
  (item.bill.payable === null);

/** Try a different value for one total and say whether the bill's own sums agree. */
export function tryValue(bill, key, value) {
  const next = { ...bill, [key]: value, ...(key === 'units' && { unitsPrinted: value }) };
  if (['arrears', 'payable'].includes(key)) {
    if (next.currentBill === null) return { next, ok: null, text: '' };
    const both = sum([next.currentBill, next.arrears ?? 0]),
      withFuel = sum([both, next.fuel?.amount ?? 0]),
      total = Math.abs(withFuel - next.payable) < Math.abs(both - next.payable) ? withFuel : both;
    return {
      next,
      ok: Math.abs(total - next.payable) <= 2,
      text: `This month’s bill and earlier dues come to ${num(total)}, bill shows ${num(next.payable)}`
    };
  }
  const check = runChecks(next).find((c) => c.key === (key === 'units' ? 'units' : 'bill'));
  return { next, ok: check.result === MATCH ? true : check.result === NO_MATCH ? false : null, text: check.working };
}
export const title = (item) =>
  `${item.bill.provider ?? 'Unknown'} ${item.bill.month ? monthName(item.bill.month) : 'bill'}`;
