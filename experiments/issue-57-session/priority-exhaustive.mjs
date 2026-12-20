import assert from 'node:assert/strict';
import { textSearch } from '../../examples/rosetta/priority/text-search.mjs';
import { textPatterns } from '../../examples/rosetta/priority/text-patterns.mjs';
import { textOperations } from '../../examples/rosetta/priority/text-operations.mjs';
import { runInNewContext } from 'node:vm';
import { execFileSync } from 'node:child_process';
// Run only the locally authored programs from the priority registry.
const programs = [...textSearch, ...textPatterns, ...textOperations];
const f = Object.fromEntries(
  programs.map((task) => [
    task.name,
    runInNewContext(`${task.javascript}\n${task.name}`, {}, { timeout: 200 }),
  ])
);
const alphabet = ['b', '😀', 'a'];
const words = [''];
for (let i = 0; i < 4; i++) {
  words.push(
    ...words
      .filter((s) => [...s].length === i)
      .flatMap((s) => alphabet.map((ch) => s + ch))
  );
}
const subsequences = new Map(
  words.map((word) => [
    word,
    [...word].reduce(
      (acc, ch) => [...acc, ...acc.map((part) => part + ch)],
      ['']
    ),
  ])
);
// Breadth-first search over actual edits, independent of both DP tables.
// For these short strings all intermediate states of length <=4 suffice.
function distances(start, transpose) {
  const d = new Map([[start, 0]]);
  for (const [word, n] of d) {
    const a = [...word];
    const add = (v) => {
      if (!d.has(v)) {
        d.set(v, n + 1);
      }
    };
    for (let i = 0; i <= a.length; i++) {
      const left = a.slice(0, i).join(''),
        right = a.slice(i + 1).join('');
      if (i < a.length) {
        add(`${left}${right}`);
      }
      if (transpose && i + 1 < a.length) {
        add(`${left}${a[i + 1]}${a[i]}${a.slice(i + 2).join('')}`);
      }
      for (const c of alphabet) {
        if (i < a.length) {
          add(`${left}${c}${right}`);
        }
        if (a.length < 4) {
          add(`${left}${c}${a.slice(i).join('')}`);
        }
      }
    }
  }
  return d;
}
for (const a of words) {
  const plain = distances(a, false);
  const swaps = distances(a, true);
  const candidates = subsequences.get(a);
  const isPalindrome = (s) => s === [...s].reverse().join('');
  const best = candidates
    .filter((s) => a.includes(s) && isPalindrome(s))
    .sort(
      (s, t) => [...t].length - [...s].length || a.indexOf(s) - a.indexOf(t)
    )[0];
  assert.equal(f.palindrome(a), best);
  for (const b of words) {
    const index = a.indexOf(b);
    const position = index === -1 ? -1 : [...a.slice(0, index)].length;
    for (const name of ['boyer', 'kmp']) {
      assert.equal(f[name](a, b), position);
    }
    assert.equal(f.distance(a, b), plain.get(b));
    assert.equal(f.damerau(a, b), swaps.get(b));
    const common = candidates.filter((s) => subsequences.get(b).includes(s));
    const result = f.subsequence(a, b);
    assert.ok(common.includes(result));
    assert.equal(
      [...result].length,
      Math.max(...common.map((s) => [...s].length))
    );
    const maximum = (filter) =>
      candidates
        .filter(filter)
        .sort((s, t) => [...t].length - [...s].length)[0];
    assert.equal(
      f.lcp([a, b]),
      maximum((s) => a.startsWith(s) && b.startsWith(s))
    );
    assert.equal(
      f.lcs([a, b]),
      maximum((s) => a.endsWith(s) && b.endsWith(s))
    );
  }
}
console.log(
  words.length,
  'palindromes and',
  words.length ** 2,
  'word pairs passed for KMP, Boyer–Moore, both edit distances, longest common subsequence, prefix and suffix'
);

// Also check independent Python source against the JavaScript functions.
const names = [
  'lcp',
  'lcs',
  'onceOverall',
  'onceEach',
  'distance',
  'damerau',
  'kmp',
  'boyer',
  'subsequence',
  'uncomment',
];
const tasks = names.map((n) => programs.find((p) => p.name === n));
const rows = [];
for (const a of words) {
  for (const b of words) {
    rows.push([
      a,
      b,
      tasks.map((t) => (t.textLists ? f[t.name]([a, b]) : f[t.name](a, b))),
    ]);
  }
}
const python = `
import json
import sys
data=json.load(sys.stdin)
scope={}
exec(data['functions'],scope)
for a,b,expected in data['rows']:
    for name,value in zip(data['names'],expected):
        args=([a,b],) if name in data['lists'] else (a,b)
        actual=scope[name](*args)
        if actual != value:
            raise AssertionError((name,a,b,value,actual))
print(len(data['rows']),'Python pairs agree with JavaScript across',len(data['names']),'algorithms')
`;
process.stdout.write(
  execFileSync('python3', ['-I', '-c', python], {
    input: JSON.stringify({
      names,
      rows,
      lists: tasks.filter((t) => t.textLists).map((t) => t.name),
      functions: tasks.map((t) => t.python).join('\n\n'),
    }),
    timeout: 30000,
  })
);
