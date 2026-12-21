import { readFileSync } from 'node:fs';
import { createTranslator, translate } from '../../js/src/index.js';
import { understandingRules } from '../../js/src/formal/rules.js';
import { walk } from '../../js/src/meta/tree.js';

// Compare the typed local declarations in C# with inferred Kotlin ones.
// Log only changes in the first function's array initialization and loop.
const { source } = JSON.parse(readFileSync('examples/rosetta/10451.json'));
for (const language of ['csharp', 'kotlin']) {
  let last;
  const trace = (program, rule) => {
    const nodes = [];
    walk(program.functions?.[0] ?? program, (item) => {
      if (item.kind === 'Declaration') {
        nodes.push(`${item.name}:${item.type ?? '?'}=${item.value.kind}`);
      } else if (
        ['ArrayAppend', 'CountingLoop', 'IndexAssignment'].includes(item.kind)
      ) {
        nodes.push(item.kind);
      }
    });
    const state = nodes.join(' ');
    if (state !== last) {
      console.log(language, rule, state);
    }
    last = state;
  };
  const translator = createTranslator({
    understanding: understandingRules.map((rule) => (tree, settings) => {
      trace(tree, `before ${rule.name}`);
      const result = rule(tree, settings);
      trace(result, rule.name);
      return result;
    }),
  });
  const emitted = translate(source, 'javascript', language);
  trace(translator.toMeta(emitted, language), 'typed');
}
