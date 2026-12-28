// Turns a set of bill readings into the two submission files. The browser and the command line both use this.
import { QUESTIONS } from './answers.js';
import { fillLevel1, fillLevel2, parseCsv, unknownQuestions, writeCsv } from './csv.js';

export const isBillPhoto = (name) => /\.(jpe?g|png|webp)$/i.test(name) && !name.startsWith('.');
export const billId = (name) => name.replace(/\.[^.]+$/, '');

/** Without the supplied templates we make our own, with every bill and the 12 questions. */
export function templatesFor(ids, given = {}) {
  const sorted = [...ids].sort(),
    questions = QUESTIONS.filter((q) => q.id).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  return {
    level1: given.level1 ?? writeCsv([['bill_id', 'json'], ...sorted.map((id) => [id, ''])]),
    level2:
      given.level2 ??
      writeCsv([
        ['bill_id', 'question_id', 'question', 'answer'],
        ...sorted.flatMap((id) => questions.map((q) => [id, q.id, q.asked, '']))
      ])
  };
}
export const billsNeeded = (templates) => [
  ...new Set([...parseCsv(templates.level1).slice(1), ...parseCsv(templates.level2).slice(1)].map(([id]) => id))
];

/** `ask(bill, question)` is only called for template questions that are not among the 12. */
export async function makeResults(templates, bills, ask) {
  const custom = {};
  for (const [id, questionId, question] of unknownQuestions(templates.level2, bills))
    custom[`${id}/${questionId}`] = (await ask(bills[id], question)).text;
  return {
    'level1.csv': fillLevel1(templates.level1, bills),
    'level2.csv': fillLevel2(templates.level2, bills, custom)
  };
}
