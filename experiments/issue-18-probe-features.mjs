// Probe string, lambda and record feature shapes across every target.
import { createGrammarTranslator } from '../js/src/translator.js';
import { grammarLanguageIds } from '../js/src/formal/languages.js';
import { machineTargetIds } from '../js/src/formal/machine.js';
const t = createGrammarTranslator();
const programs = {
  stringsLocal: `// Reverse a literal by characters.
const text = 'hello';
let result = '';
for (let i = text.length - 1; i >= 0; i--) {
  result = result + text[i];
}
console.log(result);
`,
  stringsOps: `// Common string operations.
const text = 'Hello, World';
console.log(text.length);
console.log(text.toUpperCase());
console.log(text.toLowerCase());
console.log(text.substring(0, 5));
console.log(text.indexOf('World'));
console.log(text.split(', ').length);
console.log(text.includes('World'));
console.log(text.trim());
console.log(text.charAt(1));
console.log(text.replace('World', 'There'));
`,
  stringCharCode: `const text = 'abc';
for (const c of text) {
  console.log(c);
}
`,
  lambdaVariable: `const double = (x) => x * 2;
console.log(double(21));
`,
  lambdaNoArgs: `const hello = () => 42;
console.log(hello());
`,
  lambdaAsArg: `function apply(f, x) {
  return f(x);
}
console.log(apply((x) => x * 2, 21));
`,
  recordObjectLiteral: `const p = { x: 3, y: 4 };
console.log(p.x * p.x + p.y * p.y);
`,
  stack: `const stack = [];
stack.push(1);
stack.push(2);
console.log(stack.pop());
console.log(stack.length);
`,
  map: `const ages = new Map();
ages.set('a', 1);
console.log(ages.get('a'));
`,
  realLoop: `let sum = 0.0;
for (let i = 1; i <= 4; i++) {
  sum = sum + 1.0 / i;
}
console.log(sum);
`,
  realMath: `console.log(Math.sqrt(2.0));
console.log(Math.floor(2.7));
console.log(Math.PI);
`,
};
for (const [name, source] of Object.entries(programs)) {
  const failures = [];
  for (const target of [...grammarLanguageIds, ...machineTargetIds]) {
    try {
      t.translate(source, 'javascript', target);
    } catch (error) {
      failures.push(
        `${target}: ${String(error.message).split('\n')[0].slice(0, 90)}`
      );
    }
  }
  console.log(`## ${name}: ${failures.length} failures`);
  const seen = new Map();
  for (const f of failures) {
    const m = f.split(': ').slice(1).join(': ');
    seen.set(m, (seen.get(m) ?? []).concat(f.split(':')[0]));
  }
  for (const [m, ls] of seen) {
    console.log(`  [${ls.length}] ${m} <- ${ls.join(',')}`);
  }
}
