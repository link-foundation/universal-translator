import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('C++ string constructors', () => {
  it('materializes portable character fills', () => {
    const source = `#include <string>
#include <iostream>
int main(){ std::string word(4, 'q'); std::cout << word; }`;
    assert.ok(translator.translate(source, 'cpp', 'python').includes('qqqq'));
  });

  it('distinguishes a character pointer from a counted string in a copy initializer', () => {
    const source = String.raw`#include <string>
int main() {
    const std::string a = "a\0b";
    std::string b = std::string("a\0b", 3);
}`;
    const cpp = translator.translate(source, 'cpp', 'cpp');
    assert.ok(cpp.includes('a = "a";'));
    assert.ok(cpp.includes(String.raw`b = std::string("a\000b", 3);`));
    assert.throws(
      () => translator.toMeta(source.replace('a\\0b', 'a\\07b'), 'cpp'),
      /Unsupported C\+\+ string initializer escape/u
    );
  });
});

const source = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-string-initialization.cpp',
    import.meta.url
  ),
  'utf8'
);

describe('C++ local string state', () => {
  it('proves dead guards and leaves an initialized variable and its read', () => {
    for (const to of ['python', 'javascript', 'rust', 'c', 'llvm', 'wat']) {
      const check = checkEquivalence(translator, { source, from: 'cpp', to });
      assert.ok(check.equivalent, to);
    }
    const python = translator.translate(source, 'cpp', 'python');
    assert.ok(python.includes('greeting = "Hello, world!"'));
    assert.ok(python.includes('print(greeting)'));
    assert.ok(
      translator.translate(source, 'cpp', 'cpp').includes('repeated[1]')
    );
  });

  it('uses UTF-8 byte positions and short-circuits only the unevaluated operand', () => {
    const variant = source
      .replaceAll('greeting', 'reply')
      .replace('Hello', '夜a')
      .replace('", world!"', '"🌟"')
      .replace('!suffix.empty()', '!suffix.empty() && check(suffix)')
      .replace(
        "std::string repeated(3, '\\0');",
        'std::string repeated = "夜a";'
      )
      .replace(
        "repeated.size() != 3 || repeated[1] != '\\0'",
        "repeated.length() != 4 || repeated[3] != 'a'"
      );
    const python = translator.translate(variant, 'cpp', 'python');
    assert.ok(python.includes('reply = "夜a🌟"'));
    assert.ok(!python.includes('check('));
  });

  it('keeps observable writes, unknown effects, live guards and uncertain bytes unresolved', () => {
    for (const unsafe of [
      source.replace(
        'greeting.append',
        'std::cout << greeting;\n    greeting.append'
      ),
      source.replace(
        'greeting.append',
        'consume(greeting);\n    greeting.append'
      ),
      source.replace('!suffix.empty()', '!suffix.empty() || check(suffix)'),
      source.replace('repeated[1]', 'repeated[99]'),
      source.replace('!= 3', '!= 4'),
      source.replace('", world!"', '"a\\0b"'),
      source.replace('repeated(3', 'repeated(40000'),
    ]) {
      assert.throws(
        () => translator.translate(unsafe, 'cpp', 'python'),
        /cpp-character-operation/u
      );
    }
  });
});
