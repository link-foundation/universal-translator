import { translationOnly } from './translation-only.js';
import { expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  checkedTranslation,
  javascriptEngine,
  assertBehavior,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();

function checkBehavior(source, target, runs) {
  if (!translationOnly) {
    assertBehavior(observeProgram, source, target, runs);
  }
}

function roundTrip(source, stdout) {
  const translations = new Set();
  for (const target of [
    'r',
    'zig',
    'nasm',
    'gas',
    'arm64',
    'cil',
    'jvm',
    'llvm',
    'wat',
  ]) {
    const machine = checkedTranslation(engine, source, 'javascript', target);
    translations.add(checkedTranslation(engine, machine, target, 'javascript'));
  }
  for (const back of translations) {
    checkBehavior(back, 'javascript', [{ stdout }]);
  }
}

it('separates a loop index from a later local with the same spelling', () => {
  roundTrip(
    `for (let i = 0; i < 2; i++) {
  console.log(i);
}
for (let j = 0; j < 2; j++) {
  let start = 3;
  let stop = 5;
  let i = start;
  while (i < stop) {
    console.log(i);
    i++;
  }
}
`,
    '0\n1\n3\n4\n3\n4\n'
  );
});

it('recovers a counter reused by an independent nested loop in Zig', () => {
  const source = `for (let i = 0; i < 2; i++) {
  console.log(i);
}
for (let j = 0; j < 1; j++) {
  if (j === 0) {
    for (let i = 3; i < 5; i++) {
      console.log(i);
    }
  }
}
`;
  const zig = checkedTranslation(engine, source, 'javascript', 'zig');
  const back = checkedTranslation(engine, zig, 'zig', 'javascript');
  checkBehavior(back, 'javascript', [{ stdout: '0\n1\n3\n4\n' }]);
});

it('preserves shadowed outer variables and avoids collisions with user identifiers', () => {
  roundTrip(
    `let iCounter = 9;
let i = 12;
for (let i = 0; i < 2; i++) {
  for (let i = 3; i < 5; i++) {
    console.log(i);
  }
  console.log(i);
}
i = i + 1;
console.log(iCounter);
console.log(i);
`,
    '3\n4\n0\n3\n4\n1\n9\n13\n'
  );
});

it('keeps a counter assigned before the loop and read afterwards live', () => {
  for (const init of ['i = 0', 'var i = 0']) {
    const source = `var i = 9;
for (${init}; i < 2; i++) {
  console.log(i);
}
console.log(i);
`;
    const js = engine.translate(source, 'javascript', 'javascript');
    expect(js).toContain('while (');
    roundTrip(source, '0\n1\n2\n');
  }
});

it('retains the shared index spelling in consecutive Python loops', () => {
  const source =
    'for i in range(2):\n    print(i)\nfor i in range(2, 5):\n    print(i)\n';
  const js = checkedTranslation(engine, source, 'python', 'javascript');
  expect(js).not.toContain('iCounter');
});

it('matches only the scoped uses of a converted counter with a separate local', () => {
  const source =
    'while False:\n    i = 3\n    print(i)\nfor i in range(2):\n    print(i)\n';
  const js = checkedTranslation(engine, source, 'python', 'javascript');
  expect(() =>
    engine.assertMeaning(
      source,
      js.replace('console.log(i);', 'console.log(5);'),
      'python',
      'javascript'
    )
  ).toThrow();
});

it('reevaluates a classic loop bound that reads its counter or another updated variable', () => {
  for (const [source, expected] of [
    [
      'const n = 25; for (let d = 2; d <= Math.trunc(n / d); d++) { console.log(d); }',
      '2\n3\n4\n5\n',
    ],
    [
      'let limit = 5; for (let j = 0; j < limit; j++) { console.log(j); limit--; }',
      '0\n1\n2\n',
    ],
    ['for (let k = 0; k < 5; k++) { console.log(k); k++; }', '0\n2\n4\n'],
    [
      'for (let index = 0; index < 7; index++) { console.log(index); index += 2; continue; }',
      '0\n3\n6\n',
    ],
    [
      'let tries = 0; for (var n = 0; n < 7; n += 2) { tries++; if (tries > 5) { break; } if (n === 2) { continue; } for (let j = 0; j < 2; j++) { if (j === 0) { continue; } console.log(n); } } console.log(tries);',
      '0\n4\n6\n4\n',
    ],
    [
      'const values = [1]; for (let i = 0; i < values.length; i++) { if (i === 0) { values.push(2); } console.log(values[i]); }',
      '1\n2\n',
    ],
    [
      'const bounds = [3]; for (let j = 0; j < bounds[0]; j++) { console.log(j); bounds[0] = 1; }',
      '0\n',
    ],
  ]) {
    for (const target of ['python', 'rust']) {
      const out = checkedTranslation(engine, source, 'javascript', target);
      expect(out).toContain('while ');
      const back = checkedTranslation(engine, out, target, 'javascript');
      checkBehavior(back, 'javascript', [{ stdout: expected }]);
    }
  }
});

it('rechecks a native growing slice and groups the Rust length cast', () => {
  const original =
    'values = [1, 2]\nwhile len(values) < 4:\n    values.append(3)\nprint(len(values))';
  for (const [language, spelling] of [
    ['go', 'values = append(values, 3)'],
    ['rust', '(values.len() as i64) < 4'],
  ]) {
    const out = checkedTranslation(engine, original, 'python', language);
    expect(out).toContain(spelling);
    const back = checkedTranslation(engine, out, language, 'javascript');
    checkBehavior(back, 'javascript', [{ stdout: '4\n' }]);
  }
});

it('uses unconditional Go and Rust loops only for a literal true guard', () => {
  const countdown =
    'def down(n):\n    while True:\n        if n == 0:\n            return n\n        n -= 1\n\nprint(down(4))';
  for (const [source, go, rust, stdout] of [
    [countdown, 'for {', 'loop {', '0\n'],
    ['while True:\n    print(9)\n    break', 'for {', 'loop {', '9\n'],
    [
      'while False:\n    print(1)\nprint(0)',
      'for false {',
      'while false {',
      '0\n',
    ],
    [
      'flag = True\nwhile flag:\n    print(8)\n    flag = False',
      'for flag {',
      'while flag {',
      '8\n',
    ],
  ]) {
    for (const [target, header] of [
      ['go', go],
      ['rust', rust],
    ]) {
      const out = checkedTranslation(engine, source, 'python', target);
      expect(out).toContain(header);
      const back = checkedTranslation(engine, out, target, 'javascript');
      checkBehavior(back, 'javascript', [{ stdout }]);
    }
  }
});

it('captures Python range bounds before writes to their sources', () => {
  const cases = [
    [
      'values = [3]\nfor i in range(values[0]):\n    print(i)\n    values[0] = 1',
      '0\n1\n2\n',
    ],
    [
      'range_end = 42\nstart = 1\nlimit = 4\nfor i in range(start, limit):\n    limit = 0\n    print(i)\nprint(range_end)',
      '1\n2\n3\n42\n',
    ],
    [
      'items = [5, 6]\nfor i in range(len(items)):\n    print(i)\n    if i < 2:\n        items.append(7)\nprint(len(items))',
      '0\n1\n4\n',
    ],
  ];
  for (const [source, stdout] of cases) {
    for (const target of ['go', 'javascript', 'rust']) {
      const out = checkedTranslation(engine, source, 'python', target);
      const back = checkedTranslation(engine, out, target, 'javascript');
      checkBehavior(back, 'javascript', [{ stdout }]);
    }
  }
});

it('does not capture a length for a nested read-only length call', () => {
  const source =
    'function pairs(a) { for (let i = 0; i < a.length; i++) { for (let j = i + 1; j < a.length; j++) { console.log(a[i] + a[j]); } a[i] = 0; } } pairs([1, 2, 4]);';
  const rust = checkedTranslation(engine, source, 'javascript', 'rust');
  const back = checkedTranslation(engine, rust, 'rust', 'javascript');
  expect(back).not.toContain('rangeEnd');
  checkBehavior(back, 'javascript', [{ stdout: '3\n5\n6\n' }]);
});

it('declares a later Python write after a fresh loop binding has expired in the target', () => {
  for (const iterable of ['range(len(values))', 'values']) {
    const source = `values = [1, 2]
for i in ${iterable}:
    print(i)
for step in range(2):
    i = step + 3
    while i > 0:
        print(i)
        i -= 1
`;
    for (const [target, declaration] of [
      ['go', 'i := step'],
      ['rust', 'let mut i'],
      ['javascript', 'let i = step'],
    ]) {
      const out = checkedTranslation(engine, source, 'python', target);
      expect(out).toContain(declaration);
      if (target === 'javascript') {
        checkBehavior(out, 'javascript', [
          {
            stdout: `${
              iterable === 'values' ? '1\n2\n' : '0\n1\n'
            }3\n2\n1\n4\n3\n2\n1\n`,
          },
        ]);
      }
    }
  }
});

it('lowers conditional restarts after allocating Scala array storage', () => {
  const source = `const numbers = [];
numbers.push(3);
numbers.push(4);
for (let i = 0; i < 2; i++) {
    if (i === 0) {
        continue;
    }
    console.log(numbers[i]);
}`;
  for (const target of ['scala', 'scala@2.9']) {
    const scala = checkedTranslation(engine, source, 'javascript', target);
    const back = checkedTranslation(engine, scala, target, 'javascript');
    checkBehavior(back, 'javascript', [{ stdout: '4\n' }]);
  }
});

it('declares a descending index after an earlier counting loop has ended', () => {
  for (const [language, source] of [
    [
      'go',
      `package main
import "fmt"
func main() {
    for n := 0; n < 2; n++ {
        fmt.Println(n)
    }
    for n := 3; n > 1; n-- {
        fmt.Println(n)
    }
}`,
    ],
    [
      'javascript',
      'for (let n = 0; n < 2; n++) { console.log(n); } for (let n = 3; n > 1; n--) { console.log(n); }',
    ],
    [
      'c',
      '#include <stdio.h>\nint main(void) { for (int n = 0; n < 2; n++) { printf("%d\\n", n); } for (int n = 3; n > 1; n--) { printf("%d\\n", n); } return 0; }',
    ],
  ]) {
    for (const target of ['javascript', 'python', 'rust']) {
      const out = checkedTranslation(engine, source, language, target);
      if (target === 'javascript') {
        checkBehavior(out, target, [{ stdout: '0\n1\n3\n2\n' }]);
      }
    }
  }
});

it('expires a Go branch declaration before a later loop initializer', () => {
  const source = `package main
import "fmt"
func main() {
    total := 0
    if true {
        k := 9
        fmt.Println(k)
        total = k
    }
    for k := 1; k < 5; k += 2 {
        fmt.Println(k)
        total += k
    }
    fmt.Println(total)
}`;
  for (const target of ['javascript', 'python', 'rust']) {
    const out = checkedTranslation(engine, source, 'go', target);
    if (target === 'javascript') {
      expect(out).toContain('let k = 1;');
      checkBehavior(out, target, [{ stdout: '9\n1\n3\n13\n' }]);
    }
  }
});

it('separates foreach elements from subsequent implicit declarations', () => {
  const values = 'const a = [1, 2]; for (const x of a) { console.log(x); }';
  for (const target of ['ruby', 'php', 'python']) {
    for (const source of [
      `${values} const x = 4; console.log(x);`,
      'let x = 0; const a = [1, 2]; for (const item of a) { x += item; } x = 4; console.log(x);',
    ]) {
      const out = checkedTranslation(engine, source, 'javascript', target);
      checkedTranslation(engine, out, target, 'javascript');
    }
  }
});

it('preserves a previous binding or read of an implicit loop variable', () => {
  const translator = createGrammarTranslator();
  for (const [language, loop, init, show, increment, assign] of [
    [
      'ruby',
      'a = [1, 2]\nfor x in a\n  puts x\nend',
      'x = 0',
      'puts x',
      'x += 2',
      'x = 4',
    ],
    [
      'php',
      '$a = [1, 2]; foreach ($a as $x) { echo $x, PHP_EOL; }',
      '$x = 0;',
      'echo $x, PHP_EOL;',
      '$x += 2;',
      '$x = 4;',
    ],
    [
      'python',
      'a = [1, 2]\nfor x in a:\n    print(x)',
      'x = 0',
      'print(x)',
      'x += 2',
      'x = 4',
    ],
  ]) {
    for (const lines of [
      [init, loop],
      [loop, show],
      [loop, increment],
    ]) {
      const source = [...lines, assign].join('\n');
      const statements = translator.toMeta(source, language).main.statements;
      expect(statements.at(-1).kind).toBe('Assignment');
    }
  }
});

it('keeps Zig mutation local to the function that writes the binding', () => {
  const source = `function encode(n) {
  let size = 1;
  if (n > 10) {
    size = 2;
  }
  return size;
}
function decode(bytes) {
  const size = bytes.length;
  return size;
}
console.log(encode(11) + decode([3, 4]));
`;
  const written = checkedTranslation(engine, source, 'javascript', 'zig');
  expect(written).toContain('var size: i64');
  expect(written).toContain('const size: i64');
});

it('normalizes controlled counting loops and freezes changing range bounds', () => {
  for (const [source, stdout] of [
    [
      'Create pos with value 0.\nWhile pos falls below 3, repeat this:\n  Write pos and end the line.\n  Increase pos by 1.',
      '0\n1\n2\n',
    ],
    [
      'Create values with value the list (3).\nFor each pos from 0 to item 0 of values minus 1, repeat this:\n  Write pos and end the line.\n  Change item 0 of values to 1.',
      '0\n1\n2\n',
    ],
    [
      'Create pos with value 0.\nWhile pos falls below 3, repeat this:\n  Increase pos by 1.\nWrite pos and end the line.',
      '3\n',
    ],
  ]) {
    const out = checkedTranslation(engine, source, 'english', 'javascript');
    checkBehavior(out, 'javascript', [{ stdout }]);
  }
});

it('distinguishes a Perl dereference in a loop initializer from the body', () => {
  const source = String.raw`my $items = [5, 8, 13];
for (my $i = scalar(@{$items}) - 1; $i > -1; $i--) {
  print($items->[$i] . "\n");
}
for my $value (@{$items}) {
  print($value . "\n");
}
`;
  const js = checkedTranslation(engine, source, 'perl', 'javascript');
  checkBehavior(js, 'javascript', [{ stdout: '13\n8\n5\n5\n8\n13\n' }]);
});

it('declares a local that reuses a finished Crystal or MATLAB loop index', () => {
  for (const [language, source] of [
    ['crystal', '(0...3).each do |i|\n  puts(i)\nend\ni = 7\nputs(i)\n'],
    [
      'matlab',
      "for i = 0:2\n    fprintf('%d\\n', i);\nend\ni = 7;\nfprintf('%d\\n', i);\n",
    ],
  ]) {
    const js = checkedTranslation(engine, source, language, 'javascript');
    expect(js).toContain('const i = 7;');
    checkBehavior(js, 'javascript', [{ stdout: '0\n1\n2\n7\n' }]);
  }
});

it('keeps Zig mutations local to sibling loop bodies', () => {
  const source = `for (let i = 0; i < 2; i++) {
  const value = i + 1;
  console.log(value);
}
for (let j = 0; j < 2; j++) {
  let value = j + 2;
  if (j === 1) {
    value = 7;
  }
  console.log(value);
}
`;
  const zig = checkedTranslation(engine, source, 'javascript', 'zig');
  expect(zig).toContain('const value: i64');
  expect(zig).toContain('var value: i64');
});

it('keeps disjoint Rust locals with different types in separate storage', () => {
  const source = `fn main() {
    let gray_local = 7;
    let mut n = 2;
    while n > 0 {
        let gray = n;
        println!("{}", gray);
        n -= 1;
    }
    let mut gray = vec![3, 4];
    gray[0] = gray[1] + gray_local;
    println!("{}", gray[0]);
}`;
  for (const target of ['fortran', 'llvm', 'wat', 'javascript']) {
    const out = checkedTranslation(engine, source, 'rust', target);
    expect(out.includes('gray_local2') || out.includes('grayLocal2')).toBe(
      true
    );
    checkBehavior(out, target, [{ stdout: '2\n1\n11\n' }]);
  }
});

it('separates a scoped counter from an inferred descending initializer', () => {
  const source = `for (let n = 0; n < 2; n++) {
  for (let k = 0; k < 2; k++) {
    console.log(k);
  }
  for (let k = 3; k >= 0; k--) {
    console.log(k);
  }
}`;
  const stdout = '0\n1\n3\n2\n1\n0\n'.repeat(2);
  roundTrip(source, stdout);
  for (const target of ['pascal', 'ada', 'bash']) {
    const out = checkedTranslation(engine, source, 'javascript', target);
    const back = checkedTranslation(engine, out, target, 'javascript');
    checkBehavior(back, 'javascript', [{ stdout }]);
  }
});
