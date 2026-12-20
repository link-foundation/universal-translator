import { createGrammarTranslator } from '../../js/src/translator.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const grammar = createGrammarTranslator();
const source = `function square(n) { return n * n; }
function twice(f, x) { return f(f(x)); }
console.log(twice(square, 3));`;
const meta = grammar.toMeta(source, 'javascript');
if (process.env.ROSETTA_VERBOSE === '1') {
  console.log(JSON.stringify(meta, null, 2));
}
for (const language of [
  'c',
  'cpp',
  'java',
  'ruby',
  'perl',
  'php',
  'javascript@es5',
  'go',
  'python',
  'rust',
]) {
  try {
    const code = grammar.fromMeta(meta, language);
    if (process.env.ROSETTA_VERBOSE === '1') {
      console.log(code);
    }
    console.log(
      language,
      meaningDifference(meta, grammar.toMeta(code, language)) ?? 'ok'
    );
  } catch (error) {
    process.exitCode = 1;
    console.log(language, error.message);
  }
}
