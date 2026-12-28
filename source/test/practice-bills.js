// The 5 practice bills, read by hand. They test the rules in core/ without calling an AI.
// The 10 challenge bills are deliberately not in this repo: their results only come from the app.
import { raw } from './raw.js';

export const PRACTICE = {
  KESC_0008: raw({
    provider: 'KE',
    tariff: 'A1-R',
    load: '3',
    month: 'Apr-26',
    read: '03-Apr-26',
    issue: '07-Apr-2026',
    due: '21st Apr 2026',
    readings: [['Energy', '8819', '8970', '151']],
    units: '151',
    charges: [
      ['fixed', 'Fixed Charges', '900.00'],
      ['energy', 'Variable Upto 100 Units', '1,054.00'],
      ['energy', 'Variable Upto 200 Units', '663.51'],
      ['quarterly_adjustment', 'Uniform Quarterly Adjustment', '52.91'],
      ['fpa', 'FCA :Feb-26', '125.27'],
      ['surcharge', 'Additional Surcharge (PHL)', '64.93']
    ],
    totalCharges: '2,860.62',
    taxes: [
      ['electricity_duty', 'Electricity Duty', '29.41'],
      ['gst', 'Sales Tax u/s 3(1)*', '520.21'],
      ['municipal_tax', 'MUCT (KMC)', '20.00']
    ],
    totalTaxes: '569.62',
    bill: '3,430.24',
    arrears: '-0.53',
    payable: '3,430',
    late: [
      ['24-Apr-26', '143.03', '3,574'],
      ['', '286.06', '3,716']
    ],
    fuel: { amount: '125.27', month: 'Feb-26', units: '88', rate: '1.4235' },
    from: '2025-04',
    usage: [141, 138, 197, 239, 203, 176, 173, 187, 124, 96, 88, 115, 151],
    paidFrom: '2026-01',
    payments: [
      [2780.55, 2780],
      [2782.51, 2783],
      [2577.31, 2577]
    ]
  }),
  KESC_0004: raw({
    provider: 'KE',
    tariff: 'A1-R',
    load: '10',
    month: 'Jun-26',
    read: '25-Jun-26',
    issue: '29-Jun-2026',
    due: '13th Jul 2026',
    units: '901',
    readings: [
      ['Energy - Off Peak', '1163.29', '1923.73', '760.44'],
      ['Energy - Peak', '402.35', '542.85', '140.5'],
      ['Import Energy Off Peak', '10865.55', '12238.4', '1372.85', 'sent_back'],
      ['Import Energy Peak', '4.97', '6.53', '1.56', 'sent_back']
    ],
    charges: [
      ['fixed', 'Fixed Charges', '3,375.00'],
      ['energy', 'Variable Off Peak', '26,257.99'],
      ['energy', 'Variable Peak', '6,582.43'],
      ['quarterly_adjustment', 'Uniform Quarterly Adjustment', '-1,442.74'],
      ['quarterly_adjustment', 'Uniform Quarterly Adjustment', '61.10'],
      ['fpa', 'FCA :Apr-26', '354.19'],
      ['surcharge', 'Additional Surcharge (PHL)', '2,910.04']
    ],
    totalCharges: '38,098.01',
    taxes: [
      ['electricity_duty', 'Electricity Duty', '520.85'],
      ['gst', 'Sales Tax u/s 3(1)*', '6,951.39']
    ],
    totalTaxes: '7,472.24',
    bill: '45,570.25',
    arrears: '-91,877.02',
    payable: '0',
    late: [
      ['16-Jul-26', '0.00', '0'],
      ['', '0.00', '0']
    ],
    fuel: { amount: '354.19', month: 'Apr-26', units: '297.46', rate: '1.1907' },
    from: '2025-06',
    usage: [943, 637, 665, 555, 522, 143, 121, 114, 131, 187, 298, 599, 901],
    paidFrom: '2026-03',
    payments: [
      [13564.05, 29351],
      [18957.94, 27914],
      [32842.35, 3531]
    ],
    netLabel: 'Net Metering Benefit'
  }),
  LESCO_0005: raw({
    provider: 'LESCO',
    tariff: 'A-1b(03)T',
    load: '10',
    month: 'JUL 2026',
    read: '17 JUL 26',
    issue: '20 JUL 26',
    due: '30 JUL 26',
    units: '',
    readings: [
      ['', '11561', '12578', '1,017', 'not_labelled'],
      ['', '3260', '3562', '302', 'not_labelled'],
      ['', '21822', '22859', '1,037', 'not_labelled'],
      ['', '5', '5', '', 'not_labelled']
    ],
    charges: [['energy', 'Total Electricity Charges', '17,367.77']],
    totalCharges: '17,367.77',
    totalTaxes: '3,358.23',
    bill: '20726',
    arrears: '-75496',
    payable: '54770CR',
    late: [
      ['03/08/26', '0', ''],
      ['', '0', '']
    ],
    from: '2025-07',
    usage: [781, 225, -142, -176, -440, -162, 359, -809, -818, -402, -1955, -152],
    payments: [-35552, -21364, -22475, -21274, -20094, -29501, -8052, -6686, -38209, -34226, -30243, -75496].map(
      (b) => [b, '']
    ),
    netLabel: 'NET METERING CONNECTION'
  }),
  LESCO_0006: raw({
    provider: 'LESCO',
    tariff: 'A-2a(04)',
    load: '1',
    month: 'AUG 26',
    read: '26 AUG 26',
    issue: '29 AUG 26',
    due: '09 SEP 26',
    readings: [['', '22238', '22303', '65']],
    units: '65',
    charges: [['energy', 'Total Electricity Charges', '3777.49']],
    totalCharges: '3777.49',
    totalTaxes: '1723.51',
    bill: '5501',
    arrears: '39411',
    payable: '44912',
    late: [
      ['14-SEP-26', '176', '45,088'],
      ['', '351', '45,263']
    ],
    from: '2025-08',
    usage: [440, 407, 243, 166, 206, 124, 187, 257, 264, 434, 350, 225],
    payments: [
      [52906, 52906],
      [23954, 25632],
      [15558, 0],
      [27502, 27502],
      [13486, 0],
      [23089, 23089],
      [12775, 0],
      [31115, 31692],
      [17999, 0],
      [47317, 48257],
      [22523, 0],
      [38441, 0]
    ]
  }),
  IESCO_0004: raw({
    provider: 'IESCO',
    tariff: 'A-1A(01)',
    load: '3',
    month: 'SEP 26',
    read: '25 SEP 26',
    issue: '26 SEP 26',
    due: '08 OCT 26',
    readings: [['', '9301', '9459', '158']],
    units: '158',
    charges: [
      ['energy', 'Total Electricity Charges', '6102'],
      ['subsidy', 'Subsidies', '3332']
    ],
    totalCharges: '2770',
    totalTaxes: '498',
    bill: '3267',
    arrears: '0',
    payable: '3535',
    late: [
      ['12-OCT-26', '139', '3,674'],
      ['', '277', '3,812']
    ],
    fuel: { amount: '267', month: 'JUL 26', units: '110' },
    from: '2025-09',
    usage: [20, 163, 148, 102, 105, 116, 104, 133, 176, 197, 110, 47],
    payments: [
      [215, 215],
      [1930, 1930],
      [1971, 1971],
      [1357, 1357],
      [1415, 1415],
      [2016, 2016],
      [2665, 2665],
      [3130, 3130],
      [3634, 3634],
      [894, 3600],
      [566, 0],
      [3198, 3198]
    ]
  })
};
