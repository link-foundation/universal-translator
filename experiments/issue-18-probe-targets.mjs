// Probe which targets accept candidate programs for blocked Rosetta categories.
import { createGrammarTranslator } from '../js/src/translator.js';
import { grammarLanguageIds } from '../js/src/formal/languages.js';
import { machineTargetIds } from '../js/src/formal/machine.js';
const t = createGrammarTranslator();
const programs = {
  floating: `// Average of three real numbers.
function average(a, b, c) {
  return (a + b + c) / 3.0;
}
console.log(average(1.5, 2.5, 3.5));
console.log(2.5 * 4.0);
`,
  strings: `// Reverse a string by characters.
function reverse(text) {
  let result = '';
  for (let i = text.length - 1; i >= 0; i--) {
    result = result + text[i];
  }
  return result;
}
console.log(reverse('hello'));
`,
  higherOrder: `// Apply a function to each element.
function apply(values, f) {
  const result = [];
  for (const v of values) {
    result.push(f(v));
  }
  return result;
}
console.log(apply([1, 2, 3], (x) => x * 2));
`,
  records: `// A point record.
class Point { constructor(x, y) { this.x = x; this.y = y; } }
const p = new Point(3, 4);
console.log(p.x * p.x + p.y * p.y);
`,
  foreach: `// Sum with for-each.
const values = [1, 2, 3];
let total = 0;
for (const v of values) {
  total = total + v;
}
console.log(total);
`,
};
for (const [name, source] of Object.entries(programs)) {
  const failures = [];
  for (const target of [...grammarLanguageIds, ...machineTargetIds]) {
    try {
      t.translate(source, 'javascript', target);
    } catch (error) {
      failures.push(
        `${target}: ${String(error.message).split('\n')[0].slice(0, 100)}`
      );
    }
  }
  console.log(`## ${name}: ${failures.length} failures`);
  for (const f of failures) {
    console.log(`  ${f}`);
  }
}
