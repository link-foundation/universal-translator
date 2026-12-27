import { expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const t = createTranslator();
const input = String.raw`#include <iostream>
int main() {
    std::cout << (int)'a' << ' ' << (char)97 << '\n';
    std::cout << '\x41' << '\\' << '\'' << '\n';
    std::cout << (int)(char)(64 + 1) << std::endl;
    std::cout << sizeof(char) << " " << sizeof('a') << std::endl;
}`;

it('distinguishes character output, decimal promotion and escaped stream boundaries', () => {
  for (const to of ['javascript', 'python', 'rust', 'wat']) {
    const result = checkEquivalence(t, { source: input, from: 'cpp', to });
    expect(result.differences).toEqual([]);
    if (to === 'python') {
      expect(result.translation).toContain('97');
      expect(result.translation).toContain('65');
    }
  }
  expect(t.translate(input, 'cpp', 'cpp')).toContain(String.raw`'\x41'`);
});
it('leaves multicharacter constants, unknown escapes and wide values unresolved', () => {
  for (const literal of [
    String.raw`'\xff'`,
    "'ab'",
    String.raw`'\z'`,
    '(char)128',
    '(char)next()',
    '(char)(32767 + 1)',
  ]) {
    const source = input.replace('(char)97', literal);
    expect(() => t.translate(source, 'cpp', 'python')).toThrow();
  }
});
