import { readFileSync } from 'node:fs';
import { parseLinks } from '../../js/src/meta/links.js';
import { Grammar, createGrammarParser } from '../../js/src/grammar/engine.js';
import { GrammarBuilder as G } from '../../vendor/meta-language-grammar/src/grammar.js';

// Convert the start/category/expands links of meta-ontology's arithmetic
// network into the grammar IR accepted by meta-language.
export function arithmeticParser() {
  const network = readFileSync(
    new URL('./arithmetic.lino', import.meta.url),
    'utf8'
  );
  const alternatives = new Map();
  let start;
  for (const { values } of parseLinks(network)) {
    if (values.length !== 2 || values[1].id !== null) {
      continue;
    }
    const [subject, relation] = values;
    const [predicate, ...targets] = relation.values.map(({ id }) => id);
    if (predicate === 'start') {
      [start] = targets;
      continue;
    }
    const token = subject.values[0].id;
    const category = predicate === 'category';
    const name = category ? targets[0] : token;
    const expression = category
      ? token === 'numeral'
        ? G.repeat1(G.charRange('0', '9'))
        : G.literal(token)
      : G.seq(...targets.map(G.ref));
    if (!alternatives.has(name)) {
      alternatives.set(name, []);
    }
    alternatives.get(name).push(expression);
  }
  const rules = Array.from(alternatives, ([name, items]) => [
    name,
    { expression: G.choice(...items) },
  ]);
  return createGrammarParser(new Grammar(start, rules));
}
