// Inspect range dependencies before capturing them. No published code runs.
import { createTranslator } from '../../js/src/index.js';
import { captureRangeBounds } from '../../js/src/formal/function-scope.js';
import { understandingRules } from '../../js/src/formal/rules.js';
import { librarySpellings } from '../../js/src/meta/ontology.js';
import { stableLoopBound } from '../../js/src/meta/loop-control.js';
import { walk } from '../../js/src/meta/tree.js';
import task from '../../examples/rosetta/9408.json' with { type: 'json' };

const translator = createTranslator({
  understanding: understandingRules.map((rule) =>
    rule !== captureRangeBounds
      ? rule
      : (tree, { from }) => {
          walk(tree, (item) => {
            if (item.kind !== 'CountingLoop') {
              return;
            }
            const { variable, end, body } = item;
            const effects = [];
            walk(body, ({ kind, callee, name }) => {
              if (
                [
                  'Assignment',
                  'ArrayAppend',
                  'IndexAssignment',
                  'Call',
                ].includes(kind)
              ) {
                effects.push([kind, callee ?? name]);
              }
            });
            console.log(
              JSON.stringify({
                from,
                variable,
                end,
                effects,
                stable: stableLoopBound(
                  variable,
                  end,
                  body.statements,
                  librarySpellings('library-array-length', 'method', from)
                ),
              })
            );
          });
          return rule(tree, { from });
        }
  ),
});
const output = translator.translate(task.source, 'javascript', 'rust');
console.log(output);
translator.toMeta(output, 'rust');
