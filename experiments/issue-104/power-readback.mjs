import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { readLlvm } from '../../js/src/formal/machine-reader-llvm.js';
import { foldPowers } from '../../js/src/formal/machine-power.js';

const translator = createTranslator();
for (const expr of [
  '5 ** 3 ** 2',
  '(5 ** 3) ** 2',
  '5 ** (3 ** 2)',
  '5 ** 3',
]) {
  const source = `console.log(${expr});`;
  for (const to of ['python@2', 'llvm', 'sql', 'bash']) {
    try {
      const { equivalent, translation } = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      console.log(
        expr,
        to,
        equivalent,
        translator.translate(translation, to, 'javascript').trim()
      );
      if (process.env.UT_VERBOSE && !equivalent && to === 'llvm') {
        const { main } = readLlvm(translation);
        console.log(main.slotNames, main.code, foldPowers(main).code);
        console.log(translation);
      }
    } catch (error) {
      console.log(expr, to, error.message.substring(0, 50));
    }
  }
}
