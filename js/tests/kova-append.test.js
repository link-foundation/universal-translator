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
