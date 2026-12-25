import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

function profileWording(profile) {
  const phrase = (key, values) =>
    profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
      if (!Object.hasOwn(values, field)) {
        throw new Error(`Missing ${field} in the ${key} template`);
      }
      return values[field];
    });
  const line = (text, end = profile.sentenceEnd) =>
    `${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;
  return { phrase, line };
}

function continueSource(profile) {
  const { phrase, line } = profileWording(profile);
  const term = writeName('term', profile);
  const [open, close] = profile.quotes;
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

function breakSource(profile) {
  const { phrase, line } = profileWording(profile);
  const candidate = writeName('candidate', profile);
  const following = writeName('next-draw', profile);
  const draw = phrase('call', {
    callee: writeName('random-below', profile),
    arguments: 20,
  });
  const condition = phrase('equal', { left: candidate, right: 10 });
  return [
    line(phrase('while', { condition: profile.true }), profile.blockEnd),
    `  ${line(phrase('declare', { name: candidate, value: draw }))}`,
    `  ${line(phrase('print-line', { value: candidate }))}`,
    `  ${line(phrase('if', { condition }), profile.blockEnd)}`,
    `    ${line(phrase('break-loop', {}))}`,
    `  ${line(phrase('declare', { name: following, value: draw }))}`,
    `  ${line(phrase('print-line', { value: following }))}`,
    '',
  ].join('\n');
}

async function syncContract(page, title, sourceFor, check) {
  const path = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const contract = JSON.parse(await readFile(path, 'utf8'));
  const profiles = controlledProfiles;
  for (const id of profiles) {
    const source = sourceFor(naturalLanguage(id));
    if (check && contract.sources[id] !== source) {
      throw new Error(`The controlled ${id} ${title} fixture is stale`);
    }
    contract.sources[id] = source;
  }
  if (!check) {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(
    `${check ? 'Checked' : 'Generated'} ${profiles.length} controlled ${title} fixtures`
  );
}

const check = process.argv.includes('--check');
await syncContract(1185, 'Loops/Continue', continueSource, check);
await syncContract(2206, 'Loops/Break', breakSource, check);
