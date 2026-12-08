import { readFile, writeFile } from 'node:fs/promises';
import {
  naturalLanguage,
  naturalLanguageIds,
} from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

const contractPath = new URL(
  '../../examples/rosetta/1185.json',
  import.meta.url
);

function independentSource(profile) {
  const term = writeName('term', profile);
  const [open, close] = profile.quotes;
  const phrase = (key, values) =>
    profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
      if (!Object.hasOwn(values, field)) {
        throw new Error(`Missing ${field} in the ${key} template`);
      }
      return values[field];
    });
  const line = (text, end = profile.sentenceEnd) =>
    `${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;

  const remainder = phrase('remainder', { left: term, right: 5 });
  const condition = phrase('equal', { left: `(${remainder})`, right: 0 });
  return [
    line(
      phrase('for', { variable: term, start: 1, last: 10 }),
      profile.blockEnd
    ),
    `  ${line(phrase('print', { value: term }))}`,
    `  ${line(phrase('if', { condition }), profile.blockEnd)}`,
    `    ${line(phrase('print-line', { value: open + close }))}`,
    `    ${line(phrase('continue-loop', {}))}`,
    `  ${line(phrase('print', { value: `${open}, ${close}` }))}`,
    '',
  ].join('\n');
}

const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const profiles = naturalLanguageIds();
const check = process.argv.includes('--check');
for (const id of profiles) {
  const source = independentSource(naturalLanguage(id));
  if (check && contract.sources[id] !== source) {
    throw new Error(`The controlled ${id} Loops/Continue fixture is stale`);
  }
  contract.sources[id] = source;
}

if (!check) {
  await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(
  `${check ? 'Checked' : 'Generated'} ${profiles.length} controlled Loops/Continue fixtures`
);
