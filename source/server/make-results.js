// Reads every bill in a folder and writes level1.csv and level2.csv.
//   npm run results -- <folder with bill photos> [--templates <folder>] [--out <folder>]
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { answerQuestion } from '../ai/ask.js';
import { readBill } from '../ai/read-bill.js';
import { NO_KEY } from '../ai/errors.js';
import { testModel } from '../ai/providers.js';
import { caseStatus } from '../core/checks.js';
import { billId, billsNeeded, isBillPhoto, makeResults, templatesFor } from '../core/results.js';
import { modelFromEnv } from './settings.js';

const AT_ONCE = 3,
  RETRY_AFTER = 20_000;

async function template(name, folders) {
  for (const folder of folders) {
    const file = join(folder, name);
    if (existsSync(file)) return readFile(file, 'utf8');
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { templates: { type: 'string' }, out: { type: 'string', default: '../output' } }
  });
  if (!positionals[0]) throw new Error('Say which folder has the bills, for example: npm run results -- ../test/bills');
  const folder = resolve(positionals[0]);
  if (!existsSync(folder)) throw new Error(`There is no folder at ${folder}.`);
  const model = modelFromEnv({ plan: true });
  if (!model) throw NO_KEY();
  const photos = Object.fromEntries(
    (await readdir(folder)).filter(isBillPhoto).map((name) => [billId(name), join(folder, name)])
  );
  if (!Object.keys(photos).length) throw new Error(`There are no bill photos in ${folder}.`);
  const places = values.templates
    ? [resolve(values.templates)]
    : [folder, join(dirname(folder), 'csv'), dirname(folder)];
  const templates = templatesFor(Object.keys(photos), {
    level1: await template('level1.csv', places),
    level2: await template('level2.csv', places)
  });
  const ids = billsNeeded(templates),
    missing = ids.filter((id) => !photos[id]);
  if (missing.length) throw new Error(`These bills are in the templates but have no photo: ${missing.join(', ')}`);

  await testModel(model); // Stop here if the key is wrong, not after ten failed bills.
  console.log(`Reading ${ids.length} bills with ${model.label} (${model.model})`);
  const bills = {};
  /** Reads these bills, a few at a time, and returns the ones that failed. */
  async function readAll(names) {
    const waiting = [...names],
      failed = [];
    const work = async () => {
      for (let id; (id = waiting.shift());) {
        try {
          const { bill, looks } = await readBill(model, await readFile(photos[id]));
          bills[id] = bill;
          const unclear = bill.unsure.map((u) => u.name).join(', ');
          console.log(
            `  ${id}  ${caseStatus(bill)}${looks > 1 ? ', read twice' : ''}${unclear ? `, look at: ${unclear}` : ''}`
          );
        } catch (error) {
          failed.push(id);
          console.error(`  ${id}  Not read: ${error.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    return failed;
  }

  let failed = await readAll(ids);
  if (failed.length) {
    // The service may only have been busy, so the bills already read are kept and the rest get one more try.
    console.log(`Trying ${failed.join(', ')} again in ${RETRY_AFTER / 1000} seconds`);
    await setTimeout(RETRY_AFTER);
    failed = await readAll(failed);
  }
  // Never write a half-finished file that looks complete.
  if (failed.length)
    throw new Error(
      `No files written. ${failed.length} of ${ids.length} bills could not be read. Run the command again.`
    );
  const files = await makeResults(templates, bills, (bill, question) => answerQuestion(() => model, bill, question));
  await mkdir(values.out, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(values.out, name), text);
    console.log(`Wrote ${resolve(values.out, name)}`);
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
