// Default-off inspection of the finite operand-effect regression.
import { createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
import cases from '../../data/text-repetition-cases.json' with { type: 'json' };

const translator = createTranslator();
const source = cases.find(
  ({ name }) => name === 'left to right evaluation exactly once'
).source;
const original = translator.toMeta(source, 'python');
for (const target of ['python', 'rust', 'cpp', 'english']) {
  const written = translator.translate(source, 'python', target);
  const back = translator.toMeta(written, target);
  const difference = meaningDifference(original, back);
  console.log(
    JSON.stringify(
      {
        target,
        difference,
        ...(difference
          ? { written, original: original.main, readBack: back.main }
          : {}),
      },
      null,
      2
    )
  );
}
