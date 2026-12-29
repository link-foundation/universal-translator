// Pass tests/dialect from the revision in data/grammars/scalar/keyword-sources.json.
// Keep upstream source, engine diagnostics and generated code separate. No
// fixture runs here. In particular some of these programs deliberately panic.
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createTranslator } from '../../js/src/index.js';

const directory = process.argv[2];
if (!directory) {
  throw new Error('Expected a directory of Rattle examples');
}
// The compiler accepts Rust-dialect .rs units alongside native .rt modules.
const extensions = process.argv.includes('--include-rs')
  ? /\.(?:rt|rs)$/u
  : /\.rt$/u;
const files = readdirSync(directory, { recursive: true })
  .filter(
    (file) => extensions.test(file) && lstatSync(join(directory, file)).isFile()
  )
  .sort();
const t = createTranslator();
let passed = 0;
for (const path of files) {
  const source = readFileSync(join(directory, path), 'utf8');
  try {
    const output = t.translate(source, 'rattle', 'rattle');
    const second = t.translate(output, 'rattle', 'rattle');
    if (output !== second) {
      throw new Error('Unstable output on second translation');
    }
    passed++;
    console.log(path, 'ok');
  } catch (error) {
    console.log(path, error.message.split('\n')[0]);
  }
}
console.log('Stable translations', passed, 'of', files.length);
if (!files.length || passed !== files.length) {
  process.exitCode = 1;
}
