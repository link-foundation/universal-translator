import { readFileSync } from 'node:fs';
import { createTranslator, translate } from '../../js/src/index.js';
import { understandingRules } from '../../js/src/formal/rules.js';
import { walk } from '../../js/src/meta/tree.js';

// Trace only changes in loop and length nodes. The two examples read
// vector.size() both in the condition and somewhere inside the body.
for (const id of [9746, 13943]) {
  const { source } = JSON.parse(readFileSync(`examples/rosetta/${id}.json`));
  const cpp = translate(source, 'javascript', 'cpp');
  let last;
  const trace = (program, rule) => {
    const nodes = [];
    walk(program.functions?.[0] ?? program, (item) => {
      if (['CountingLoop', 'While', 'Length'].includes(item.kind)) {
        nodes.push(item.kind);
      }
      if (item.kind === 'Call') {
        nodes.push(item.callee);
      }
    });
    const state = nodes.join(' ');
    if (state !== last) {
      console.log(id, rule, state);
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
  trace(translator.toMeta(cpp, 'cpp'), 'typed');
}
