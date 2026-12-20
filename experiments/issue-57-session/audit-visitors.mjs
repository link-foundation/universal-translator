// List writes and calls with side effects inside walk callbacks for review.
// Uses the same JS parser as ESLint. Pass source paths or use git grep.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'espree';
const files = process.argv.slice(2);
if (!files.length) {
  files.push(
    ...execFileSync('git', ['grep', '-l', '-w', 'walk', '--', 'js/src/*.js'], {
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
  );
}
function possibleWrite(value) {
  return (
    value.type === 'AssignmentExpression' ||
    value.type === 'UpdateExpression' ||
    value.operator === 'delete' ||
    (value.type === 'CallExpression' &&
      [
        'push',
        'shift',
        'unshift',
        'pop',
        'splice',
        'sort',
        'reverse',
        'copyWithin',
        'fill',
        'assign',
        'set',
        'delete',
        'defineProperty',
      ].includes(value.callee.property?.name))
  );
}
let count = 0;
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const code = parse(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    loc: true,
  });
  function inspect(value, visiting = false) {
    if (!value || typeof value !== 'object') {
      return;
    }
    if (value.type === 'CallExpression' && value.callee.name === 'walk') {
      count++;
      const visitor = value.arguments[1];
      if (visitor.type === 'Identifier') {
        console.log(file, visitor.loc.start.line, visitor.name);
      }
      inspect(visitor, true);
      return;
    }
    if (visiting && possibleWrite(value)) {
      console.log(
        file,
        value.loc.start.line,
        source.slice(value.start, value.end)
      );
    }
    for (const [key, nested] of Object.entries(value)) {
      if (key !== 'loc') {
        inspect(nested, visiting);
      }
    }
  }
  inspect(code);
}
console.log('Visitors:', count);
