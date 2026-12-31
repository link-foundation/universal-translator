import { itNative, translationOnly } from './translation-only.js';
import { execute } from '../src/live/execution-runtime.js';
import { describe, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { meaningDifference, walk } from '../src/meta/tree.js';
const t = createTranslator();
const source = `def first():
    print(101)
    return -7

def second():
    print(202)
    return 3

def combine(left, right):
    return left - right

print(first() // second())
print(first() % second())
print(combine(first(), second()))
print(first() - second())
count = 0
while first() // second() < -2 and count < 2:
    count += 1
if 1 < 0 and first() // second() < 0:
    print(999)
`;
describe('C-family operand evaluation order', () => {
  it('sequences scalar calls and arithmetic at their original expression site', () => {
    const meta = t.toMeta(source, 'python');
    for (const to of ['c', 'cpp', 'objc']) {
      const written = t.fromMeta(meta, to, { from: 'python' });
      assert.match(written, /ut_?evaluation1 = first\(\)/i);
      assert.match(written, /ut_?evaluation2 = second\(\)/i);
      const read = t.toMeta(written, to);
      assert.match(t.fromMeta(read, 'cpp'), /ut_evaluation1 = first\(\)/);
      const roundTrip = t.fromMeta(read, 'python');
      assert.equal(
        meaningDifference(meta, t.toMeta(roundTrip, 'python')),
        undefined
      );
    }
  });
  it('keeps user comma expressions and assignments without private temporaries', () => {
    const meta = t.toMeta(
      'int main(void) { int x = 0; printf("%d\\n", (x = 2, x + 1)); return 0; }',
      'c'
    );
    const kinds = [];
    walk(meta, (n) => kinds.push(n.kind));
    assert.ok(kinds.includes('ExpressionSequence'));
    assert.ok(kinds.includes('AssignmentExpression'));
    assert.match(t.fromMeta(meta, 'c'), /\(\(x = 2\), x \+ 1\)/);
  });
  it('does not erase escaping, rebound, reordered or changed temporaries', () => {
    const written = t.translate(
      'def first():\n    return 7\n\ndef second():\n    return 3\n\nprint(first() // second())\n',
      'python',
      'c'
    );
    for (const invalid of [
      written.replace('int ut_evaluation1 = 0;', 'int ut_evaluation1 = 9;'),
      written.replace(
        'ut_integer_floor_divide(ut_evaluation1, ut_evaluation2)',
        'ut_integer_floor_divide(ut_evaluation2, ut_evaluation1)'
      ),
      written.replace(
        'int ut_evaluation1 = 0;',
        'int ut_evaluation1 = 0; printf("%d\\n", ut_evaluation1);'
      ),
      written
        .replace('ut_evaluation1 = first()', 'ut_evaluation1 = second()')
        .replace('ut_evaluation2 = second()', 'ut_evaluation1 = second()'),
    ]) {
      let retained = false;
      const read = t.toMeta(invalid, 'c');
      walk(read, (n) => {
        retained ||= n.kind === 'ExpressionSequence';
      });
      assert.ok(retained, invalid);
      const [refusal] = t.unsupportedConceptsOfMeta(read, 'python');
      assert.equal(refusal?.concept, 'native-c-expression');
      assert.throws(() => t.fromMeta(read, 'python'), {
        message: `python does not support ${refusal.concept}: ${refusal.reason}`,
      });
    }
  });
  it('avoids collisions and preserves nested function returns', () => {
    const meta = t.toMeta(
      'def first():\n    return 7\n\ndef combine(left, right):\n    ut_evaluation1 = 8\n    return first() - ut_evaluation1\n\nprint(combine(first(), 3))\n',
      'python'
    );
    const written = t.fromMeta(meta, 'c', { from: 'python' });
    assert.match(written, /int ut_evaluation2 = 0;/);
    const roundTrip = t.translate(written, 'c', 'python');
    assert.equal(
      meaningDifference(meta, t.toMeta(roundTrip, 'python')),
      undefined
    );
  });
});

it('preserves the C stream assignment, its declaration and its header', () => {
  const stream = readFileSync(
    new URL(
      '../../examples/programs/library/c-stdio-stream.c',
      import.meta.url
    ),
    'utf8'
  );
  for (const to of ['c', 'cpp', 'objc']) {
    for (const declaration of ['int byte;', 'int byte = 0;']) {
      const input = stream.replace('int byte;', declaration);
      const output = t.translate(input, 'c', to, { allowPartial: false });
      assert.ok(output.includes(declaration));
      assert.equal(output.split('<stdio.h>').length, 2);
      assert.equal(
        meaningDifference(t.toMeta(input, 'c'), t.toMeta(output, to)),
        undefined
      );
    }
  }
  const local = stream.replace('<stdio.h>', '"stdio.h"');
  assert.ok(!t.translate(local, 'c', 'cpp').includes('stdio.h'));
  assert.throws(
    () => t.fromMeta(t.toMeta(local, 'c'), 'rust', { from: 'c' }),
    /native-c-expression/u
  );
});

async function checkWasmConsole(stream) {
  const program = t.toMeta(stream, 'c');
  for (const input of ['', '\uFEFFcafé\0猫🚃', Uint8Array.of(255, 65, 194)]) {
    const result = await execute({
      program,
      language: 'c',
      mode: 'wasm',
      demoInput: { input },
    });
    assert.equal(result.error, undefined);
    assert.equal(
      result.output,
      typeof input === 'string' ? input : '\uFFFDA\uFFFD'
    );
  }
}

describe('C standard byte streams', () => {
  const stream = readFileSync(
    new URL(
      '../../examples/programs/library/c-stdio-stream.c',
      import.meta.url
    ),
    'utf8'
  );

  it('uses verified binary operations in a loop with two distinct reads', () => {
    for (const to of [
      'javascript',
      'javascript@es5',
      'typescript',
      'python',
      'python@2',
      'rust',
      'ruby',
      'java',
      'java@1.4',
      'php',
      'perl',
      'lua',
      'kotlin',
      'scala',
      'groovy',
      'csharp',
      'go',
      'swift',
      'swift@1',
      'swift@2',
      'dart',
      'fortran',
      'pascal',
      'ada',
      'bash',
      'vb',
      'r',
      'zig',
      'gml',
      'lean',
      'matlab',
      'julia',
      'nim',
      'd',
      'crystal',
      'nasm',
      'gas',
      'arm64',
      'llvm',
      'jvm',
      'cil',
      'wat',
      'english',
      'minimal-arabic',
      'chinese',
    ]) {
      const check = checkEquivalence(t, { source: stream, from: 'c', to });
      assert.ok(check.equivalent, to);
    }
    const ada = t.translate(stream, 'c', 'ada');
    assert.equal(ada.match(/:= ut_read_byte;/gu)?.length, 2);
    const python = t.translate(stream, 'c', 'python');
    const changed = python.replace(
      '    byte = ut_read_byte()',
      '    byte = -1'
    );
    assert.ok(
      !checkEquivalence(t, {
        source: stream,
        from: 'c',
        to: 'python',
        translation: changed,
      }).equivalent
    );
  });

  itNative('decodes adjacent bytes once in the isolated Wasm console', () =>
    checkWasmConsole(stream)
  );

  it('uses verified helpers for independent byte operations in C-family targets', () => {
    const english = t.translate(stream, 'c', 'english');
    for (const to of ['c', 'cpp', 'objc']) {
      const report = checkEquivalence(t, {
        source: english,
        from: 'english',
        to,
      });
      assert.ok(report.equivalent, to);
      const code = t.translate(english, 'english', to);
      assert.match(code, /static int ut_read_byte\(void\)/u);
      assert.match(code, /putchar\(\(unsigned char\)value\)/u);
    }
  });

  it('preserves EOF, NUL, invalid UTF-8, filtering and unsigned byte conversion', () => {
    const run = (code, input) =>
      execFileSync(process.execPath, ['-e', code], { input });
    const input = Buffer.from([0, 13, 255, 128, 10, 192, 175, 65]);
    const streamCode = t.translate(stream, 'c', 'javascript');
    if (!translationOnly) {
      assert.deepEqual(run(streamCode, Buffer.alloc(0)), Buffer.alloc(0));
      assert.deepEqual(run(streamCode, input), input);
    }
    const filter = stream
      .replaceAll('byte', 'octet')
      .replace('getchar()', 'fgetc(stdin)')
      .replace(
        'putchar(octet);',
        'if (octet != 13) { fputc(octet + 1, stdout); }'
      );
    const filterCode = t.translate(filter, 'c', 'javascript');
    if (!translationOnly) {
      assert.deepEqual(
        run(filterCode, input),
        Buffer.from([1, 0, 129, 11, 193, 176, 66])
      );
    }
  });

  it('reads NUL as data and preserves every byte through Bash', () => {
    const input = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
    const code = t.translate(stream, 'c', 'bash');
    if (!translationOnly) {
      assert.deepEqual(execFileSync('bash', ['-c', code], { input }), input);
    }
  });

  it('refuses lossy storage, skipped updates, alternate destinations and unrelated calls', () => {
    for (const source of [
      stream.replace('<stdio.h>', '<stdio.h>\n#include "other.h"'),
      stream.replace('int byte;', 'unsigned int byte;'),
      stream.replace('int byte;', 'int byte = setup();'),
      stream.replace('putchar(byte);', 'continue;'),
      stream.replace('putchar(byte);', 'putc(byte, stderr);'),
      stream.replace('getchar()', 'getc(other)'),
      stream.replace('putchar(byte);', 'consume(byte);'),
      stream.replace('!= EOF', '== EOF'),
    ]) {
      assert.throws(
        () => t.translate(source, 'c', 'python'),
        /native-c-expression/u
      );
    }
  });
});

describe('formatted C++ stream fields', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/library/cpp-stream-extraction.cpp',
      import.meta.url
    ),
    'utf8'
  );

  it('reads back typed byte loops, decimal parsing and the caught continuation', () => {
    for (const to of [
      'javascript',
      'java',
      'java@1.4',
      'python',
      'rust',
      'go',
      'c',
      'r',
      'zig',
      'bash',
      'english',
      'chinese',
      'nasm',
      'gas',
      'arm64',
      'llvm',
      'wat',
      'cil',
      'jvm',
    ]) {
      const report = checkEquivalence(t, { source, from: 'cpp', to });
      assert.ok(report.equivalent, to);
    }
    const emitted = t.translate(source, 'cpp', 'cpp');
    assert.match(emitted, /std::cin >> label >> count/u);
    assert.match(emitted, /error\.what\(\)/u);
    const translation = t
      .translate(source, 'cpp', 'python')
      .replace('>= 56', '>= 57');
    assert.ok(
      !checkEquivalence(t, { source, from: 'cpp', to: 'python', translation })
        .equivalent
    );
  });

  it('keeps raw string bytes, stops what() at NUL and clamps decimal overflow', () => {
    const code = t.translate(source, 'cpp', 'javascript');
    for (const [input, expected] of [
      ['', '\n'],
      ['\v\r猫\f\t+0042x', '猫 42\n'],
      ['a\0b -0', 'a\n'],
      ['a\0b -9', 'a\0b -9\n'],
      ['x -9999999999999', 'x -2147483648\n'],
      ['x 2147483648', 'x 2147483647\n'],
      ['word +bad', 'word\n'],
      [Buffer.from([255, 32, 49]), Buffer.from([255, 32, 49, 10])],
    ]) {
      if (!translationOnly) {
        assert.deepEqual(
          execFileSync(process.execPath, ['-e', code], { input }),
          Buffer.from(expected)
        );
      }
    }
  });

  it('retains lookahead across words and avoids user identifiers', () => {
    const words = `#include <iostream>
#include <string>
int main() {
  std::string octet;
  std::string position;
  std::cin >> octet >> position;
  std::cout << position << ":" << octet << std::endl;
}`;
    const code = t.translate(words, 'cpp', 'javascript');
    if (!translationOnly) {
      assert.equal(
        execFileSync(process.execPath, ['-e', code], {
          input: ' a  b ',
        }).toString(),
        'b:a\n'
      );
    }
  });

  it('refuses unsafe field orders, non-int storage and other exception paths', () => {
    for (const changed of [
      source.replace('label >> count', 'count >> label'),
      source.replace('int count', 'long count'),
      source.replace('int count = 0', 'int count = 42'),
      source.replace('throw std::invalid_argument', 'throw std::runtime_error'),
      source.replace('error.what()', 'error.other()'),
      source.replace('std::cin', 'custom'),
    ]) {
      for (const target of ['javascript', 'c']) {
        assert.throws(() => t.translate(changed, 'cpp', target));
      }
    }
  });
});

