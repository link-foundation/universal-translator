import {
  createTranslator,
  checkEquivalence,
  formatMeta,
} from '../../js/src/index.js';

const reader = createTranslator();
for (const [from, source] of [
  ['javascript', 'const p=7; let list=""; list+=String(p); console.log(list);'],
  ['javascript', 'const p=7; const text=String(p); console.log(text);'],
  ['javascript', 'function String(x){return x+1;} console.log(String(3));'],
  ['javascript', 'function String(x){return x+1;} console.log("t"+String(3));'],
  ['python', 'p=7\ntext=""\ntext+=str(p)\nprint(text)\n'],
]) {
  const to = 'javascript';
  const translation = reader.translate(source, from, to, { mode: 'literal' });
  console.log(
    source,
    translation,
    formatMeta(reader.toMeta(source, from)),
    checkEquivalence(reader, { source, from, to, translation }).differences
  );
}
