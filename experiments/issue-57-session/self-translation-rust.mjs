import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { ASPECTS } from '../../js/src/meta/question-aspects.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { translateStaticModule } from '../issue-32/static-module.mjs';
import { arithmeticExports, inputs } from './self-translation.mjs';

const translator = createGrammarTranslator();
const path = '../../js/src/meta/question-aspects.js';
const source = readFileSync(new URL(path, import.meta.url), 'utf8');
const moduleText = translateStaticModule(parseModule(source, path), translator);
const functions = Array.from(arithmeticExports(translator));
const program = [
  moduleText,
  ...functions.map(({ rust }) => rust),
  'fn main() {',
  `assert_eq!(ASPECTS, ${JSON.stringify(ASPECTS)});`,
  ...functions.flatMap(({ name, original }) =>
    inputs.map(
      ([a, b]) => `assert_eq!(${name}(${a}, ${b}), ${original(a, b)});`
    )
  ),
  '}',
].join('\n');
const directory = mkdtempSync(join(tmpdir(), 'self-translation-'));
try {
  const executable = join(directory, 'verify');
  execFileSync('rustc', ['--edition=2021', '-', '-o', executable], {
    input: program,
  });
  execFileSync(executable);
  console.log(
    'Rust matches the JS introspection aspects and arithmetic examples.'
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
