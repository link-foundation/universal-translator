import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

const contractPath = new URL(
  '../../examples/rosetta/1172.json',
  import.meta.url
);

function independentSource(profile) {
  const name = writeName('remaining', profile);
  const phrase = (key, values) =>
    profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
      if (!Object.hasOwn(values, field)) {
        throw new Error(`Missing ${field} in the ${key} template`);
      }
      return values[field];
    });
  const line = (text, end = profile.sentenceEnd) =>
    `${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;

  const condition = phrase('less-or-equal', { left: 1, right: name });
  const half = phrase('divide', { left: name, right: 2 });
  return [
    line(phrase('declare', { name, value: 1024 })),
    line(phrase('while', { condition }), profile.blockEnd),
    `  ${line(phrase('print-line', { value: name }))}`,
    `  ${line(phrase('assign', { name, value: half }))}`,
    '',
  ].join('\n');
}

const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const profiles = controlledProfiles;
const check = process.argv.includes('--check');
for (const id of profiles) {
  const source = independentSource(naturalLanguage(id));
  if (check && contract.sources[id] !== source) {
    throw new Error(`The controlled ${id} Loops/While fixture is stale`);
  }
  contract.sources[id] = source;
}

if (!check) {
  await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(
  `${check ? 'Checked' : 'Generated'} ${profiles.length} controlled Loops/While fixtures`
);
