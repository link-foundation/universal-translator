// Inspect the Meta guards used by the file scan planner without running input.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { walk } from '../../js/src/meta/tree.js';
const t = createTranslator();
function term(x) {
  if (x.kind === 'Binary') {
    return `(${term(x.left)} ${x.operator} ${term(x.right)})`;
  }
  if (x.kind === 'Name') {
    return x.name;
  }
  if (x.kind === 'Length') {
    return `${term(x.array)}.length`;
  }
  if (x.kind === 'Number' || x.kind === 'Text') {
    return JSON.stringify(x.value);
  }
  return `${x.kind}(${(x.arguments ?? []).map(term).join(', ')})`;
}
for (const id of process.argv.slice(2)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected page ID');
  }
  const { source } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  );
  const program = t.toMeta(source, 'javascript');
  console.log('Page', id);
  const names = [];
  walk(program, (v) => {
    if (v.kind === 'While') {
      console.log('while', term(v.condition), v.body.statements.at(-1)?.name);
    }
    if (v.kind === 'CountingLoop') {
      console.log('counter', v.variable, term(v.start), term(v.end));
    }
    if (['Parameter', 'Declaration', 'CountingLoop'].includes(v.kind)) {
      names.push(v.name ?? v.variable);
    }
  });
  console.log(names.length, names.join(' '));
}
