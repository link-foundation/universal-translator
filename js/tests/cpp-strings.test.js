import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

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
