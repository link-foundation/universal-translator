// Which words of a program the ontology counts as unknown members
// (data/ontology/concepts.lino, capability unknown-member), and why.
//
//   node experiments/issue-18-unknown-members.mjs <language> < program
import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../js/src/translator.js';
import { termsOf, unsupportedConcepts } from '../js/src/meta/ontology.js';
import { walk } from '../js/src/meta/tree.js';

const [from = 'javascript', to = 'python'] = process.argv.slice(2);
const translator = createGrammarTranslator();
const meta = translator.toMeta(readFileSync(0, 'utf8'), from);
walk(meta, (node) => {
  const word =
    node?.kind === 'Name'
      ? node.name
      : node?.kind === 'Call'
        ? node.callee
        : undefined;
  if (typeof word === 'string' && /\.|::/.test(word)) {
    console.log(
      `${node.kind} ${word}${node.library ? ` (library ${node.library})` : ''}`
    );
  }
});
console.log('terms:', [...termsOf(meta)].join(' '));
console.log('unsupported in', to, unsupportedConcepts(meta, to));
