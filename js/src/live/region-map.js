// Region endpoints form a graph just like lines, but overlapping expressions
// stay distinct. A caret follows the smallest region containing it.
import { neutralName } from '../meta/names.js';
import { lineLink } from './line-map.js';

export function textPositions(text) {
  const offsets = new Map([[0, 0]]);
  const bytes = [0];
  const starts = [0];
  let byte = 0;
  let offset = 0;
  for (const character of text) {
    offset += character.length;
    const code = character.codePointAt(0);
    byte += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    offsets.set(byte, offset);
    bytes[offset] = byte;
    if (character === '\n') {
      starts.push(offset);
    }
  }
  const position = (byte) => {
    const at = offsets.get(byte);
    let low = 0;
    let high = starts.length;
    while (low + 1 < high) {
      const middle = (low + high) >>> 1;
      if (starts[middle] <= at) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return { lineNumber: low + 1, column: at - starts[low] + 1 };
  };
  return {
    valid: (at) => offsets.has(at),
    offset: (at) => offsets.get(at),
    byte: (at) => bytes[at],
    byteAt: ({ lineNumber, column }) =>
      bytes[starts[lineNumber - 1] + column - 1],
    position,
    range: ({ start, end }) => {
      const first = position(start);
      const last = position(end);
      return {
        startLineNumber: first.lineNumber,
        startColumn: first.column,
        endLineNumber: last.lineNumber,
        endColumn: last.column,
      };
    },
  };
}

function visibleSegments(groups, side) {
  const events = [];
  for (const group of groups) {
    for (const range of group.ranges[side]) {
      const item = { ...range, group };
      events.push(
        { at: range.start, add: item },
        { at: range.end, remove: item }
      );
    }
  }
  events.sort((a, b) => a.at - b.at);
  const active = new Set();
  const segments = [];
  for (const [index, event] of events.entries()) {
    if (event.remove) {
      active.delete(event.remove);
    } else {
      active.add(event.add);
    }
    const end = events[index + 1]?.at;
    if (end === undefined || end === event.at || !active.size) {
      continue;
    }
    let smallest;
    for (const item of active) {
      if (!smallest || item.end - item.start < smallest.end - smallest.start) {
        smallest = item;
      }
    }
    const last = segments.at(-1);
    if (last?.group === smallest.group && last.end === event.at) {
      last.end = end;
    } else {
      segments.push({ start: event.at, end, group: smallest.group });
    }
  }
  return segments;
}

// Match a change of naming convention by the same words as the translator.
// Count code points inside the name but retain Monaco's UTF-16 offsets.
// An inserted separator belongs to a selection only if it spans both words.
function wordSelection(a, b, first, last, range) {
  const within = a.find(
    (word) => word.index <= first && last <= word.index + word.value.length
  );
  if (!within) {
    return undefined;
  }
  const exact = (word) => word.value === within.value;
  const left = a.filter(exact);
  const right = b.filter(exact);
  if (left.length === right.length) {
    const delta = right[left.indexOf(within)].index - within.index;
    return range(first + delta, last + delta);
  }
  if (!/^[\p{L}\p{N}\p{M}_]+$/u.test(within.value)) {
    return undefined;
  }
  const key = neutralName(within.value);
  const matches = (word) => neutralName(word.value) === key;
  const styled = b.filter(matches);
  if (!key || styled.length !== 1 || a.filter(matches).length !== 1) {
    return undefined;
  }
  const letters = (word) =>
    [...word.value.matchAll(/[^_]/gu)].map((match) => ({
      value: match[0].toLowerCase(),
      start: word.index + match.index,
      end: word.index + match.index + match[0].length,
    }));
  const source = letters(within);
  const target = letters(styled[0]);
  if (
    source.length !== target.length ||
    source.some(({ value }, i) => value !== target[i].value)
  ) {
    return undefined;
  }
  const start = source.findIndex((letter) => letter.start === first);
  const end = source.findIndex((letter) => letter.end === last);
  return start >= 0 && end >= start
    ? range(target[start].start, target[end].end)
    : undefined;
}

// Lowering a print can group several arguments and the surrounding text.
// A sub-selection of an unchanged operand still has an exact counterpart.
// Match occurrences in source order, only when both counts agree.
function operandSelection(group, side, positions, texts, start, end) {
  const values = group.ranges.map((ranges, i) =>
    ranges
      .map(({ start: a, end: b }) => ({
        index: positions[i].offset(a),
        value: texts[i].slice(positions[i].offset(a), positions[i].offset(b)),
      }))
      .sort((a, b) => a.index - b.index)
  );
  const target = positions[1 - side];
  return wordSelection(
    values[side],
    values[1 - side],
    positions[side].offset(start),
    positions[side].offset(end),
    (left, right) => [{ start: target.byte(left), end: target.byte(right) }]
  );
}

// A translated comment has one semantic owner, even if a single word
// changes with context. Refine selections inside one-to-one regions where
// the words align. Keep one-to-many mappings and reordered expressions intact.
function innerSelection(group, side, positions, texts, start, end) {
  if (start === end) {
    return undefined;
  }
  if (group.ranges.some((ranges) => ranges.length !== 1)) {
    return operandSelection(group, side, positions, texts, start, end);
  }
  const spans = group.ranges.map(([range], i) => {
    const offset = positions[i].offset(range.start);
    const text = texts[i].slice(offset, positions[i].offset(range.end));
    const words = [...text.matchAll(/[\p{L}\p{N}\p{M}_]+/gu)].map((token) => ({
      index: token.index,
      value: token[0],
    }));
    return { offset, text, words };
  });
  const a = spans[side];
  const b = spans[1 - side];
  const first = positions[side].offset(start) - a.offset;
  const last = positions[side].offset(end) - a.offset;
  const target = positions[1 - side];
  const range = (left, right) => [
    { start: target.byte(b.offset + left), end: target.byte(b.offset + right) },
  ];
  if (
    first < 0 ||
    last > a.text.length ||
    (first === 0 && last === a.text.length)
  ) {
    return undefined;
  }
  if (a.text === b.text) {
    return range(first, last);
  }
  const word = wordSelection(a.words, b.words, first, last, range);
  if (word) {
    return word;
  }
  if (a.words.length !== b.words.length) {
    return undefined;
  }
  const i = a.words.findIndex((word) => word.index === first);
  const j = a.words.findIndex(
    (word) => word.index + word.value.length === last
  );
  if (i < 0 || j < i) {
    return undefined;
  }
  const aligned = a.words.every(
    (word, k) => word.value === b.words[k].value || (i <= k && k <= j)
  );
  if (
    !aligned &&
    a.text.slice(first, last) !==
      b.text.slice(b.words[i].index, b.words[j].index + b.words[j].value.length)
  ) {
    return undefined;
  }
  return range(b.words[i].index, b.words[j].index + b.words[j].value.length);
}

export function regionLink(regionMap = [], texts = ['', '']) {
  const positions = texts.map(textPositions);
  const ranges = [[], []];
  const identities = [new Map(), new Map()];
  const endpoint = (range, side) => {
    const key = `${range.start}:${range.end}`;
    if (!identities[side].has(key)) {
      identities[side].set(key, ranges[side].length);
      ranges[side].push(range);
    }
    return identities[side].get(key);
  };
  const pairs = (regionMap ?? []).flatMap((pair) => {
    const ends = [pair?.source, pair?.target];
    return ends.every(
      (range, side) =>
        range &&
        Number.isInteger(range.start) &&
        Number.isInteger(range.end) &&
        range.start < range.end &&
        positions[side].valid(range.start) &&
        positions[side].valid(range.end)
    )
      ? [[endpoint(ends[0], 0), endpoint(ends[1], 1)]]
      : [];
  });
  const groups = lineLink(pairs).groups.map(({ lines, ...group }) => ({
    ...group,
    ranges: lines.map((ids, side) => ids.map((id) => ranges[side][id])),
  }));
  const segments = [0, 1].map((side) => visibleSegments(groups, side));
  return {
    groups,
    segments,
    positions,
    groupAt(side, position) {
      const byte = positions[side].byteAt(position);
      return segments[side].find(
        ({ start, end }) => start <= byte && byte < end
      )?.group;
    },
    mapSelection(side, selection) {
      const start = positions[side].byteAt({
        lineNumber: selection.startLineNumber,
        column: selection.startColumn,
      });
      const end = positions[side].byteAt({
        lineNumber: selection.endLineNumber,
        column: selection.endColumn,
      });
      const found = new Set();
      for (const segment of segments[side]) {
        if (
          start === end
            ? segment.start <= start && start < segment.end
            : segment.start < end && segment.end > start
        ) {
          found.add(segment.group);
        }
      }
      if (found.size === 1) {
        const inner = innerSelection(
          [...found][0],
          side,
          positions,
          texts,
          start,
          end
        );
        if (inner) {
          return inner;
        }
      }
      const selected = [...found]
        .flatMap((group) => group.ranges[1 - side])
        .sort((a, b) => a.start - b.start || a.end - b.end);
      const merged = [];
      for (const range of selected) {
        const last = merged.at(-1);
        if (last && range.start <= last.end) {
          last.end = Math.max(last.end, range.end);
        } else {
          merged.push({ ...range });
        }
      }
      return merged;
    },
  };
}

export function regionDecorations(link, side, active) {
  return link.segments[side].map(({ start, end, group }) => ({
    range: link.positions[side].range({ start, end }),
    options: {
      inlineClassName: `map-region map-c${group.colour}${group === active ? ' map-active' : ''}`,
    },
  }));
}
