import { createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
const t = createTranslator();
const profiles = [...t.languages(), ...t.naturalLanguages()].flatMap(
  ({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]
);
const tests = {
  output: 'console.log("Hello");',
  arithmetic: 'console.log(2 + 3 * 4);',
  unicode: 'console.log("אמר 😃");',
  integer: 'console.log(123456789);',
  branch: 'if (1 < 2) { console.log("yes"); } else { console.log("no"); }',
  loop: 'for(let i = 0; i < 4; i++){console.log(i);}',
  binding: 'let n = 42; console.log(n);',
  function: 'function square(n){return n*n;} console.log(square(4));',
  comparison: 'console.log(7 < 9);',
  array: 'let values=[1,2,3]; console.log(values[0]);',
};
console.log('profiles', profiles.length);
for (const [name, source] of Object.entries(tests)) {
  const m = t.toMeta(source, 'javascript');
  const issues = new Map();
  for (const id of profiles) {
    try {
      const code = t.fromMeta(m, id, { from: 'javascript' });
      const diff = meaningDifference(m, t.toMeta(code, id));
      if (!diff) {
        continue;
      }
      if (process.env.TRACE) {
        console.error(name, id, diff, code.slice(0, 1000));
      }
      throw new Error(diff);
    } catch (e) {
      const key = e.message
        .replace(/^(\S+) does not support (\S+):.*/u, 'unsupported $2')
        .slice(0, 140);
      if (!issues.has(key)) {
        issues.set(key, []);
      }
      issues.get(key).push(id);
    }
  }
  console.log(
    name,
    profiles.length - [...issues.values()].flat().length,
    [...issues].map(([err, ids]) => `${ids.join(',')}: ${err}`).join('\n')
  );
}
