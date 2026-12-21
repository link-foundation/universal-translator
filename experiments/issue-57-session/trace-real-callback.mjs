// Inspect inferred signatures and numeric loop types without compiling a target.
import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../../js/src/translator.js';

const translator = createGrammarTranslator();
const { source } = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/796.json', import.meta.url),
    'utf8'
  )
);
const program = translator.toMeta(source, 'javascript');
console.log(
  JSON.stringify(
    program.functions.map(({ name, parameters, returnType }) => [
      name,
      parameters,
      returnType,
    ])
  )
);
console.log(translator.fromMeta(program, process.argv[2] ?? 'rust'));
