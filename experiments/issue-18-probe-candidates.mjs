// Translate candidate Rosetta Code programs into every target and classify
// each pair: written, refused by a support declaration, or failed.
//
//   node experiments/issue-18-probe-candidates.mjs [program...] > log
import { createGrammarTranslator } from '../js/src/translator.js';
import { grammarLanguageIds } from '../js/src/formal/languages.js';
import { machineTargetIds } from '../js/src/formal/machine.js';

const t = createGrammarTranslator();
export const programs = {
  'arithmetic-mean': `// Arithmetic mean of a list of real numbers
const values = [1.0, 2.0, 4.0, 8.0];
let total = 0.0;
for (const value of values) {
  total = total + value;
}
console.log(total / values.length);
console.log(2.5 * 4.5);
console.log(7.0 / 2.0);
`,
  'temperature-conversion': `// Celsius to Fahrenheit and back
function toFahrenheit(celsius) {
  return celsius * 9.0 / 5.0 + 32.0;
}
function toCelsius(fahrenheit) {
  return (fahrenheit - 32.0) * 5.0 / 9.0;
}
console.log(toFahrenheit(37.5));
console.log(toFahrenheit(-17.5));
console.log(toCelsius(144.5));
`,
  'string-length': `// Length of a string, in characters
const text = 'hello world';
console.log(text.length);
console.log('abc'.length);
`,
  'repeat-a-string': `// Repeat a string a number of times
let repeated = '';
for (let count = 0; count < 5; count++) {
  repeated = repeated + 'ha';
}
console.log(repeated);
`,
  'count-vowels': `// Count the vowels of a text by character access
const text = 'universal translator';
let vowels = 0;
for (let index = 0; index < text.length; index++) {
  const letter = text[index];
  if (letter === 'a' || letter === 'e' || letter === 'i' || letter === 'o' || letter === 'u') {
    vowels = vowels + 1;
  }
}
console.log(vowels);
`,
  'reverse-a-string': `// Reverse a string character by character
const text = 'stressed';
let reversed = '';
for (let index = text.length - 1; index >= 0; index--) {
  reversed = reversed + text[index];
}
console.log(reversed);
`,
};
const chosen = process.argv.slice(2);
const targets = [...grammarLanguageIds, ...machineTargetIds];
for (const [name, source] of Object.entries(programs)) {
  if (chosen.length && !chosen.includes(name)) {
    continue;
  }
  const counts = { written: [], refused: [], failed: [] };
  for (const to of targets) {
    try {
      const text = t.translate(source, 'javascript', to);
      counts.written.push(to);
      if (process.env.SHOW) {
        console.log(`----- ${name} -> ${to}\n${text}`);
      }
    } catch (error) {
      const refused = /does not support/.test(error.message);
      counts[refused ? 'refused' : 'failed'].push(
        `${to}${refused ? '' : ` (${error.message.split('\n')[0].slice(0, 80)})`}`
      );
    }
  }
  console.log(
    `== ${name}: written ${counts.written.length}, refused ${counts.refused.length}, failed ${counts.failed.length}`
  );
  console.log(`   refused: ${counts.refused.join(' ')}`);
  console.log(`   failed: ${counts.failed.join('; ')}`);
}
