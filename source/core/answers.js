// The helpdesk's standard questions, answered by code so the arithmetic is always right.
// Each answer has a short lead and rows for the reply card (English and Urdu) and one full
// paragraph, `text`, which is what goes into level2.csv.
import {
  MONTHS,
  addMonths,
  dateName,
  list,
  monthName,
  monthNumber,
  num,
  one,
  percent,
  pkr,
  plural,
  round2,
  sum
} from './format.js';
import {
  SUMMER,
  WINTER,
  average,
  billParts,
  costFor,
  creditLeft,
  fixedCost,
  monthCost,
  nextMonth,
  paymentState,
  season,
  usageIn,
  yearlyCost
} from './facts.js';
import { isNet, isSolar } from './record.js';

export const QUESTIONS = [
  { key: 'why', label: 'Why is my bill this much?', tab: 'charges' },
  {
    key: 'late',
    id: 'Q4',
    asked: "If I don't pay on time, what late payment surcharges will be added?",
    label: 'What happens if I pay late?',
    tab: 'payments'
  },
  {
    key: 'year',
    id: 'Q5',
    asked: 'Am I consuming more units than in the same month last year?',
    label: 'Am I using more than last year?',
    tab: 'usage'
  },
  {
    key: 'average',
    id: 'Q6',
    asked: 'What are my average monthly units consumed, and how does this month compare?',
    label: 'How does this month compare with my average?',
    tab: 'usage'
  },
  {
    key: 'highest',
    id: 'Q2',
    asked: 'Which month in the last 12 months had the highest units consumed?',
    label: 'Which month was my highest?',
    tab: 'usage'
  },
  {
    key: 'fuel',
    id: 'Q3',
    asked: 'How much fuel adjustment am I being charged (shown as FPA or FCA on the bill), and for which month?',
    label: 'What is the fuel adjustment?',
    tab: 'charges'
  },
  {
    key: 'paying',
    id: 'Q8',
    asked: 'Looking at the payments for the 12 months shown on the bill, have I been paying every bill?',
    label: 'Have I been paying every bill?',
    tab: 'payments'
  },
  {
    key: 'trend',
    id: 'Q9',
    asked: 'Have my units consumed gone up or down over the last 3 months?',
    label: 'Has my usage gone up or down lately?',
    tab: 'usage'
  },
  {
    key: 'season',
    id: 'Q7',
    asked: 'How many more units do I consume in summer (June-August) than in winter (December-February)?',
    label: 'How much more do I use in summer?',
    tab: 'usage'
  },
  {
    key: 'next',
    id: 'Q10',
    asked: 'Based on the 12 months trend, how many units should I expect to consume next month?',
    label: 'What should I expect next month?',
    tab: 'usage'
  },
  {
    key: 'same',
    id: 'Q12',
    asked: 'If I consume the same units as last month, what would my bill be roughly?',
    label: 'What if I use the same as last month?',
    tab: 'usage'
  },
  {
    key: 'save',
    id: 'Q11',
    asked: 'If I wanted to spread my electricity cost evenly across the year, how much should I set aside each month?',
    label: 'How much should I set aside each month?',
    tab: 'payments'
  },
  {
    key: 'solar',
    id: 'Q1',
    asked: 'Is this a net-metered (solar) connection or a standard connection? How did you tell?',
    label: 'Is this a net metering connection?',
    tab: 'meter'
  }
];

const units = (v) => `${num(v)} ${Math.abs(v) === 1 ? 'unit' : 'units'}`;
const unitsUr = (v) => `${num(v)} یونٹ`;
const rs = (v) => `${num(v)} روپے`;
const net = (bill) =>
  isNet(bill) &&
  join(
    'These are net units: units used minus units sent back to the grid, so a month below zero means more was sent back than used.',
    bill.unitsPrinted === null &&
      bill.units !== null &&
      `The bill does not print this month’s net total, so ${num(bill.units)} is worked out from its four readings, taking the first two as used and the last two as sent back.`
  );
const answer = (lead, rows, text, leadUr, rowsUr) => ({ lead, rows, text, ur: { lead: leadUr, rows: rowsUr } });
const missing = (text, ur) => answer(text, [], text, ur, []);
const noHistory = () =>
  missing(
    'The bill does not show enough past months to answer this.',
    'اس بل پر اتنے پچھلے مہینے درج نہیں کہ اس کا جواب دیا جا سکے۔'
  );
const noUnits = () =>
  missing(
    'The units for this month are not readable on the bill, so this cannot be worked out.',
    'اس بل پر اس مہینے کے یونٹ واضح نہیں، اس لیے یہ حساب ممکن نہیں۔'
  );
const join = (...parts) => parts.filter(Boolean).join(' ');

