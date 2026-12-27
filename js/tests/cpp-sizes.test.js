import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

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
