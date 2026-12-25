import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

const contractPath = new URL(
  '../../examples/rosetta/790.json',
  import.meta.url
);
const samples = [
  [1071, 462],
  [462, 1071],
  [-81, -57],
  [27, -18],
  [0, -42],
  [-42, 0],
  [0, 0],
  [46368, 28657],
  [40902, 24140],
];

function phrase(profile, key, values) {
  return profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
    if (!Object.hasOwn(values, field)) {
      throw new Error(`Missing ${field} in the ${key} template`);
    }
    return values[field];
  });
}

function sentence(text, punctuation) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${punctuation}`;
}

async function sourceFor(id) {
  const profile = naturalLanguage(id);
  const existing = await readFile(
    new URL(
      `../../examples/programs/natural/greatest-common-divisor/greatest-common-divisor.${id}.txt`,
      import.meta.url
    ),
    'utf8'
  );
  // Reuse the published Euclidean loop and add coverage for signed inputs.
  const [, body] = existing.split('\n\n');
  const lines = body.split('\n');
  const result = lines.pop();
  const name = writeName('first', profile);
  const expectedReturn = phrase(profile, 'return-value', { value: name });
  if (result.trim() !== sentence(expectedReturn, profile.sentenceEnd)) {
    throw new Error(`Unexpected result variable in the ${id} GCD example`);
  }
  const condition = phrase(profile, 'less', { left: name, right: 0 });
  const absolute = phrase(profile, 'subtract', { left: 0, right: name });
  lines.push(
    `  ${sentence(phrase(profile, 'if', { condition }), profile.blockEnd)}`,
    `    ${sentence(phrase(profile, 'assign', { name, value: absolute }), profile.sentenceEnd)}`,
    result,
    ''
  );
  const callee = writeName('greatest-common-divisor', profile);
  for (const pair of samples) {
    const args = pair.join(`${profile.listSeparator} `);
    const value = phrase(profile, 'call', { callee, arguments: args });
    lines.push(
      sentence(phrase(profile, 'print-line', { value }), profile.sentenceEnd)
    );
  }
  return `${lines.join('\n')}\n`;
}

const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const profiles = controlledProfiles;
const check = process.argv.includes('--check');
for (const profile of profiles) {
  const source = await sourceFor(profile);
  if (check && contract.sources[profile] !== source) {
    throw new Error(`The controlled ${profile} GCD fixture is stale`);
  }
  contract.sources[profile] = source;
}
if (!check) {
  await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(
  `${check ? 'Checked' : 'Generated'} ${profiles.length} controlled GCD fixtures`
);
