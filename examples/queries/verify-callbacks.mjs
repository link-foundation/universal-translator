// Run the generated PHP 5 closures on a local CLI. Associative keys are
// deliberately sparse and the first projected value is null.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../../js/src/index.js';
import { nativeExpression } from './native-expression.mjs';
const translator = createTranslator();
const expression = (source, from) =>
  nativeExpression(translator.translate(source, from, 'php@5')).expression;
const eager = expression('SELECT "Name", age FROM people;', 'sql');
const deferred = expression(
  'from person in people select person.Name;',
  'csharp'
);
const output = execFileSync(
  'php',
  [
    '-r',
    `
  $people = array(4 => array("Name" => null, "age" => 19), 8 => array("Name" => "Lin", "age" => 42));
  $rows = ${eager};
  $next = ${deferred};
  $people = array();
  echo json_encode(array($rows, $next(), $next(), $next(), $next()));
`,
  ],
  { encoding: 'utf8' }
);
assert.deepEqual(JSON.parse(output), [
  [
    [null, 19],
    ['Lin', 42],
  ],
  [true, null],
  [true, 'Lin'],
  [false],
  [false],
]);
