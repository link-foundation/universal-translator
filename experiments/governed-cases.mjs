// Prints how Russian wordings govern slot cases in both directions.
import { translate } from '../js/src/index.js';
const py =
  'digits = [1, 2]\ndivisor = 2\nnumber = 4\nfor index in range(len(digits)):\n    digits[index] = number % divisor\nreturn False\n';
for (const id of ['russian', 'minimal-russian']) {
  const words = translate(py, 'python', id);
  console.log(`--- ${id}\n${words}`);
  console.log(translate(words, id, 'python'));
}
console.log(
  translate(
    'Если 1 меньше чем число, сделать это:\n  Вернуть ложь.\n',
    'russian',
    'python'
  )
);
