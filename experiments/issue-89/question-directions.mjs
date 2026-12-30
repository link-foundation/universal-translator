// Check the complete nested subject, aspect and projection after a fresh read.
import { createTranslator, naturalLanguageIds } from '../../js/src/index.js';
import { sameMeaning } from '../../js/src/meta/tree.js';

const translator = createTranslator();
const programming = translator.languages().map(({ id }) => id);
const natural = naturalLanguageIds();
const cases = {
  type: 'type(p)',
  documentation: 'p.__doc__',
  source: 'import inspect\ninspect.getsource(p)',
  details: 'p??',
  projection: '[p.__doc__ for p in people]',
  filtered: '[p.__doc__ for p in people if type(p) if p.age > 2]',
};
for (const [label, input] of Object.entries(cases)) {
  const original = translator.toMeta(`${input}\n`, 'python');
  const passed = [];
  const refused = [];
  const differences = [];
  for (const target of [...programming, ...natural]) {
    let text;
    try {
      text = translator.fromMeta(original, target);
    } catch {
      refused.push(target);
      continue;
    }
    try {
      if (!sameMeaning(original, translator.toMeta(text, target))) {
        differences.push(target);
      } else {
        passed.push(target);
      }
    } catch {
      differences.push(target);
    }
  }
  console.log(
    JSON.stringify({
      label,
      programming: programming.filter((id) => passed.includes(id)),
      programmingTotal: programming.length,
      natural: natural.filter((id) => passed.includes(id)).length,
      naturalTotal: natural.length,
      refused: refused.length,
      differences,
    })
  );
}
