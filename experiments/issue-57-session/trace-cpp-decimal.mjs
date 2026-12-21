import { createTranslator } from '../../js/src/index.js';
import { walk } from '../../js/src/meta/tree.js';

// Trace only the decimal conversion and its immediate argument. The
// unknown callee models an unresolved declaration from a header.
const translator = createTranslator();
const prefix = `int square(int n) { return n * n; }
bool truth(int n) { return n > 0; }
double half(int n) { return n / 2.0; }
char letter(int n) { return 'a'; }
`;
for (const part of [
  'square(n)',
  'square(n) + 1',
  'truth(n)',
  'half(n)',
  'letter(n)',
  'missing(n)',
  'n',
]) {
  const cpp = `${prefix}std::string report(int n) {return std::to_string(${part});}`;
  const meta = translator.toMeta(cpp, 'cpp');
  const facts = [];
  walk(meta.functions.at(-1), (item) => {
    if (['Call', 'Interpolation', 'Binary'].includes(item.kind)) {
      facts.push([item.kind, item.callee, item.type]);
    }
  });
  console.log(part, JSON.stringify(facts));
}
