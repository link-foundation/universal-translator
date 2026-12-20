import { readFileSync } from 'node:fs';
import { languageSyntax } from '../../js/src/formal/languages.js';
import { tokenize } from '../../js/src/formal/lexer.js';
import { parseProgram } from '../../js/src/formal/parser.js';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const grammar = createGrammarTranslator();
const source = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8')
  : `function square(n) { return n * n; }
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
    if (process.env.ROSETTA_VERBOSE === 'tokens') {
      const syntax = languageSyntax(language);
      console.log(
        language,
        tokenize(code, syntax).map(({ type, value, rawSpan, span }) => [
          type,
          value,
          rawSpan?.[0] < span?.[0],
        ])
      );
      const { items } = parseProgram(code, syntax);
      console.log(JSON.stringify(items));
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
