// The shape the AI must fill in. Every value is the printed TEXT ("38209CR", "22nd Sep 2026"),
// never a converted number: the model copies, and record.js does the converting.

const text = (description) => ({ type: 'string', description });
const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false
});
const array = (properties, description) => ({ type: 'array', description, items: object(properties) });

export const CHARGE_TYPES = [
  'energy',
  'fixed',
  'fpa',
  'quarterly_adjustment',
  'surcharge',
  'meter_rent',
  'subsidy',
  'other'
];
export const TAX_TYPES = ['gst', 'electricity_duty', 'income_tax', 'municipal_tax', 'other_tax'];

export const BILL_SCHEMA = object({
  readable: {
    type: 'string',
    enum: ['yes', 'too_blurry', 'not_a_bill'],
    description: 'too_blurry only if the main amounts cannot be read at all.'
  },
  provider: { type: 'string', enum: ['KE', 'LESCO', 'IESCO', 'unknown'] },
  tariff: text('Tariff code exactly as printed, keeping its upper and lower case, such as A1-R or A-1a(01).'),
  sanctioned_load: text('Sanc Load, S.Load or San Load. Not the connected load or MDI.'),
  bill_month: text('Such as SEP 26.'),
  reading_date: text('The meter reading date.'),
  issue_date: text('The issue date.'),
  due_date: text('The last date to pay without a surcharge.'),
  readings: array(
    {
      label: text('The row label, such as "Energy - Off Peak". Empty if the row has none.'),
      direction: {
        type: 'string',
        enum: ['used', 'sent_back', 'not_labelled'],
        description:
          'sent_back for export or generation rows on a net metering bill. not_labelled if the bill prints several rows without saying what they are.'
      },
      previous: text('Previous reading.'),
      current: text('Present or current reading.'),
      multiplier: text('MF. Empty if not printed.'),
      units: text('Units printed for this row.')
    },
    'One entry per row of the meter table, in printed order.'
  ),
  units_consumed: text('Units billed for this month.'),
  charges: array(
    {
      type: { type: 'string', enum: CHARGE_TYPES },
      label: text('The English line label.'),
      amount: text('Printed amount.')
    },
    'Lines in the charges section, before its subtotal. Leave out blank lines, zero lines and the subtotals themselves.'
  ),
  total_charges: text(
    'Printed subtotal of the charges section: "Electricity Charges" (KE), "TOTAL" under LESCO/IESCO CHARGES, or "Net Electricity Charges".'
  ),
  taxes: array(
    {
      type: { type: 'string', enum: TAX_TYPES },
      label: text('The English line label.'),
      amount: text('Printed amount.')
    },
    'Lines in the tax or government section. Empty if the bill prints only one combined tax amount.'
  ),
  total_taxes: text('Printed tax subtotal, or the single combined tax amount.'),
  current_bill: text('Amount for this month only, before arrears.'),
  arrears: text(
    'Previous dues or arrears, with the printed sign or CR. If printed as "amount / age", give the amount only. Empty if blank.'
  ),
  payable_by_due_date: text('Payable within due date, or Amount Due.'),
  late_payments: array(
    {
      until: text('Last date for this amount. Empty for the final "after" amount.'),
      surcharge: text('L.P. surcharge for this step.'),
      payable: text('Total payable at this step.')
    },
    'Amounts payable after the due date, earliest first.'
  ),
  fuel_adjustment: object({
    amount: text(
      'Total fuel adjustment printed (Total FPA), or the FPA/FCA line if there is no total. Empty if none is printed.'
    ),
    month: text('The month it is for, such as JUL 26. It may be in the Urdu notice or in the line label.'),
    units: text('Units it was charged on, if printed.'),
    rate: text('Rate per unit, if printed.')
  }),
  usage_history: array(
    { month: text('Such as SEP 25, always with the year.'), units: text('Units, with any minus sign.') },
    'Units for each past month, oldest first. Include every bar or row, and the current month if the chart shows it.'
  ),
  payment_history: array(
    {
      month: text('Such as SEP 25.'),
      billed: text('Bill amount.'),
      paid: text('Payment amount. Empty if blank, 0 if a zero is printed.')
    },
    'Billing and payment history rows, oldest first.'
  ),
  net_metering_label: text(
    'Words on the bill that say it is a net metering, solar or export connection. Empty if there are none.'
  ),
  paid_stamp: object({
    amount: text('Amount in a PAID stamp. Empty if there is no stamp.'),
    date: text('Date in the stamp, if visible.')
  }),
  unsure: array(
    {
      field: text('The field name, such as total_taxes or charges[2].amount.'),
      printed: text('Your best reading of it.'),
      why: text('What makes it hard to read, in a few plain words.')
    },
    'Values that are smudged, folded, covered or ambiguous. Empty when everything is clear.'
  )
});

export const ANSWER_SCHEMA = object({
  known_question: text('The key of a listed question that asks the same thing, or "none".'),
  answer_en: text('The answer in plain English. Every calculated number is written as its {{id}}.'),
  answer_ur: text('The same answer in simple Urdu, using the same {{id}} markers.'),
  calculations: array(
    {
      id: text('Short id, such as a.'),
      expression: text('Arithmetic on numbers from the bill data only, using + - * / and brackets.'),
      decimals: { type: 'string', enum: ['0', '1', '2'] }
    },
    'One entry per calculated number.'
  )
});
