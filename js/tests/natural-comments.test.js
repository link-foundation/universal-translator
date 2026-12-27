import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

it('keeps separate comment tokens for program notes and statement notes', () => {
  const source =
    'Note: π 😀\r\n\t \nNote: 漢字 β\r\n\nCreate value_ with value 5.';
  const program = createTranslator().toMeta(source, 'english');
  const comments = program.layout.syntax.children.filter(
    (child) => child.type === 'comment'
  );
  expect(comments.map(({ text, start, end }) => [text, start, end])).toEqual([
    ['Note: π 😀', 0, 13],
    ['Note: 漢字 β', 18, 33],
  ]);
});
