import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createGrammarTranslator } from '../../js/src/translator.js';

// A fixed upper bound keeps the line-by-line recovery experiment small.
const [path = 'js/src/formal/annotations.js'] = process.argv.slice(2);
const source = readFileSync(path, 'utf8');
if (source.split('\n').length > 500) {
  throw new Error('Choose a JavaScript file with at most 500 lines');
}
const translator = createGrammarTranslator();
const start = performance.now();
const { readLines, lines, errors, text } = translator.translatePartial(
  source,
  'javascript',
  'rust'
);
console.log({
  path,
  readLines,
  lines,
  errors: errors.length,
  outputLength: text.length,
  elapsedMs: Math.round(performance.now() - start),
});
