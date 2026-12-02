import { createGrammarTranslator } from '../js/src/translator.js';
import { grammarLanguageIds } from '../js/src/formal/languages.js';
import { machineTargetIds } from '../js/src/formal/machine.js';
const t = createGrammarTranslator();
const programs = {
  namedAsArgument: `function double(x) {
  return x * 2;
}
function apply(f, x) {
  return f(x);
}
console.log(apply(double, 21));
`,
  lambdaVariableAsArgument: `const double = (x) => x * 2;
function apply(f, x) {
  return f(x);
}
console.log(apply(double, 21));
`,
  lambdaVariable: `const double = (x) => x * 2;
const add = (a, b) => a + b;
console.log(double(21));
console.log(add(double(2), 3));
`,
  closure: `function makeAdder(n) {
  return (x) => x + n;
}
const addFive = makeAdder(5);
console.log(addFive(10));
`,
  pushPopArray: `const stack = [];
stack.push(4);
stack.push(5);
console.log(stack.pop());
console.log(stack.length);
`,
};
const show = process.argv[2];
for (const [name, source] of Object.entries(programs)) {
  const failures = new Map();
  for (const target of [...grammarLanguageIds, ...machineTargetIds]) {
    try {
      const out = t.translate(source, 'javascript', target);
      if (
        show === name &&
        ['c', 'fortran', 'pascal', 'bash', 'python', 'nasm'].includes(target)
      ) {
        console.log(`----- ${name} -> ${target}\n${out}`);
      }
    } catch (error) {
      const m = String(error.message).split('\n')[0].slice(0, 80);
      failures.set(m, (failures.get(m) ?? []).concat(target));
    }
  }
  console.log(`## ${name}: ${[...failures.values()].flat().length} failures`);
  for (const [m, ls] of failures) {
    console.log(`  [${ls.length}] ${m} <- ${ls.join(',')}`);
  }
}
