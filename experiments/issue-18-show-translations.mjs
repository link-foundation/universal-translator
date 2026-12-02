// Show how candidate programs translate into the hardest targets.
import { createGrammarTranslator } from '../js/src/translator.js';
const t = createGrammarTranslator();
const [name, ...targets] = process.argv.slice(2);
const programs = {
  float: `// Arithmetic mean of real numbers.
function mean(values) {
  let total = 0.0;
  for (const value of values) {
    total = total + value;
  }
  return total / values.length;
}
console.log(mean([1.5, 2.5, 4.5]));
console.log(2.5 * 4.5);
console.log(7.0 / 2.0);
`,
  string: `// Count the vowels of a text and reverse it.
const text = 'hello world';
let vowels = 0;
for (const c of text) {
  if (c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u') {
    vowels = vowels + 1;
  }
}
console.log(vowels);
console.log(text.length);
console.log(text[0]);
`,
  stack: `// A stack of integers.
const stack = [];
stack.push(1);
stack.push(2);
stack.push(3);
console.log(stack.length);
console.log(stack.pop());
console.log(stack.pop());
console.log(stack.length);
`,
};
for (const target of targets) {
  console.log(`----- ${name} -> ${target}`);
  try {
    console.log(t.translate(programs[name], 'javascript', target));
  } catch (e) {
    console.log(`ERROR ${e.message}`);
  }
}