const ANSWERS = {
  why(bill) {
    const credit = creditLeft(bill),
      month = bill.month ? monthName(bill.month) : 'this month';
    if (bill.payable === null)
      return missing('The amount payable is not readable on this bill.', 'اس بل پر قابل ادائیگی رقم واضح نہیں۔');
    if (bill.payable <= 0) {
      const rows = [['This month’s bill', pkr(bill.currentBill ?? 0)]],
        ur = [['اس مہینے کا بل', rs(bill.currentBill ?? 0)]];
      if (bill.arrears < 0) {
        rows.unshift(['Credit from before', pkr(-bill.arrears)]);
        ur.unshift(['پچھلا کریڈٹ', rs(-bill.arrears)]);
      }
      if (credit) {
        rows.push(['Credit left', pkr(credit)]);
        ur.push(['باقی کریڈٹ', rs(credit)]);
      }
      const lead = `You have nothing to pay for ${month}. Your credit covered the bill:`;
      return answer(
        lead,
        rows,
        `${lead.slice(0, -1)}. ${rows.map(([a, b]) => `${a}: ${b}`).join('. ')}.`,
        `${month} کے لیے آپ کو کچھ ادا نہیں کرنا۔ بل آپ کے کریڈٹ سے پورا ہو گیا:`,
        ur
      );
    }
    const parts = billParts(bill).sort((a, b) => b.amount - a.amount);
    const lead = `Your ${bill.provider ?? 'electricity'} bill for ${month} is ${pkr(bill.payable)}. It is made up of:`;
    return answer(
      lead,
      parts.map((p) => [p.name, pkr(p.amount)]),
      `${lead} ${list(parts.map((p) => `${p.name.toLowerCase()} ${pkr(p.amount)}`))}.`,
      `${month} کا بل ${rs(bill.payable)} ہے۔ تفصیل:`,
      parts.map((p) => [p.nameUr, rs(p.amount)])
    );
  },

  solar(bill) {
    const back = bill.readings.filter((r) => r.direction === 'sent_back').length,
      below = bill.usage.filter((r) => r.units < 0);
    if (isSolar(bill)) {
      const rows = [],
        ur = [];
      if (bill.netMeteringLabel) {
        rows.push(['Printed on the bill', bill.netMeteringLabel]);
        ur.push(['بل پر درج', bill.netMeteringLabel]);
      }
      if (bill.readings.length > 1) {
        rows.push(['Meter readings', `${bill.readings.length} pairs, not one`]);
        ur.push(['میٹر ریڈنگ', `ایک کے بجائے ${bill.readings.length}`]);
      }
      if (below.length) {
        rows.push(['Past months below zero', `${below.length} of ${bill.usage.length}`]);
        ur.push(['صفر سے کم مہینے', `${bill.usage.length} میں سے ${below.length}`]);
      }
      const how = [
        bill.netMeteringLabel && `the bill prints “${bill.netMeteringLabel}”`,
        back
          ? 'the meter section lists units sent back to the grid as well as units used'
          : bill.readings.length > 1 &&
            `the meter section has ${bill.readings.length} pairs of readings instead of one`,
        below.length &&
          `${below.length} of the past ${bill.usage.length} months show units below zero (for example ${num(below[0].units)} in ${monthName(below[0].month)}), which happens when more electricity is sent back than used`
      ].filter(Boolean);
      return answer(
        'Yes, this is a net metering (solar) connection. We can tell because:',
        rows,
        `This is a net-metered (solar) connection. We can tell because ${list(how)}.`,
        'جی ہاں، یہ نیٹ میٹرنگ (سولر) کنکشن ہے:',
        ur
      );
    }
    const reading =
      bill.readings.length > 1
        ? `the meter section lists only electricity used (${list(bill.readings.map((r) => r.label || 'one reading'))}), with no export or solar reading`
        : bill.readings.length
          ? `the meter section has a single pair of readings (${num(bill.readings[0].previous ?? 0)} to ${num(bill.readings[0].current ?? 0)}) for electricity used, with no export or solar reading`
          : 'the bill has no export or solar reading';
    const history = bill.usage.length ? ` and none of the past ${bill.usage.length} months shows units below zero` : '';
    return answer(
      'This looks like a standard connection, not net metering. The bill shows:',
      [
        ['Units sent back', 'None'],
        ['Meter readings', bill.readings.length > 1 ? 'Electricity used only' : 'One pair'],
        ...(bill.usage.length ? [['Past months below zero', 'None']] : [])
      ],
      `This is a standard connection, not a net-metered (solar) one. We can tell because the bill does not mention net metering, ${reading}${history}.`,
      'یہ عام کنکشن لگتا ہے، نیٹ میٹرنگ نہیں۔ بل کے مطابق:',
      [
        ['واپس بھیجے گئے یونٹ', 'درج نہیں'],
        ['میٹر ریڈنگ', bill.readings.length > 1 ? 'صرف استعمال شدہ بجلی' : 'ایک']
      ]
    );
  },

  highest(bill) {
    if (!bill.usage.length) return noHistory();
    const top = Math.max(...bill.usage.map((r) => r.units)),
      months = bill.usage.filter((r) => r.units === top),
      names = list(months.map((r) => monthName(r.month)));
    const now =
      bill.units !== null && bill.month
        ? ` This month, ${monthName(bill.month)}, is ${units(bill.units)}, ${bill.units > top ? 'which is higher still if you count it' : 'so it does not change the answer if you count it'}.`
        : '';
    return answer(
      `Your highest of the ${bill.usage.length} months before this bill was ${names}:`,
      [[names, units(top)], ...(bill.units !== null ? [['This month', units(bill.units)]] : [])],
      join(
        `${names} had the highest use, at ${units(top)}. This looks at the ${bill.usage.length} months before this bill, ${monthName(bill.usage[0].month)} to ${monthName(bill.usage.at(-1).month)}.${now}`,
        net(bill)
      ),
      `اس بل سے پہلے کے ${bill.usage.length} مہینوں میں سب سے زیادہ استعمال ${names} میں تھا:`,
      [[names, unitsUr(top)], ...(bill.units !== null ? [['اس مہینے', unitsUr(bill.units)]] : [])]
    );
  },

  fuel(bill) {
    const f = bill.fuel;
    if (!f)
      return missing(
        'This bill does not show a fuel adjustment (FPA or FCA) amount, or a month it would apply to.',
        'اس بل پر فیول ایڈجسٹمنٹ کی رقم یا مہینہ درج نہیں ہے۔'
      );
    const line = bill.charges.filter((c) => c.type === 'fpa'),
      base = sum(line.map((c) => c.amount)),
      taxed = bill.taxes.filter((t) => /fpa|fca/i.test(t.label));
    const split = taxed.length && Math.abs(base + sum(taxed.map((t) => t.amount)) - f.amount) <= 1;
    const month = f.month ? monthName(f.month) : null,
      name = bill.provider === 'KE' ? 'FCA' : 'FPA';
    const calc = f.units && f.rate && Math.abs(f.units * f.rate - (base || f.amount)) <= 1;
    const how = calc
      ? ` It is worked out on ${units(f.units)} at ${f.rate} per unit.`
      : f.rate
        ? ` The bill prints a rate of ${f.rate} per unit.`
        : f.units
          ? ` The bill says it is for ${units(f.units)} used in that month.`
          : '';
    const rows = [
      ['Fuel adjustment', pkr(f.amount)],
      ['For electricity used in', month ?? 'Not printed']
    ];
    if (split) rows.push(['Before tax', pkr(base)], ['Tax on it', pkr(sum(taxed.map((t) => t.amount)))]);
    return answer(
      `You are charged ${pkr(f.amount)} for fuel adjustment${month ? `, for ${month}` : ''}:`,
      rows,
      join(
        `You are charged ${pkr(f.amount)} in fuel adjustment (${name})${month ? ` for electricity used in ${month}` : ', but the bill does not show which month it is for'}.`,
        split && `That total is ${pkr(base)} plus ${list(taxed.map((t) => `${pkr(t.amount)} ${t.label}`))}.`,
        !split && base === f.amount && line.length > 0 && 'This is the amount before sales tax and duty.',
        how.trim()
      ),
      `اس بل میں ${month ? `${month} کے لیے ` : ''}فیول ایڈجسٹمنٹ:`,
      [
        ['فیول ایڈجسٹمنٹ', rs(f.amount)],
        ['کس مہینے کے لیے', month ?? 'درج نہیں']
      ]
    );
  },

  late(bill) {
    if (bill.payable !== null && bill.payable <= 0)
      return missing(
        'There is nothing to pay on this bill, so no late payment surcharge applies.',
        'اس بل پر کچھ ادا نہیں کرنا، اس لیے کوئی سرچارج نہیں لگے گا۔'
      );
    const steps = bill.late
      .filter((s) => s.payable !== null)
      .map((s) => ({
        ...s,
        surcharge: s.surcharge ?? (bill.payable === null ? null : round2(s.payable - bill.payable))
      }));
    if (!steps.length)
      return missing('This bill does not show a late payment surcharge.', 'اس بل پر تاخیر کا سرچارج درج نہیں ہے۔');
    const due = dateName(bill.dueDate) ?? 'the due date',
      cut = steps.length > 1 ? dateName(steps[0].until) : null,
      when = (i) =>
        steps.length === 1
          ? `After ${due}`
          : i === 0
            ? cut
              ? `Up to ${cut}`
              : 'Shortly after'
            : cut
              ? `After ${cut}`
              : 'Later';
    const rows = [
      [`By ${due}`, bill.payable === null ? 'Not readable' : pkr(bill.payable)],
      ...steps.map((s, i) => [when(i), pkr(s.payable), s.surcharge === null ? '' : `${pkr(s.surcharge)} surcharge`])
    ];
    const said = steps.map(
      (s, i) =>
        `${steps.length === 1 ? `after ${due}` : i === 0 ? (cut ? `if you pay after ${due} and up to ${cut}` : `if you pay soon after ${due}`) : cut ? `if you pay after ${cut}` : 'if you pay later than that'}, a surcharge of ${s.surcharge === null ? 'an amount not printed' : pkr(s.surcharge)} is added and you pay ${pkr(s.payable)}`
    );
    return answer(
      `Paying after ${due} adds a surcharge. You would pay:`,
      rows,
      join(
        `${bill.payable === null ? '' : `The bill is ${pkr(bill.payable)} if paid by ${due}.`} ${said.map((s) => s[0].toUpperCase() + s.slice(1)).join('. ')}.`.trim(),
        steps.length > 1 && !cut && 'The date where the higher surcharge starts is not printed clearly on this bill.'
      ),
      `${due} کے بعد سرچارج لگتا ہے۔ ادائیگی کی رقم:`,
      [
        [`${due} تک`, bill.payable === null ? 'واضح نہیں' : rs(bill.payable)],
        ...steps.map((s, i) => [
          steps.length === 1
            ? `${due} کے بعد`
            : i === 0
              ? cut
                ? `${cut} تک`
                : 'کچھ دن بعد'
              : cut
                ? `${cut} کے بعد`
                : 'اس کے بعد',
          rs(s.payable)
        ])
      ]
    );
  },

  year(bill) {
    if (bill.units === null || !bill.month) return noUnits();
    const month = addMonths(bill.month, -12),
      then = usageIn(bill, month);
    if (then === null)
      return missing(
        `The bill does not show units for ${monthName(month)}, so this month cannot be compared with last year.`,
        `اس بل پر ${monthName(month)} کے یونٹ درج نہیں، اس لیے پچھلے سال سے موازنہ ممکن نہیں۔`
      );
    const diff = bill.units - then,
      pc = then > 0 ? `, or about ${percent(diff, then)}` : '';
    const rows = [
        [monthName(month), units(then)],
        [monthName(bill.month), units(bill.units)]
      ],
      ur = [
        [monthName(month), unitsUr(then)],
        [monthName(bill.month), unitsUr(bill.units)]
      ];
    if (diff) {
      rows.push([
        'Difference',
        `${units(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`,
        then > 0 ? `About ${percent(diff, then)}` : ''
      ]);
      ur.push(['فرق', `${unitsUr(Math.abs(diff))} ${diff > 0 ? 'زیادہ' : 'کم'}`]);
    }
    return answer(
      diff > 0
        ? 'Yes, you used more than last year:'
        : diff < 0
          ? 'No, you used less than last year:'
          : 'No, your usage is the same as last year:',
      rows,
      join(
        `${diff > 0 ? 'Yes, you are using more.' : diff < 0 ? 'No, you are using less.' : 'No, it is the same.'} ${monthName(bill.month)} shows ${units(bill.units)} and ${monthName(month)} shows ${units(then)}${diff ? `, so usage is ${diff > 0 ? 'up' : 'down'} by ${units(Math.abs(diff))}${pc}` : ''}.`,
        net(bill)
      ),
      diff > 0
        ? 'جی ہاں، آپ نے پچھلے سال سے زیادہ بجلی استعمال کی:'
        : diff < 0
          ? 'جی نہیں، آپ نے پچھلے سال سے کم بجلی استعمال کی:'
          : 'استعمال پچھلے سال جتنا ہی ہے:',
      ur
    );
  },

  average(bill) {
    const avg = average(bill);
    if (!avg) return noHistory();
    if (bill.units === null) return noUnits();
    const diff = bill.units - avg.value,
      side = diff > 0 ? 'above' : 'below',
      pc = avg.value > 0 ? percent(diff, avg.value) : null,
      all = (avg.total + bill.units) / (avg.months + 1);
    const span = `${monthName(bill.usage[0].month)} to ${monthName(bill.usage.at(-1).month)}`;
    return answer(
      Math.abs(diff) < 0.5 ? 'This month is about the same as your average:' : `This month is ${side} your average:`,
      [
        [`Average of the previous ${avg.months} months`, `${one(avg.value)} units`],
        ['This month', units(bill.units)],
        ['Difference', `${one(Math.abs(diff))} units ${diff > 0 ? 'more' : 'less'}`, pc ? `About ${pc}` : '']
      ],
      join(
        `Your average is about ${one(avg.value)} units a month. That is ${units(avg.total)} over the ${avg.months} months before this bill (${span}), divided by ${avg.months}. This month is ${units(bill.units)}, which is ${one(Math.abs(diff))} units ${side} the average${pc ? `, or about ${pc}` : ''}. If you count this month too, the average over ${avg.months + 1} months is ${one(all)} units.`,
        net(bill)
      ),
      'آپ کی اوسط سے موازنہ:',
      [
        [`پچھلے ${avg.months} مہینوں کی اوسط`, `${one(avg.value)} یونٹ`],
        ['اس مہینے', unitsUr(bill.units)],
        ['فرق', `${one(Math.abs(diff))} یونٹ ${diff > 0 ? 'زیادہ' : 'کم'}`]
      ]
    );
  },

  season(bill) {
    const s = season(bill, SUMMER),
      w = season(bill, WINTER);
    if (!s || !w)
      return missing(
        'The bill does not show all six months (June to August and December to February), so summer and winter cannot be compared.',
        'اس بل پر گرمی اور سردی کے تمام مہینے درج نہیں، اس لیے موازنہ ممکن نہیں۔'
      );
    const diff = round2(s.total - w.total),
      say = (rows) =>
        rows
          .map((r) => `${MONTHS[monthNumber(r.month) - 1].slice(0, 3)} ${r.month.slice(0, 4)}: ${num(r.units)}`)
          .join(', ');
    const more = diff > 0 ? 'more' : 'fewer';
    return answer(
      diff >= 0 ? 'You use more in summer:' : 'You use less in summer:',
      [
        ['Summer, June to August', units(s.total), `${one(s.average)} a month`],
        ['Winter, December to February', units(w.total), `${one(w.average)} a month`],
        ['Difference', units(Math.abs(diff)), `${one(Math.abs(diff) / 3)} a month`]
      ],
      join(
        `You used ${units(Math.abs(diff))} ${more} in summer than in winter, which is about ${one(Math.abs(diff) / 3)} ${more} a month. Summer adds up to ${units(s.total)} (${say(s.rows)}) and winter to ${units(w.total)} (${say(w.rows)}).${w.total > 0 && s.total / w.total >= 1.1 ? ` Summer use was about ${one(s.total / w.total)} times winter use.` : ''}`,
        net(bill)
      ),
      diff >= 0 ? 'آپ گرمیوں میں زیادہ بجلی استعمال کرتے ہیں:' : 'آپ گرمیوں میں کم بجلی استعمال کرتے ہیں:',
      [
        ['گرمی، جون تا اگست', unitsUr(s.total)],
        ['سردی، دسمبر تا فروری', unitsUr(w.total)],
        ['فرق', unitsUr(Math.abs(diff))]
      ]
    );
  },

  paying(bill) {
    const rows = bill.payments,
      n = rows.length;
    if (!n) return missing('This bill does not show past payments.', 'اس بل پر پچھلی ادائیگیاں درج نہیں ہیں۔');
    const by = (state) => rows.filter((r) => paymentState(r) === state),
      none = by('none'),
      part = by('part'),
      credit = by('credit');
    const span = `${monthName(rows[0].month)} to ${monthName(rows.at(-1).month)}`,
      only =
        n < 12
          ? `This bill shows payments for only ${plural(n, 'month')} (${span}), not 12, so earlier months cannot be confirmed.`
          : '';
    if (credit.length === n)
      return missing(
        join(`No payment was needed. Each of the ${n} past bills shown was in credit.`, only),
        `کسی ادائیگی کی ضرورت نہیں تھی۔ پچھلے ${n} بلوں میں سے ہر ایک کریڈٹ میں تھا۔`
      );
    const over = rows.filter((r) => r.paid > r.billed + 1),
      gaps = [...none, ...part].sort((a, b) => a.month.localeCompare(b.month));
    const inCredit = credit.length
      ? `${list(credit.map((r) => monthName(r.month)))} ${credit.length > 1 ? 'were' : 'was'} in credit (${credit.map((r) => pkr(r.billed)).join(', ')}), so no payment was due then.${credit.some((r) => r.paid) ? ` ${list(credit.filter((r) => r.paid).map((r) => `${pkr(r.paid)} was still paid in ${monthName(r.month)}`))}.` : ''}`
      : '';
    const extra = over.filter((r) => r.billed > 0).length
      ? `In ${list(over.filter((r) => r.billed > 0).map((r) => `${monthName(r.month)} (billed ${num(r.billed)}, paid ${num(r.paid)})`))} the payment was more than the bill.`
      : '';
    const stamp = bill.paidStamp
      ? `This month’s bill also carries a PAID stamp for ${pkr(bill.paidStamp.amount)}.`
      : '';
    if (!gaps.length)
      return answer(
        `Yes. The bill shows a payment for ${n < 12 ? `each of the ${n} past months it lists` : `each of the last ${n} months`}${n < 12 ? ', but it does not list all 12:' : credit.length ? ' where one was due.' : '.'}`,
        n < 12 ? rows.map((r) => [monthName(r.month), `${pkr(r.paid)} paid`, `${pkr(r.billed)} billed`]) : [],
        join(
          n < 12
            ? `Yes, for the months the bill shows. ${rows.map((r) => `${monthName(r.month)}: billed ${pkr(r.billed)}, paid ${pkr(r.paid)}`).join('. ')}.`
            : `Yes. The bill shows a payment for every month from ${span}${credit.length ? ' in which one was due' : ''}. Billed amounts add up to ${pkr(sum(rows.map((r) => r.billed)))} and payments to ${pkr(sum(rows.map((r) => r.paid ?? 0)))}.`,
          inCredit,
          extra,
          only,
          stamp
        ),
        n < 12
          ? `جی ہاں، بل پر درج ${n} مہینوں کی ادائیگی ہوئی ہے۔ باقی مہینے درج نہیں:`
          : `جی ہاں۔ بل پر پچھلے ${n} مہینوں کی ادائیگی درج ہے۔`,
        n < 12 ? rows.map((r) => [monthName(r.month), rs(r.paid)]) : []
      );
    const show = (r) => (r.paid ? `${pkr(r.paid)} of ${pkr(r.billed)}` : 'No payment shown');
    return answer(
      `Not every one. The bill shows ${none.length ? `no payment for ${none.length}` : `a part payment for ${part.length}`} of the ${n < 12 ? n : `last ${n}`} months:`,
      gaps.map((r) => [monthName(r.month), show(r), r.paid ? '' : `${pkr(r.billed)} billed`]),
      join(
        `No, not every bill. Of the ${n} months shown (${span}), ${none.length ? `${none.length} ${none.length > 1 ? 'have' : 'has'} no payment: ${list(none.map((r) => `${monthName(r.month)} (billed ${pkr(r.billed)})`))}` : ''}${none.length && part.length ? '. ' : ''}${part.length ? `${list(part.map((r) => `${monthName(r.month)} was paid in part (${num(r.paid)} of ${num(r.billed)})`))}` : ''}.${n - gaps.length - credit.length ? ` The other ${n - gaps.length - credit.length} show a payment.` : ''}`,
        none.length > 0 &&
          'An unpaid amount is normally carried into the next bill, so a later payment may have covered it.',
        bill.arrears > 1 && `This bill still carries ${pkr(bill.arrears)} in arrears.`,
        bill.arrears !== null &&
          Math.abs(bill.arrears) <= 1 &&
          'This bill shows no arrears, so nothing is still owed from before.',
        inCredit,
        extra,
        only,
        stamp
      ),
      `بل کے مطابق ان مہینوں کی مکمل ادائیگی درج نہیں:`,
      gaps.map((r) => [monthName(r.month), rs(r.billed)])
    );
  },

  trend(bill) {
    if (bill.units === null || !bill.month) return noUnits();
    const months = [addMonths(bill.month, -2), addMonths(bill.month, -1), bill.month],
      values = months.map((m) => usageIn(bill, m));
    if (values.includes(null)) return noHistory();
    const [a, b, c] = values,
      diff = c - a,
      up = diff > 0;
    const steady = (b > a && c > b) || (b < a && c < b),
      head =
        diff === 0
          ? 'It ended where it started'
          : steady
            ? `${up ? 'Up' : 'Down'} each month`
            : `${up ? 'Up' : 'Down'} overall, but not every month`;
    const step = (from, to) =>
      to === from ? 'stayed the same' : `${to > from ? 'rose' : 'fell'} by ${num(Math.abs(to - from))}`;
    return answer(
      `${head}:`,
      months.map((m, i) => [monthName(m), units(values[i])]),
      join(
        `${head}. Your units were ${list(months.map((m, i) => `${num(values[i])} in ${monthName(m)}`))}. They ${step(a, b)} and then ${steady ? step(b, c).replace(/^(rose|fell) /, '') : step(b, c)}${diff ? `, so this month is ${units(Math.abs(diff))} ${up ? 'higher' : 'lower'} than ${monthName(months[0])}${a > 0 ? `, or about ${percent(diff, a)}` : ''}` : ''}. This takes the last 3 months as this bill and the two before it.`,
        net(bill)
      ),
      diff === 0
        ? 'مجموعی طور پر برابر:'
        : steady
          ? up
            ? 'ہر مہینے اضافہ ہوا:'
            : 'ہر مہینے کمی ہوئی:'
          : up
            ? 'مجموعی طور پر اضافہ، مگر ہر مہینے نہیں:'
            : 'مجموعی طور پر کمی، مگر ہر مہینے نہیں:',
      months.map((m, i) => [monthName(m), unitsUr(values[i])])
    );
  },

  next(bill) {
    const n = nextMonth(bill);
    if (!n) return bill.units === null ? noUnits() : noHistory();
    const [low, high] = [n.then, bill.units].sort((a, b) => a - b);
    return answer(
      `This is an estimate for ${monthName(n.month)}, halfway between this month and the same month last year:`,
      [
        [monthName(n.lastYear), units(n.then)],
        ['This month', units(bill.units)],
        ['Estimate', `around ${units(n.estimate)}`]
      ],
      join(
        `As an estimate, expect around ${units(n.estimate)} in ${monthName(n.month)}${high - low > 1 ? `, most likely between ${num(low)} and ${num(high)}` : ''}. This is halfway between ${monthName(n.lastYear)}, the same month last year (${units(n.then)}), which shows the season, and this month (${units(bill.units)}), which shows how you use electricity now. Weather and habits can change it.`,
        net(bill)
      ),
      `یہ ${monthName(n.month)} کا اندازہ ہے، اس مہینے اور پچھلے سال کے اسی مہینے کے درمیان:`,
      [
        [monthName(n.lastYear), unitsUr(n.then)],
        ['اس مہینے', unitsUr(bill.units)],
        ['اندازہ', `تقریباً ${unitsUr(n.estimate)}`]
      ]
    );
  },

  save(bill) {
    const credit = creditLeft(bill),
      year = yearlyCost(bill);
    if (bill.payable !== null && bill.payable <= 0) {
      const covers = credit && bill.currentBill > 0 ? Math.floor(credit / bill.currentBill) : null;
      if (!covers)
        return missing(
          'Nothing for now. This bill has nothing to pay, because credit covered it.',
          'فی الحال کچھ نہیں۔ یہ بل کریڈٹ سے پورا ہو گیا۔'
        );
      return answer(
        'Nothing for now. This is an estimate, if every bill is like this month’s:',
        [
          ['Credit left', pkr(credit)],
          ['This month’s bill', pkr(bill.currentBill)],
          ['Your credit would cover', `${covers} more ${covers === 1 ? 'bill' : 'bills'}`]
        ],
        `Nothing for now. You have ${pkr(credit)} in credit and this month’s bill is ${pkr(bill.currentBill)}. As an estimate, that credit would cover ${plural(covers, 'more bill')} like this one.`,
        'فی الحال کچھ نہیں۔ یہ ایک اندازہ ہے:',
        [
          ['باقی کریڈٹ', rs(credit)],
          ['اس مہینے کا بل', rs(bill.currentBill)]
        ]
      );
    }
    if (year) {
      const paidBasis = year.basis === 'paid',
        total = paidBasis ? year.paid : year.billed,
        other = Math.round((paidBasis ? year.billed : year.paid) / 12),
        n = bill.payments;
      return answer(
        `This is an estimate, based on what you ${paidBasis ? 'paid' : 'were billed'} over the last 12 months:`,
        [
          [paidBasis ? 'Paid in 12 months' : 'Billed in 12 months', pkr(total)],
          ['Set aside each month', `around ${pkr(year.monthly)}`]
        ],
        join(
          `As an estimate, set aside around ${pkr(year.monthly)} a month. You ${paidBasis ? 'paid' : 'were billed'} ${pkr(total)} over the 12 months from ${monthName(n[0].month)} to ${monthName(n.at(-1).month)}, and dividing that by 12 gives ${pkr(round2(total / 12))}.`,
          paidBasis
            ? `We used payments because unpaid bills are carried into later ones, so adding up every bill (${pkr(year.billed)}, or ${pkr(other)} a month) would count some amounts twice.`
            : Math.abs(other - year.monthly) > year.monthly * 0.02 &&
                `Payments over the same months came to ${pkr(year.paid)}, or ${pkr(other)} a month.`,
          bill.arrears > 1 && `This does not include the ${pkr(bill.arrears)} still owed from before.`,
          'Future prices may differ.'
        ),
        'یہ پچھلے 12 مہینوں کی بنیاد پر ایک اندازہ ہے:',
        [
          [paidBasis ? '12 مہینوں کی ادائیگی' : '12 مہینوں کے بل', rs(total)],
          ['ہر مہینے الگ رکھیں', `تقریباً ${rs(year.monthly)}`]
        ]
      );
    }
    const avg = average(bill),
      cost = avg && costFor(bill, avg.value);
    if (cost === null || !avg)
      return missing('The bill does not show enough to estimate this.', 'اس بل سے یہ اندازہ ممکن نہیں۔');
    const known = [...bill.payments.map((r) => r.billed), monthCost(bill)],
      recent = Math.round(sum(known) / known.length);
    return answer(
      'This is an estimate, based on your average units at this bill’s cost:',
      [
        ['Average use', `${one(avg.value)} units a month`],
        ['Set aside each month', `around ${pkr(cost)}`]
      ],
      join(
        `As an estimate, set aside around ${pkr(cost)} a month. The bill does not list 12 months of amounts, so this uses your average of ${one(avg.value)} units a month (${avg.months} months) at this bill’s own cost: ${working(bill, avg.value, cost)}.`,
        bill.payments.length > 0 &&
          `For comparison, the ${known.length} bills shown, including this one, average ${pkr(recent)}.`,
        'Prices per unit change with use, so treat it as a guide.'
      ),
      'یہ آپ کے اوسط یونٹ اور اسی بل کے خرچ کی بنیاد پر اندازہ ہے:',
      [
        ['اوسط استعمال', `${one(avg.value)} یونٹ`],
        ['ہر مہینے الگ رکھیں', `تقریباً ${rs(cost)}`]
      ]
    );
  },

  same(bill) {
    if (!bill.month) return noHistory();
    const month = addMonths(bill.month, -1),
      then = usageIn(bill, month);
    if (then === null) return noHistory();
    if (isNet(bill))
      return answer(
        'We can’t estimate this from the bill, because it doesn’t show the price paid for units you send back.',
        [[monthName(month), units(then)]],
        `This cannot be estimated from the bill. ${monthName(month)} shows ${units(then)} after taking off what the solar panels sent back, and the bill does not show the price paid for those units.`,
        'اس بل سے یہ اندازہ ممکن نہیں، کیونکہ واپس بھیجے گئے یونٹ کی قیمت بل پر درج نہیں۔',
        [[monthName(month), unitsUr(then)]]
      );
    const cost = costFor(bill, then);
    if (cost === null) return noUnits();
    const last = bill.payments.find((r) => r.month === month),
      old = bill.arrears > 1;
    return answer(
      `This is an estimate, using this bill’s own cost per unit${old ? ' and leaving out old dues' : ''}:`,
      [
        [`Units in ${monthName(month)}`, units(then)],
        ['Your bill would be', `around ${pkr(cost)}`]
      ],
      join(
        `As an estimate, around ${pkr(cost)}. We took last month as ${monthName(month)}, when you used ${units(then)}, and used this bill’s own cost: ${working(bill, then, cost)}.`,
        isSolar(bill) &&
          'This is the cost of the electricity used, before anything is taken off for solar units sent back.',
        old && `This leaves out the ${pkr(bill.arrears)} of earlier dues.`,
        last &&
          last.billed > 0 &&
          (bill.payments.some((r) => ['none', 'part'].includes(paymentState(r)))
            ? ''
            : `The bill for ${monthName(month)} was ${pkr(last.billed)}.`),
        `If you mean this bill’s own ${units(bill.units)}, it would be about ${pkr(Math.round(monthCost(bill)))} again.`
      ),
      `یہ اسی بل کے فی یونٹ خرچ کی بنیاد پر اندازہ ہے${old ? '، پرانے بقایاجات کے بغیر' : ''}:`,
      [
        [`${monthName(month)} کے یونٹ`, unitsUr(then)],
        ['بل', `تقریباً ${rs(cost)}`]
      ]
    );
  }
};

