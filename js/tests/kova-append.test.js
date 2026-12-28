import { expect, it } from 'test-anywhere';
import { sameMeaning } from '../src/meta/tree.js';
import { createTranslator } from '../src/index.js';

it('appends simple text suffixes in Kova without borrowing the receiver twice', () => {
  const source = `left = "1"
right = "0"
left += right
left += "!"
left += left
n = 0
n += 1
print(left)
print(n)
`;
  const translator = createTranslator();
  const kova = translator.translate(source, 'python', 'kova');
  expect(kova).toContain('left->append(right)');
  expect(kova).toContain('left->append("!")');
  expect(kova).toContain('left = "${left}${left}"');
  expect(kova).toContain('n = n + 1');
  expect(
    sameMeaning(
      translator.toMeta(source, 'python'),
      translator.toMeta(kova, 'kova')
    )
  ).toBe(true);
  for (const call of ['left->append(right, "!")', 'x = left->append(right)']) {
    expect(() =>
      translator.toMeta(kova.replace('left->append(right)', call), 'kova')
    ).toThrow(/append/u);
  }
});

it('discards unread Kova counters and names anonymous ones without capture', () => {
  const t = createTranslator();
  const source =
    'word = ""\nfor index in range(3):\n    word += "a"\nprint(word)\n';
  const kova = t.translate(source, 'python', 'kova');
  expect(kova).toContain('for _ in i64(0)..<3');
  expect(sameMeaning(t.toMeta(source, 'python'), t.toMeta(kova, 'kova'))).toBe(
    true
  );
  const native = kova
    .replace(/ *\/\/ Universal Translator unused counter: .*\n/u, '')
    .replaceAll('word', 'kova_unused0');
  const back = t.translate(native, 'kova', 'python');
  expect(back).toContain('for kova_unused1 in range(3)');
  expect(back).toContain('print(kova_unused0)');
});
