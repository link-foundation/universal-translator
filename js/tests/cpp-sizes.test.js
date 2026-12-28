import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('C++ string byte counts', () => {
  it('measures UTF-8 code units through both string methods', () => {
    const source = `#include <iostream>
#include <string>
int main() {
    std::string word = "🐦a";
    std::cout << word.length() << " " << word.size() * sizeof(std::string::value_type);
}`;
    const python = translator.translate(source, 'cpp', 'python');
    assert.equal(python.split('ut_utf8_length(word)').length, 3);
    assert.ok(python.includes('* 1'));
  });
});

const source = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-string-length.cpp',
    import.meta.url
  ),
  'utf8'
);

describe('unevaluated C++ size comparisons', () => {
  it('keeps native widths and never runs an unevaluated state change', () => {
    const native = translator.translate(source, 'cpp', 'cpp');
    assert.ok(native.includes('s.length()'));
    assert.ok(native.includes('sizeof(next())'));
    for (const to of [
      'javascript',
      'rust',
      'python',
      'c',
      'gml',
      'wat',
      'bash',
      'llvm',
    ]) {
      const check = checkEquivalence(translator, { source, from: 'cpp', to });
      assert.ok(check.equivalent, to);
      assert.ok(!check.translation.includes('string::size_type'));
    }
    const input = translator.translate(source, 'cpp', 'javascript');
    if (!translationOnly) {
      assert.equal(
        execFileSync(process.execPath, ['-'], { input, encoding: 'utf8' }),
        '4 4 4 1 0\n'
      );
    }
  });

  it('preserves a separate evaluated call and handles reversed comparisons', () => {
    const changed = source
      .replaceAll('next', 'advance')
      .replace('水a', '🍊β')
      .replace(
        'sizeof(advance()) == sizeof(int)',
        'sizeof(int) != sizeof(advance())'
      )
      .replace('string s =', 'int result = advance();\n    string s =');
    const input = translator.translate(changed, 'cpp', 'javascript');
    if (!translationOnly) {
      assert.equal(
        execFileSync(process.execPath, ['-'], { input, encoding: 'utf8' }),
        '6 6 6 0 1\n'
      );
    }
  });

  it('requires an exact return type, an unambiguous declaration and matching arity', () => {
    for (const unsafe of [
      source.replace('int next', 'long next'),
      source.replace('int next', 'int next(int n) { return n; }\nint next'),
      source.replace('sizeof(next())', 'sizeof(next(1))'),
      source.replace('sizeof(next())', 'sizeof(other())'),
    ]) {
      assert.throws(
        () => translator.translate(unsafe, 'cpp', 'python'),
        /native-c-expression/u
      );
    }
  });
});

it('keeps call evaluation between stream writes and respects each newline', () => {
  const program = `#include <iostream>
int read() { return 3; }
int main() {
    std::cout << "first";
    std::cout << read();
    std::cout << "last" << std::endl;
    std::cout << "another";
    std::cout << " line" << std::endl;
}`;
  const python = translator.translate(program, 'cpp', 'python');
  assert.ok(
    python.includes(
      'print("first", end="")\nprint(read(), end="")\nprint("last")\nprint("another line")'
    )
  );
});
