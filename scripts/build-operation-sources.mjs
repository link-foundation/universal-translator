// Keep the JSON module imports usable by the module self-translator.
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { contracts } from './operation-contracts.mjs';

const data = new URL('../data/', import.meta.url);
const source = readFileSync(
  new URL('definitions/operations.lino', data),
  'utf8'
);
for (const [family, entries] of Object.entries(contracts(source))) {
  const file = new URL(`${family}-operations.json`, data);
  const json = await format(JSON.stringify(entries), {
    ...(await resolveConfig(file)),
    parser: 'json',
  });
  if (process.argv.includes('--check')) {
    if (json !== readFileSync(file, 'utf8')) {
      throw new Error(
        `Stale ${family} contracts. Run node scripts/build-operation-sources.mjs`
      );
    }
  } else {
    writeFileSync(file, json);
  }
}
