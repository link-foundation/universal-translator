import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { technicalSyntax } from '../../js/src/meta/natural-syntax.js';
import { naturalLanguage } from '../../js/src/natural/catalog.js';

const path = new URL('../../examples/rosetta/1623.json', import.meta.url);
const contract = JSON.parse(await readFile(path, 'utf8'));
const check = process.argv.includes('--check');
for (const id of controlledProfiles) {
  const profile = naturalLanguage(id);
  const [open, close] = profile.quotes;
  const operation = technicalSyntax(profile, '__stderr_line__', [
    'value',
  ]).replace('{value}', () => `${open}Goodbye, World!${close}`);
  const sentence = profile.templates.evaluate[0].replace(
    '{expression}',
    () => operation
  );
  const source = `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}${profile.sentenceEnd}\n`;
  if (check && contract.sources[id] !== source) {
    throw new Error(`The controlled ${id} fixture for page 1623 is stale`);
  }
  contract.sources[id] = source;
}
if (!check) {
  await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(`Checked standard error for ${controlledProfiles.length} profiles`);
