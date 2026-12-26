// Exercise the same requests as a locked target, including whole-machine output.
import { createGrammarTranslator } from '../../js/src/translator.js';
import { languageEntries } from '../../examples/universal-app/src/languages.js';

const translator = createGrammarTranslator();
const samples = {
  Program: 'function add(a, b) { return a + b; }\nconsole.log(add(2, 3));',
  Function: 'function add(a, b) { return a + b; }',
  Statement: 'console.log(42);',
  Expression: '2 + 3',
};
for (const { id, machine } of languageEntries(translator)) {
  for (const [kind, input] of Object.entries(samples)) {
    try {
      const result = translator.translatePartial(input, 'javascript', id, {
        fragment: !machine,
      });
      if (!result.complete || !result.text.trim()) {
        console.log(id, kind, result.errors);
      }
    } catch (error) {
      console.log(id, kind, error.message);
    }
  }
}
