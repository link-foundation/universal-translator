import { expect, it } from 'test-anywhere';
import {
  regionLink,
  regionDecorations,
  textPositions,
} from '../../examples/universal-app/src/region-map.js';

const range = (start, end) => ({ start, end });
const selection = (start, end = start) => ({
  startLineNumber: 1,
  startColumn: start,
  endLineNumber: 1,
  endColumn: end,
});

it('selects the narrowest semantic region and gives its counterpart the same colour', () => {
  const link = regionLink(
    [
      { source: range(0, 9), target: range(0, 8) },
      { source: range(4, 7), target: range(3, 6) },
    ],
    ['say(foo);', 'put(foo)']
  );
  const active = link.groupAt(0, { lineNumber: 1, column: 6 });
  expect(active).toBe(link.groupAt(1, { lineNumber: 1, column: 5 }));
  expect(link.mapSelection(0, selection(5, 8))).toEqual([range(3, 6)]);
  const decorations = regionDecorations(link, 1, active);
  expect(
    decorations.find(({ options }) =>
      options.inlineClassName.includes('map-active')
    )?.range
  ).toEqual({
    startLineNumber: 1,
    startColumn: 4,
    endLineNumber: 1,
    endColumn: 7,
  });
  expect(
    decorations.every(({ options }) => options.isWholeLine === undefined)
  ).toBe(true);
});

it('keeps disjoint counterparts of a split construct and merges overlapping selections', () => {
  const link = regionLink(
    [
      { source: range(0, 6), target: range(0, 4) },
      { source: range(0, 6), target: range(5, 9) },
      { source: range(1, 3), target: range(1, 3) },
    ],
    ['print!', 'call echo']
  );
  expect(link.mapSelection(0, selection(1, 7))).toEqual([
    range(0, 4),
    range(5, 9),
  ]);
  expect(link.mapSelection(1, selection(6, 10))).toEqual([range(0, 6)]);
});

it('converts UTF-8 ranges to Monaco UTF-16 columns across CRLF and emoji', () => {
  const positions = textPositions('Я🌍\r\nx');
  expect(positions.byteAt({ lineNumber: 1, column: 4 })).toBe(6);
  expect(positions.position(8)).toEqual({ lineNumber: 2, column: 1 });
  expect(positions.range(range(2, 6))).toEqual({
    startLineNumber: 1,
    startColumn: 2,
    endLineNumber: 1,
    endColumn: 4,
  });
});

it('rejects invalid, stale and mid-character byte ranges before making decorations', () => {
  const link = regionLink(
    [
      null,
      { source: range(1, 2), target: range(0, 1) },
      { source: range(0, 4), target: range(0, 1) },
      { source: range(0, 2), target: range(0, 2) },
      { source: range(-1, 2), target: range(0, 1) },
      { source: range(0, 2), target: range(0, 1) },
    ],
    ['Я', 'x']
  );
  expect(link.groups.length).toBe(1);
  expect(regionDecorations(link, 0)[0].range).toEqual({
    startLineNumber: 1,
    startColumn: 1,
    endLineNumber: 1,
    endColumn: 2,
  });
  expect(regionLink(null).groups).toEqual([]);
});

it('selects a contextual language name in either direction without taking the entire comment', async () => {
  const { translatePair } = await import('../src/live/translate-pair.js');
  const input = '// Leap year in JavaScript';
  const translation = translatePair({
    input,
    from: 'auto',
    to: 'perl',
    mode: 'context-dependent',
    fragment: true,
  });
  expect(translation.detected).toBe('javascript');
  expect(translation.text.trim()).toBe('# Leap year in Perl');
  const link = regionLink(translation.regionMap, [input, translation.text]);
  expect(link.mapSelection(0, selection(17, 27))).toEqual([range(15, 19)]);
  expect(link.mapSelection(1, selection(16, 20))).toEqual([range(16, 26)]);
  expect(link.mapSelection(1, selection(3, 12))).toEqual([range(3, 12)]);
});

it('orients an edit from the right and keeps a nested incomplete meta tree', async () => {
  const { translatePair } = await import('../src/live/translate-pair.js');
  const input = 'print(1 + )';
  const { text, views, lineMap, regionMap } = translatePair({
    input,
    from: 'python',
    to: 'javascript',
    reverse: true,
    fragment: true,
  });
  expect(text.trim()).toBe('console.log(1 + );');
  expect(views[1].meta).toContain('right\n                missing');
  expect(views[1].program).toBe(undefined);
  expect(lineMap).toEqual([[0, 0]]);
  expect(regionMap[0].target.end).toBe(input.length);
  expect(regionMap[0].source.end).toBe(text.trim().length);
});

it('follows ond inside the right occurrence of second in a lowered print call', async () => {
  const { translatePair } = await import('../src/live/translate-pair.js');
  const { readFileSync } = await import('node:fs');
  const input = readFileSync(
    'examples/programs/translated/ackermann-function/ackermann-function.d',
    'utf8'
  );
  const { text, regionMap } = translatePair({ input, from: 'd', to: 'objc' });
  const link = regionLink(regionMap, [input, text]);
  const offsets = [input, text].map((value) =>
    value.indexOf(
      'ond',
      value.indexOf('ackermann("') >= 0
        ? value.indexOf('ackermann("')
        : value.indexOf('printf(')
    )
  );
  for (const side of [0, 1]) {
    const here = offsets[side];
    const there = offsets[1 - side];
    expect(
      link.mapSelection(side, link.positions[side].range(range(here, here + 3)))
    ).toEqual([range(there, there + 3)]);
  }
});

it('keeps a sub-selection inside a respelled declaration and its reference in both directions', async () => {
  const { translatePair } = await import('../src/live/translate-pair.js');
  const input = 'const someValue = 42;\nconsole.log(someValue);';
  const { text, regionMap } = translatePair({
    input,
    from: 'javascript',
    to: 'python',
  });
  const link = regionLink(regionMap, [input, text]);
  for (const offset of ['indexOf', 'lastIndexOf']) {
    const a = input[offset]('Val');
    const b = text[offset]('val');
    expect(
      link.mapSelection(0, link.positions[0].range(range(a, a + 3)))
    ).toEqual([range(b, b + 3)]);
    expect(
      link.mapSelection(1, link.positions[1].range(range(b, b + 3)))
    ).toEqual([range(a, a + 3)]);
  }
  expect(link.mapSelection(0, selection(10, 13))).toEqual([range(3, 7)]);
});

it('maps Cyrillic letters in bytes and leaves ambiguous names as a group', () => {
  const link = regionLink(
    [{ source: range(0, 16), target: range(0, 17) }],
    ['мояСумма', 'МОЯ_СУММА']
  );
  expect(link.mapSelection(0, selection(4, 7))).toEqual([range(7, 13)]);
  expect(link.mapSelection(1, selection(5, 8))).toEqual([range(6, 12)]);

  const ambiguous = regionLink(
    [{ source: range(0, 9), target: range(0, 21) }],
    ['someValue', 'some_value SOME_VALUE']
  );
  expect(ambiguous.mapSelection(0, selection(5, 8))).toEqual([range(0, 21)]);
});

it('selects a styled operand within a group of print arguments', () => {
  const link = regionLink(
    [
      { source: range(0, 9), target: range(0, 10) },
      { source: range(0, 9), target: range(12, 17) },
    ],
    ['someValue', 'some_value, other']
  );
  expect(link.mapSelection(0, selection(5, 8))).toEqual([range(5, 8)]);
  expect(link.mapSelection(1, selection(6, 9))).toEqual([range(4, 7)]);
});