function working(bill, count, cost) {
  const total = monthCost(bill),
    fixed = fixedCost(bill),
    each = (total - fixed) / bill.units,
    n = Number.isInteger(count) ? num(count) : one(count);
  return fixed
    ? `${pkr(fixed)} fixed, plus ${n} units at about ${pkr(each)} each (${pkr(round2(total - fixed))} ÷ ${num(bill.units)} units, taxes included), which comes to about ${pkr(cost)}`
    : `${n} units at about ${pkr(each)} each (${pkr(total)} ÷ ${num(bill.units)} units, taxes included)`;
}

export const answerFor = (bill, key) => ({ key, ...ANSWERS[key](bill) });

const plain = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const RULES = [
  ['solar', /net.?meter|solar connection|standard connection/],
  ['season', /summer|winter/],
  ['save', /set aside|evenly|spread .*(cost|bill)|budget/],
  ['same', /same (units |usage |amount )?as last month|same units/],
  ['next', /next month/],
  ['paying', /paying every|paid every|missed .*(payment|bill)|unpaid (bill|month)|been paying/],
  ['late', /pay(ing)? late|late payment|after the due|don t pay on time|surcharges? will/],
  ['fuel', /fuel|\bfpa\b|\bfca\b/],
  ['trend', /last (3|three) months|gone up or down|lately/],
  ['year', /same month last year|than last year/],
  ['average', /average/],
  ['highest', /highest|used the most/],
  ['why', /^why is my (bill|electricity bill)( so| this)? (high|much|big)|made up of/]
];
/** Match a typed question to a standard one. Only clear matches; everything else goes to the AI. */
export function matchQuestion(text) {
  const t = plain(text),
    same = QUESTIONS.find((q) => plain(q.label) === t);
  return same?.key ?? RULES.find(([, rule]) => rule.test(t))?.[0] ?? null;
}

/** The answer for a level2.csv row, found by question id. */
export function answerLevel2(bill, questionId, question) {
  const known = QUESTIONS.find((q) => q.id === questionId);
  if (!known || matchQuestion(question) !== known.key) return null;
  return answerFor(bill, known.key).text;
}
