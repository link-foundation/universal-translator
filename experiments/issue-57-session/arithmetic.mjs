import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifact } from '../../scripts/grammar-cache.mjs';
import { parseLinks } from '../../js/src/meta/links.js';
import {
  Grammar,
  createGrammarParser,
  parseGrammarLinks,
  renderGrammarLinks,
} from '../../js/src/grammar/engine.js';
import { GrammarBuilder as G } from '../../vendor/meta-language-grammar/src/grammar.js';

function arithmeticRule(predicate, token, targets) {
  if (predicate === 'expands' && targets.length) {
    return [token, G.seq(...targets.map(G.ref))];
  }
  if (predicate === 'category' && targets.length === 1) {
    const body =
      token === 'numeral' ? G.repeat1(G.charRange('0', '9')) : G.literal(token);
    return [targets[0], body];
  }
  throw new Error('Unsupported arithmetic relation');
}

// Convert the start/category/expands links of meta-ontology's arithmetic
// network into the grammar IR accepted by meta-language.
export function convertArithmetic(network) {
  const alternatives = new Map();
  let start;
  for (const { values } of parseLinks(network)) {
    if (values.length !== 2 || values[1].id !== null) {
      continue;
    }
    const [subject, relation] = values;
    const [predicate, ...targets] = relation.values.map(({ id }) => id);
    if (predicate === 'start' && !start && targets.length === 1) {
      [start] = targets;
      continue;
    }
    const [name, expression] = arithmeticRule(
      predicate,
      subject.values[0].id,
      targets
    );
    if (!alternatives.has(name)) {
      alternatives.set(name, []);
    }
    alternatives.get(name).push(expression);
  }
  const rules = Array.from(alternatives, ([name, items]) => [
    name,
    { expression: G.choice(...items) },
  ]);
  if (!alternatives.has(start)) {
    throw new Error('Missing arithmetic start rule');
  }
  return renderGrammarLinks(new Grammar(start, rules));
}

export async function upstreamArithmetic() {
  const directory = join(
    process.env.GRAMMAR_CACHE || '.cache/grammars',
    'meta-ontology'
  );
  await mkdir(directory, { recursive: true });
  const network = await artifact(
    {
      name: 'arithmetic.lino',
      url: 'https://raw.githubusercontent.com/link-foundation/meta-ontology/a4db5bbb25b8817536e41b63ec81f58fab8018c6/networks/grammar/arithmetic.lino',
      sha256:
        '75fe2b7a015c127db3706ecd0853e62651b34cb891baa126622659a362577418',
    },
    directory,
    fetch
  );
  return convertArithmetic(network);
}

export function arithmeticParser() {
  const source = readFileSync(
    new URL('./arithmetic.lino', import.meta.url),
    'utf8'
  );
  return createGrammarParser(parseGrammarLinks(source));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(await upstreamArithmetic());
}
