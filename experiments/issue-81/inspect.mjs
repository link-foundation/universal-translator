import { createTranslator } from '../../js/src/index.js';
import { sourceOrigin } from '../../js/src/translation/source-origins.js';
import { tokenize } from '../../js/src/formal/lexer.js';
import { languageSyntax } from '../../js/src/formal/languages.js';
import { readFileSync } from 'node:fs';
const t = createTranslator();
const [from, to, ...inputs] = process.argv.slice(2);
for (const value of inputs) {
  const text = value.startsWith('@')
    ? readFileSync(value.slice(1), 'utf8')
    : value;
  try {
    if (process.env.TOKENS) {
      console.log(
        tokenize(text, { ...languageSyntax(from), quotes: ['"', "'"] }).map(
          ({ type, value, rawSpan, quote }) => [type, value, rawSpan, quote]
        )
      );
    }
    const { program: m, kind } = t.parseFragment(text, from);
    console.log(kind, JSON.stringify(m));
    if (process.env.LOC) {
      console.log(
        m.functions.map((x) => sourceOrigin(x)),
        m.main.statements.map((x) => sourceOrigin(x))
      );
    }
    console.log(t.translateFragment(text, from, to));
  } catch (e) {
    console.log(e.message);
  }
}
