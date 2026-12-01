// Checks the regression-test inputs for governed slot cases.
import { translate } from '../js/src/index.js';
const py =
  'digits = [1, 2]\ncount = len(digits)\ndigits[0] = count\nreturn False\n';
for (const id of ['russian', 'minimal-russian']) {
  const words = translate(py, 'python', id);
  console.log(`--- ${id}\n${words}`);
  console.log(
    translate(words, id, 'python') === translate(py, 'python', 'python')
  );
}
const js =
  'const divisor = 3;\nlet number = 9;\nif (number % divisor === 0) {\n  number = 1;\n}\n';
const ru = translate(js, 'javascript', 'russian');
console.log(
  ru,
  translate(ru, 'russian', 'javascript') ===
    translate(js, 'javascript', 'javascript')
);
