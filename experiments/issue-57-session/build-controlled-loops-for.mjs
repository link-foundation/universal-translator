import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

const contractPath = new URL(
  '../../examples/rosetta/1170.json',
  import.meta.url
);

function independentSource(profile) {
  // Both loops count from one. The inner bound is the current outer index.
  const width = writeName('width', profile);
  const column = writeName('column', profile);
  const [open, close] = profile.quotes;
  const sentence = (depth, key, values, end = profile.sentenceEnd) => {
    const text = profile.templates[key][0].replace(
      /\{([\w-]+)\}/gu,
      (_, field) => {
        if (!Object.hasOwn(values, field)) {
          throw new Error(`Missing ${field} in the ${key} template`);
        }
        return values[field];
      }
    );
    return `${'  '.repeat(depth)}${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;
  };
  return [
    sentence(
      0,
      'for',
      { variable: width, start: 1, last: 5 },
      profile.blockEnd
    ),
    sentence(
      1,
      'for',
      { variable: column, start: 1, last: width },
      profile.blockEnd
    ),
    sentence(2, 'print', { value: `${open}*${close}` }),
    sentence(1, 'print-line', { value: `${open}${close}` }),
    '',
  ].join('\n');
}

const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const profiles = controlledProfiles;
const check = process.argv.includes('--check');
for (const id of profiles) {
  const source = independentSource(naturalLanguage(id));
  if (check && contract.sources[id] !== source) {
    throw new Error(`The controlled ${id} Loops/For fixture is stale`);
  }
  contract.sources[id] = source;
}

if (!check) {
  await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(
  `${check ? 'Checked' : 'Generated'} ${profiles.length} controlled Loops/For fixtures`
);
