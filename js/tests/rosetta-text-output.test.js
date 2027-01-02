import { expect, it } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';
import { endrow } from '../../examples/rosetta/integer-search/text-rows.mjs';

function lines(id) {
  const scalars = exampleRows(id);
  expect(scalars.at(-1)).toBe(endrow);
  return String.fromCodePoint(...scalars.map((n) => (n === endrow ? 10 : n)))
    .trimEnd()
    .split('\n');
}

it('covers the three ordinal ranges including teen exceptions', () => {
  const output = lines(10011);
  expect(output.length).toBe(68);
  expect(output.slice(0, 5)).toEqual(["0'th", "1'st", "2'nd", "3'rd", "4'th"]);
  expect(output.slice(25, 29)).toEqual(["25'th", "250'th", "251'st", "252'nd"]);
  expect(output.slice(41, 44)).toEqual(["265'th", "1000'th", "1001'st"]);
  expect(output.slice(53, 56)).toEqual(["1011'th", "1012'th", "1013'th"]);
  expect(output.at(-1)).toBe("1025'th");
});

it('changes foreground at each character and resets it at the end', () => {
  const [line] = lines(18902);
  const escape = String.fromCodePoint(27);
  const chunks = line.split(escape);
  expect(chunks.shift()).toBe('');
  expect(chunks.pop()).toBe('[0m');
  expect(chunks.map((part) => part.at(-1)).join('')).toBe('RAINBOW');
  const colors = chunks.map((part) =>
    Number(part.match(/^\[38;5;(\d+)m[A-Z]$/u)[1])
  );
  expect(new Set(colors).size).toBe(7);
  expect(colors.map((n) => (n - 16).toString(6).padStart(3, '0'))).toEqual([
    '500',
    '520',
    '550',
    '050',
    '005',
    '102',
    '205',
  ]);
});
