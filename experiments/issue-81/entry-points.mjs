// Exercise a script's own main against the entry point of each program writer.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import {
  grammarLanguageIds,
  scalarLanguageIds,
  languageSyntax,
} from '../../js/src/formal/languages.js';
import { checkEquivalence } from '../../js/src/translation/equivalence.js';

const translator = createTranslator();
const { source } = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/7414.json', import.meta.url),
    'utf8'
  )
);
for (const to of [...grammarLanguageIds, ...scalarLanguageIds, 'scala@2.9']) {
  try {
    const { equivalent, differences } = checkEquivalence(translator, {
      source:
        to === 'agda'
          ? 'function main(value) { return value + 1; } console.log(main(3));'
          : source,
      from: 'javascript',
      to,
    });
    console.log(
      to,
      languageSyntax(to).entryPoint,
      equivalent ? 'OK' : differences[0]
    );
    if (!equivalent) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(to, error.message);
    process.exitCode = 1;
  }
}
