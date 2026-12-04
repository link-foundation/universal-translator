import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { isDeclaration } from './source-obligations.mjs';

// Show the normal reader and writer behavior before module and fragment checks.
const translator = createGrammarTranslator();
const paths = process.argv.slice(2);
for (const path of paths) {
  const source = readFileSync(path, 'utf8');
  console.log(path);
  try {
    console.log(
      translator.translate(
        source,
        isDeclaration(path) ? 'typescript' : 'javascript',
        'rust'
      )
    );
  } catch (error) {
    console.log(error.message);
  }
}
