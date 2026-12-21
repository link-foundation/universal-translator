// Keep the imported Links programs available to both grammar executors.
import { readFile, writeFile } from 'node:fs/promises';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const path = new URL('../../data/grammar-case-folding.json', import.meta.url);
const cases = JSON.parse(await readFile(path));
for (const fixture of cases) {
  const native = importTreeSitterNative({
    name: 'unicode',
    rules: { start: { type: 'PATTERN', value: fixture.pattern, flags: 'i' } },
  });
  if (native.report.unsupported.length) {
    throw new Error(JSON.stringify(native.report));
  }
  fixture.grammar = renderTreeSitterNative(native);
}
await writeFile(path, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`Wrote ${cases.length} native Links fixtures`);
