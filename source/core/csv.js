// Reads the supplied CSV templates and fills in one column, leaving everything else as it was.
import { answerLevel2 } from './answers.js';
import { toLevel1 } from './record.js';

export function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (input[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0]);
}

const quote = (cell) => (/[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
export const writeCsv = (rows) => rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';

function fill(template, columns, value) {
  const [header, ...rows] = parseCsv(template);
  if (header.join(',') !== columns.join(','))
    throw new Error(`This template should have the columns ${columns.join(', ')}.`);
  return writeCsv([header, ...rows.map((row) => [...row.slice(0, columns.length - 1), value(row)])]);
}

const need = (bills, id) => {
  if (!bills[id]) throw new Error(`There is no reading for ${id}, so its row cannot be filled.`);
  return bills[id];
};

/** `bills` maps a bill_id to its record. */
export const fillLevel1 = (template, bills) =>
  fill(template, ['bill_id', 'json'], ([id]) => JSON.stringify(toLevel1(need(bills, id))));
export const fillLevel2 = (template, bills, custom = {}) =>
  fill(template, ['bill_id', 'question_id', 'question', 'answer'], ([id, questionId, question]) => {
    const text = answerLevel2(need(bills, id), questionId, question) ?? custom[`${id}/${questionId}`];
    if (!text) throw new Error(`${id} ${questionId} has no answer.`);
    return text;
  });
/** Rows whose question is not one of the 12 standard ones, so the AI has to answer them. */
export const unknownQuestions = (template, bills) =>
  parseCsv(template)
    .slice(1)
    .filter(([id, q, text]) => bills[id] && !answerLevel2(bills[id], q, text));
