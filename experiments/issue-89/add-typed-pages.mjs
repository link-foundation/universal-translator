// Add reviewed controlled pages, keeping existing manifest records intact.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import {
  attachTyped,
  fortranFile,
  typedFile,
  typedInputs,
} from '../../examples/rosetta/priority/typed-inputs.mjs';

const records = (file) => readFileSync(file, 'utf8').trimEnd().split('\n');
const lines = records(controlledFile);
const recipes = new Map(
  lines.map((line) => {
    const recipe = JSON.parse(line);
    return [recipe.pageid, recipe];
  })
);
const typed = records(typedFile);
const fortran = records(fortranFile);
const tests = new Map();
function load(pageid) {
  const file = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const test = JSON.parse(readFileSync(file, 'utf8'));
  tests.set(pageid, test);
  return test;
}
const existingFortran = new Set(fortran.map((line) => JSON.parse(line).pageid));
for (const line of typed) {
  load(JSON.parse(line).pageid);
}
const wide = process.argv.includes('--wide');
const pages = process.argv.slice(2).filter((arg) => arg !== '--wide');
if (!pages.length) {
  throw new Error('Specify reviewed page IDs');
}
for (const pageid of pages.map(Number)) {
  if (!recipes.has(pageid) || tests.has(pageid)) {
    throw new Error(`Expected a new controlled page: ${pageid}`);
  }
  const recipe = recipes.get(pageid);
  const test = load(pageid);
  typed.push(JSON.stringify(typedInputs(recipe, test, undefined, wide).entry));
  if (!test.sources.fortran && !existingFortran.has(pageid)) {
    const source = typedSource(recipe.rows, 'fortran');
    const sha256 = createHash('sha256').update(source).digest('hex');
    fortran.push(JSON.stringify({ pageid, sha256 }));
  }
}
for (const id of existingFortran) {
  if (!tests.has(id)) {
    load(id);
  }
}
const manifest = (rows) =>
  `${rows
    .sort((a, b) => JSON.parse(a).pageid - JSON.parse(b).pageid)
    .join('\n')}\n`;
const inputs = manifest(typed);
const fort = manifest(fortran);
attachTyped(tests, lines, inputs, fort);
writeFileSync(typedFile, inputs);
writeFileSync(fortranFile, fort);
