// Trace only changes in the first function's parameter types, lengths and indices.
import { readFileSync } from 'node:fs';
import { createTranslator, translate } from '../../js/src/index.js';
import { understandingRules } from '../../js/src/formal/rules.js';
import { walk } from '../../js/src/meta/tree.js';

const [id = '1535', ...targets] = process.argv.slice(2);
const { source } = JSON.parse(readFileSync(`examples/rosetta/${id}.json`));
for (const language of targets.length ? targets : ['scala@2.9', 'd']) {
  let last;
  const trace = (program, rule) => {
    const fn = program.functions?.[0];
    if (!fn) {
      return;
    }
    const fields = fn.parameters.map((p) => `${p.name}:${p.type}`);
    walk(fn, (n) => {
      if (n.kind === 'Name' && n.name.endsWith('.length')) {
        fields.push(n.name);
      }
      if (n.kind === 'Call' && fn.parameters.some((p) => p.name === n.callee)) {
        fields.push(`${n.callee}()`);
      }
      if (['Index', 'Length'].includes(n.kind)) {
        fields.push(`${n.kind}(${n.array?.name})`);
      }
    });
    const line = fields.join(' ');
    if (line !== last) {
      console.log(language, rule, line);
    }
    last = line;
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
  console.log(
    emitted
      .split('\n')
      .filter((l) => l.includes('.length') || l.includes('def '))
      .slice(0, 5)
      .join('\n')
  );
  trace(translator.toMeta(emitted, language), 'typed');
}
