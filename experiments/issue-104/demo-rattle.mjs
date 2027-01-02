// Render the app's four example choices with a deterministic failed first draw.
// Bundle with bun build --target=browser and load as a module in an HTML page.
import { createGrammarTranslator as createTranslator } from '../../js/src/translator.js';
import {
  exampleKinds,
  randomExample,
} from '../../examples/universal-app/src/examples.js';
import {
  defaultChoices,
  languageEntries,
} from '../../examples/universal-app/src/languages.js';

const translator = createTranslator();
const languages = defaultChoices(languageEntries(translator));
function show(kind, output) {
  const label = globalThis.document.createElement('strong');
  label.textContent = kind;
  const result = globalThis.document.createElement('pre');
  result.textContent = output || 'No example available';
  if (!output) {
    result.className = 'error';
  }
  globalThis.document.body.append(label, result);
}
for (const kind of exampleKinds) {
  const example = randomExample(translator, {
    programs: { incomplete: 'function incomplete(' },
    languages,
    kind,
    target: 'rattle',
    random: () => 0.25,
    attempts: 1,
  });
  show(
    kind,
    example &&
      translator
        .translatePartial(example.source, example.from, example.to, {
          fragment: example.fragment,
        })
        .text.trim()
  );
}