it('keeps pure nested integer arithmetic free of C evaluation temporaries', () => {
  const source =
    'rank = 7\nstep = 3\nrank += (rank - 1) // (step - 1)\nprint(rank)\n';
  const meta = t.toMeta(source, 'python');
  for (const to of ['c', 'cpp', 'objc']) {
    const out = t.translate(source, 'python', to);
    assert.doesNotMatch(out, /ut_?evaluation/i);
    assert.equal(meaningDifference(meta, t.toMeta(out, to)), undefined);
    const calls = t.translate(
      'def step():\n    print(2)\n    return 3\nrank = 7\nprint(rank + (rank - 1) // step())\n',
      'python',
      to
    );
    assert.match(calls, /ut_?evaluation/i);
  }
});

it('guards Fortran calls on the right of logical assignments and returns', () => {
  const source = `function echo(value) { console.log(7); return value; }
  function trial(i, j) {
    let x = echo(i) && echo(j);
    x = x || echo(j);
    return x && (i || echo(j));
  }
  console.log(trial(false, true));`;
  const result = checkEquivalence(t, {
    source,
    from: 'javascript',
    to: 'fortran',
  });
  const code = result.translation;
  assert.equal(code.match(/if \(ut_guard \.eqv\./gu)?.length, 4, code);
  assert.equal(code.match(/x = ut_guard/gu)?.length, 2, code);
  assert.match(code, /trial_result = ut_guard/u);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  assert.throws(() =>
    t.toMeta(code.replace('x = ut_guard', 'x = i'), 'fortran')
  );
});

it('runs Bash logical calls only in the selected branch of a value', () => {
  const source = `function probe(value) { console.log(7); return value; }
  function trial(i, j) {
    const x = probe(i) && probe(j);
    const y = probe(i) || probe(j);
    return x || (y && probe(j));
  }
  if (trial(false, true)) { console.log(1); }`;
  const result = checkEquivalence(t, {
    source,
    from: 'javascript',
    to: 'bash',
  });
  const code = result.translation;
  assert.equal(code.match(/\} && REPLY=1 \|\| REPLY=0/gu)?.length, 3, code);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  if (!translationOnly) {
    assert.equal(
      execFileSync('bash', ['-c', code], { encoding: 'utf8' }),
      '7\n7\n7\n7\n1\n'
    );
  }
  assert.throws(() =>
    t.toMeta(code.replace('|| REPLY=0', '|| REPLY=1'), 'bash')
  );
});

it('restores a Bash logical argument before testing the outer call', () => {
  const result = checkEquivalence(t, {
    source: `function probe(value) { console.log(7); return value; }
    if (probe(probe(false) && probe(true)) && probe(true)) { console.log(1); }
    if (probe(probe(true) || probe(false)) || probe(false)) { console.log(2); }`,
    from: 'javascript',
    to: 'bash',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  if (!translationOnly) {
    assert.equal(
      execFileSync('bash', ['-c', result.translation], { encoding: 'utf8' }),
      '7\n7\n7\n7\n2\n'
    );
  }
});
