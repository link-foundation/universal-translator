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

const concat = `#include <iostream>
#include <string>
std::string mark(const std::string& tag, std::string word) {
    return tag[1] + word + '!';
}
int main() {
    std::cout << mark("xy", "red") << std::endl;
    std::cout << mark("ab水", "β") << std::endl;
}`;

it('keeps byte-indexed text concatenation structural when every caller proves the index', () => {
  for (const to of ['javascript', 'python', 'rust', 'wat']) {
    const result = checkEquivalence(t, { source: concat, from: 'cpp', to });
    expect(result.differences).toEqual([]);
  }
  expect(t.translate(concat, 'cpp', 'cpp')).toContain('tag[1]');
});

it('requires an in-bounds ASCII prefix at every call to a byte-indexed string function', () => {
  for (const other of [
    '"a"',
    '"äb"',
    '"a水"',
    '"a\\0b"',
    '"a\\x62"',
    'unknown()',
  ]) {
    const changed = concat.replace('"ab水"', other);
    expect(() => t.translate(changed, 'cpp', 'python')).toThrow();
  }
});

it('keeps adjacent integer fields distinct from Bash variable names and literal text', () => {
  const source =
    '#include <iostream>\nint main() { int digit = 4; std::cout << digit << 2 << " " << 1 << std::endl; }';
  const report = checkEquivalence(t, { source, from: 'cpp', to: 'bash' });
  expect(report.differences).toEqual([]);
  expect(report.translation).toContain('$digit$((2))');
});
